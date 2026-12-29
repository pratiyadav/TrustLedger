import express from "express";
import pg from "pg";
import fs from "node:fs";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  BrowserProvider,
  JsonRpcProvider,
  Contract,
  ContractFactory,
  ZeroAddress,
  parseEther,
  formatEther,
  getAddress,
  id,
  verifyMessage,
  toQuantity,
} from "ethers";
const env = process.env;
const remote = Boolean(env.SEPOLIA_ADDRESS);
const key = Buffer.from(env.FILE_KEY || "", "hex");
if (key.length !== 32)
  throw Error("Set FILE_KEY to 32 random bytes encoded as hex");
const db = new pg.Pool({ connectionString: env.DATABASE_URL });
const query = (s, ...p) => db.query(s, p).then((r) => r.rows);
await query(`create table if not exists records(scope text,digest text,kind text,body jsonb,primary key(scope,digest));
create table if not exists activity(scope text,tx text,idx text,height bigint,body jsonb,primary key(scope,tx,idx));`);
const abi = JSON.parse(fs.readFileSync("generated/v2.json"));
let rpc,
  c,
  accounts = [],
  net;
if (remote) {
  if (!env.RPC_URL || !(Number(env.FROM_BLOCK) > 0))
    throw Error("Set RPC_URL and FROM_BLOCK");
  rpc = new JsonRpcProvider(env.RPC_URL);
  if ((await rpc.getNetwork()).chainId !== 11155111n)
    throw Error("Expected Sepolia");
  c = new Contract(getAddress(env.SEPOLIA_ADDRESS), abi.TrustLedgerV2.abi, rpc);
} else {
  const { network } = await import("hardhat");
  net = await network.create();
  rpc = new BrowserProvider(net.provider, undefined, { cacheTimeout: -1 });
  accounts = (await rpc.listAccounts()).slice(0, 3);
  c = await new ContractFactory(
    abi.TrustLedgerV2.abi,
    abi.TrustLedgerV2.bytecode,
    accounts[0],
  ).deploy();
  await c.waitForDeployment();
}
const token = new Contract(await c.token(), abi.DemoUSD.abi, rpc);
const scope = remote ? "sepolia-" + c.target : "demo-" + crypto.randomUUID();
const put = (hash, kind, data) =>
  query(
    "insert into records values($1,$2,$3,$4) on conflict do nothing",
    scope,
    hash,
    kind,
    data,
  );
const get = async (hash) =>
  (
    await query(
      "select body from records where scope=$1 and digest=$2",
      scope,
      hash,
    )
  )[0]?.body;
const check = (x, msg) => {
  if (!x) throw Error(msg);
};
const ai = env.AI_URL || "http://127.0.0.1:8027";
const ipfs = env.IPFS_URL || "http://127.0.0.1:5001";
async function request(url, body) {
  const res = await fetch(url, {
    method: "POST",
    body,
    signal: AbortSignal.timeout(20000),
    headers:
      typeof body === "string" ? { "Content-Type": "application/json" } : {},
  });
  check(res.ok, "Service request failed");
  return res;
}
async function upload(data) {
  const iv = crypto.randomBytes(12),
    cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const buf = Buffer.concat([
    iv,
    cipher.update(JSON.stringify(data)),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  const form = new FormData();
  form.append("file", new Blob([buf]), "sealed.bin");
  const cid = (
    await (
      await request(ipfs + "/api/v0/add?pin=true&cid-version=1", form)
    ).json()
  ).Hash;
  const digest = id(JSON.stringify(data));
  await put(digest, "proof", { cid });
  return digest;
}
async function proof(hash) {
  const r = await get(hash);
  if (!r?.cid) return null;
  const b = Buffer.from(
    await (
      await request(ipfs + "/api/v0/cat?arg=" + encodeURIComponent(r.cid))
    ).arrayBuffer(),
  );
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    b.subarray(0, 12),
  );
  decipher.setAuthTag(b.subarray(-16));
  const text = Buffer.concat([
    decipher.update(b.subarray(12, -16)),
    decipher.final(),
  ]).toString();
  check(id(text) === hash, "Evidence mismatch");
  return { ...JSON.parse(text), cid: r.cid };
}
const clean = (s, n) => {
  check(
    typeof s === "string" && s.trim() && s.length <= n,
    "Check field length",
  );
  return s.trim();
};
const blockTime = async () => Number((await rpc.getBlock("latest")).timestamp);
const send = async (tx) => (await tx).wait();
async function prepare(actor, b) {
  const sender = remote ? actor : accounts[actor].address;
  let target = c,
    method = b.action,
    args = [],
    value = 0n;
  if (method === "create") {
    check(
      Array.isArray(b.plan) && b.plan.length >= 1 && b.plan.length <= 20,
      "Add 1–20 milestones",
    );
    const start = await blockTime();
    const plan = b.plan.map((m) => ({
      name: clean(m.name, 100),
      requirements: clean(m.requirements, 3000),
      amount: clean(m.amount, 40),
      days: Number(m.days),
    }));
    check(
      plan.every(
        (m) =>
          Number.isInteger(m.days) &&
          m.days >= 1 &&
          m.days <= 365 &&
          parseEther(m.amount) > 0n,
      ),
      "Invalid price or due date",
    );
    const terms = {
      title: clean(b.title, 100),
      plan,
      nonce: crypto.randomUUID(),
    };
    const digest = id(JSON.stringify(terms));
    await put(digest, "terms", terms);
    const amounts = plan.map((m) => parseEther(m.amount));
    args = [
      remote ? getAddress(b.worker) : accounts[1].address,
      remote ? getAddress(b.arbiter) : accounts[2].address,
      !!b.token,
      digest,
      amounts,
      plan.map((m) => start + m.days * 86400),
    ];
    if (!b.token) value = amounts.reduce((a, x) => a + x, 0n);
  } else if (method === "faucet" || method === "allow") {
    target = token;
    if (method === "allow") {
      method = "approve";
      args = [c.target, parseEther(clean(b.amount, 40))];
    }
  } else if (method === "withdraw") {
    args = [b.token ? token.target : ZeroAddress];
  } else {
    check(
      ["submit", "approve", "refund", "dispute", "resolve", "expire"].includes(
        method,
      ),
      "Unknown operation",
    );
    const a = Number(b.deal),
      i = Number(b.item);
    const d = await c.deals(a);
    check(i >= 0 && i < Number(d.count), "Unknown milestone");
    args = [a, i];
    if (method === "submit" || method === "dispute") {
      check(
        sender === d.worker || (method === "dispute" && sender === d.client),
        "Incorrect role",
      );
      const data = {
        note: clean(b.note, 6000),
        name: String(b.filename || "").slice(0, 100),
        file: String(b.file || ""),
        nonce: crypto.randomUUID(),
      };
      check(data.file.length <= 2800000, "Max 2 MB");
      args.push(await upload(data));
    }
    if (method === "resolve") args.push(parseEther(clean(b.award, 40)));
  }
  const tx = {
    to: target.target,
    data: target.interface.encodeFunctionData(method, args),
    value: toQuantity(value),
  };
  if (remote) return tx;
  const receipt = await send(accounts[actor].sendTransaction(tx));
  return { hash: receipt.hash };
}
const waitFor = async (fn) => {
  for (let i = 0; i < 60; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i === 59) throw e;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
};
await waitFor(() => request(ipfs + "/api/v0/version"));
if (!remote) {
  await prepare(0, { action: "faucet" });
  await prepare(0, { action: "allow", amount: "500" });
  await prepare(0, {
    action: "create",
    title: "Studio website",
    token: true,
    plan: [
      {
        name: "Landing page",
        amount: "200",
        days: 5,
        requirements: "Deliver responsive homepage\nInclude a contact form",
      },
      {
        name: "Design handoff",
        amount: "300",
        days: 9,
        requirements:
          "Provide the source files\nInclude the icon library\nSupply a colour guide",
      },
    ],
  });
  const act = (who, action, item, note) =>
    prepare(who, { action, item, deal: 1, note });
  await act(1, "submit", 0, "Responsive homepage and contact form delivered.");
  await act(0, "approve", 0);
  await act(
    1,
    "submit",
    1,
    "I uploaded the source files. The icon library is missing. Colour guide attached.",
  );
  await act(0, "dispute", 1, "The icon library is missing from this handoff.");
  await prepare(0, {
    action: "create",
    title: "Analytics dashboard",
    plan: [
      {
        name: "Export reports",
        amount: "0.02",
        days: 3,
        requirements: "Download a CSV report\nExport invoices as PDF",
      },
      {
        name: "Mobile layout",
        amount: "0.03",
        days: 7,
        requirements: "Responsive mobile layout\nDark mode toggle",
      },
    ],
  });
  await prepare(1, {
    action: "submit",
    deal: 2,
    item: 0,
    note: "Users can download a CSV report. PDF invoices are pending.",
  });
}
const map = Object.fromEntries(
  c.interface.fragments
    .filter((f) => f.type === "event")
    .map((f) => [f.topicHash, f.name]),
);
let cursor = remote ? Number(env.FROM_BLOCK) : 0;
let indexing;
async function index() {
  const head = Number(await rpc.send("eth_blockNumber", []));
  for (let k = 0; k < 12 && cursor <= head; k++) {
    const to = Math.min(head, cursor + 499);
    const logs = await rpc.send("eth_getLogs", [
      {
        address: c.target,
        fromBlock: toQuantity(cursor),
        toBlock: toQuantity(to),
      },
    ]);
    const p = spawnSync(
      env.INDEXER || "./indexer/target/release/trust-index",
      [],
      {
        input: JSON.stringify({
          address: c.target.toLowerCase(),
          map,
          logs: logs.map((l) => ({ ...l, address: l.address.toLowerCase() })),
        }),
        encoding: "utf8",
        timeout: 8000,
        maxBuffer: 8e6,
      },
    );
    check(p.status === 0, "Indexer unavailable");
    const rows = JSON.parse(p.stdout);
    for (const row of rows)
      await query(
        "insert into activity values($1,$2,$3,$4,$5) on conflict do nothing",
        scope,
        row.tx,
        row.idx,
        Number(row.block),
        row,
      );
    cursor = to + 1;
  }
}
const sync = () => (indexing ??= index().finally(() => (indexing = null)));
await sync();
const app = express();
app.disable("x-powered-by");
app.use((req, res, next) => {
  if (
    !["localhost", "127.0.0.1"].includes(req.hostname) ||
    (req.headers.origin && req.headers.origin !== "http://" + req.headers.host)
  )
    return res.sendStatus(403);
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Referrer-Policy", "no-referrer");
  if (req.path.startsWith("/api")) res.set("Cache-Control", "no-store");
  next();
});
app.use(express.json({ limit: "3mb" }));
app.get("/api/health", async (req, res) => {
  await query("select 1");
  await request(ipfs + "/api/v0/version");
  const model = await (
    await fetch(ai + "/health", { signal: AbortSignal.timeout(4000) })
  ).json();
  res.json({
    remote,
    contract: c.target,
    token: token.target,
    accounts: accounts.map((s) => s.address),
    model: model.model,
  });
});
app.get("/api/artifact", (req, res) => res.json(abi.TrustLedgerV2));
const sessions = new Map(),
  challenges = new Map();
app.post("/api/challenge", (req, res) => {
  const address = getAddress(req.body.address);
  const text =
    "TrustLedger V2 | " +
    req.headers.host +
    "\nSign in to Sepolia escrow " +
    c.target +
    "\nAddress " +
    address +
    "\nNonce " +
    crypto.randomUUID() +
    "\nNo transfer requested.";
  challenges.set(address, { text, end: Date.now() + 120000 });
  res.json({ text });
});
app.post("/api/login", (req, res) => {
  const address = getAddress(req.body.address),
    challenge = challenges.get(address);
  challenges.delete(address);
  check(
    challenge?.end > Date.now() &&
      verifyMessage(challenge.text, req.body.signature) === address,
    "Signature expired or invalid",
  );
  const ticket = crypto.randomUUID();
  sessions.set(ticket, { address, end: Date.now() + 3600000 });
  res.json({ ticket });
});
app.use("/api", (req, res, next) => {
  const actor = Number(req.get("X-Role"));
  if (remote) {
    const s = sessions.get(req.get("X-Session"));
    if (!(s?.end > Date.now()))
      return res.status(401).json({ error: "Sign in again" });
    req.actor = req.user = s.address;
  } else {
    check([0, 1, 2].includes(actor), "Select a role");
    req.actor = actor;
    req.user = accounts[actor].address;
  }
  next();
});
app.post("/api/action", async (req, res) =>
  res.json(await prepare(req.actor, req.body)),
);
app.get("/api/state", async (req, res) => {
  await sync();
  const user = req.user,
    total = Number(await c.total()),
    deals = [];
  for (let a = total; a >= 1; a--) {
    const d = await c.deals(a);
    if (![d.worker, d.client, d.arbiter].includes(user)) continue;
    const meta = await get(d.terms);
    const parts = await Promise.all(
      Array.from({ length: Number(d.count) }, async (_, i) => {
        const m = await c.items(a, i);
        return {
          ...meta?.plan[i],
          name: meta?.plan[i]?.name || "Milestone " + (i + 1),
          amount: formatEther(m.amount),
          stage: Number(m.stage),
          deadline: Number(m.deadline),
          hash: m.evidence,
        };
      }),
    );
    deals.push({
      id: a,
      title: meta?.title || "Agreement " + a,
      asset: d.asset === ZeroAddress ? "ETH" : "tUSD",
      role: user === d.client ? 0 : user === d.worker ? 1 : 2,
      parts,
    });
  }
  const events = (
    await query(
      "select body from activity where scope=$1 order by height desc, idx desc limit 100",
      scope,
    )
  ).map((r) => r.body);
  const credits = await Promise.all(
    [ZeroAddress, token.target].map(async (a) =>
      formatEther(await c.credit(a, user)),
    ),
  );
  res.json({
    deals,
    events,
    credits,
    user,
    now: await blockTime(),
    balance: formatEther(await token.balanceOf(user)),
    allowance: formatEther(await token.allowance(user, c.target)),
  });
});
app.get("/api/review/:a/:i", async (req, res) => {
  const { a, i } = req.params,
    d = await c.deals(a);
  check([d.worker, d.client, d.arbiter].includes(req.user), "Access denied");
  const m = await c.items(a, i),
    terms = await get(d.terms);
  const submission = await proof(m.evidence),
    reason = await proof(m.reason);
  const requirements = terms?.plan[i]?.requirements;
  let review = [];
  if (submission && requirements)
    review = await (
      await request(
        ai + "/review",
        JSON.stringify({ requirements, delivery: submission.note }),
      )
    ).json();
  res.json({ submission, reason, review });
});
app.use(express.static("dist"));
app.use((e, req, res, next) => {
  res
    .status(400)
    .json({
      error: String(
        e.reason || e.shortMessage || e.message || "Request failed",
      ).slice(0, 180),
    });
});
app.listen(8042, env.BIND || "127.0.0.1", () =>
  console.log("TrustLedger ready on 8042", scope),
);
