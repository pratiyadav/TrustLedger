import { network } from "hardhat";
import {
  BrowserProvider,
  Contract,
  ContractFactory,
  parseEther as units,
  formatEther,
  id,
  toUtf8Bytes,
} from "ethers";
import fs from "node:fs";
import assert from "node:assert/strict";
const a = JSON.parse(fs.readFileSync("generated/v2.json"));
const net = await network.create();
const rpc = new BrowserProvider(net.provider, undefined, { cacheTimeout: -1 });
try {
  const [client, worker, judge] = await rpc.listAccounts();
  const c = await new ContractFactory(
    a.TrustLedgerV2.abi,
    a.TrustLedgerV2.bytecode,
    client,
  ).deploy();
  await c.waitForDeployment();
  const t = new Contract(await c.token(), a.DemoUSD.abi, client);
  const rows = [];
  async function log(title, tx) {
    const r = await (await tx).wait();
    assert.equal(r.status, 1);
    console.log(title, r.hash);
    rows.push(
      "<tr><td>" +
        title +
        "</td><td>" +
        r.blockNumber +
        "</td><td>" +
        r.gasUsed +
        "</td><td><code>" +
        r.hash +
        "</code></td></tr>",
    );
  }
  const n = (await rpc.getBlock("latest")).timestamp;
  await log("Mint demo tokens", t.faucet());
  await log("Approve escrow", t.approve(c.target, units("500")));
  await log(
    "Fund both milestones",
    c.create(
      worker.address,
      judge.address,
      true,
      id("Design and handoff"),
      [units("200"), units("300")],
      [n + 86400, n + 172800],
    ),
  );
  await log("Submit design", c.connect(worker).submit(1, 0, id("design.pdf")));
  assert(await c.verify(1, 0, toUtf8Bytes("design.pdf")));
  await log("Approve design", c.approve(1, 0));
  await log(
    "Submit handoff",
    c.connect(worker).submit(1, 1, id("handoff.zip")),
  );
  await log("Dispute handoff", c.dispute(1, 1, id("Missing icons")));
  await log(
    "Award 70% to freelancer",
    c.connect(judge).resolve(1, 1, units("210")),
  );
  const pay = await c.credit(t.target, worker.address),
    refund = await c.credit(t.target, client.address);
  assert.equal(pay, units("410"));
  assert.equal(refund, units("90"));
  await log("Withdraw earnings", c.connect(worker).withdraw(t.target));
  await log("Withdraw refund", c.withdraw(t.target));
  assert.equal(await t.balanceOf(c.target), 0n);
  assert.equal(await t.balanceOf(worker.address), pay);
  assert.equal(await t.balanceOf(client.address), units("500") + refund);
  const page = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>TrustLedger | Settlement receipt</title>
 <style>body{margin:0;background:#f4f6f4;color:#142e32;font:16px system-ui}main{margin:auto;max-width:1100px;padding:4vw}header,section{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}header{border-bottom:1px solid #becdca;padding-bottom:20px}b{font-size:21px}h1{font-size:clamp(30px,5vw,52px);letter-spacing:-.05em;margin:32px 0 4px}p{color:#466466}section{background:#103b40;color:white;border-radius:16px;padding:28px;margin:26px 0}strong{display:block;font-size:32px;color:#9ef4ce}article{overflow:auto;background:white;border-radius:14px}table{width:100%;border-collapse:collapse;text-align:left;font-size:14px}td,th{padding:14px;border-bottom:1px solid #e4edeb;white-space:nowrap}th{color:#426263}code{font-size:12px;overflow-wrap:anywhere}summary{cursor:pointer;font-weight:600;margin:20px 0}</style>
 <main><header><b>TrustLedger / V2</b>Local Hardhat &middot; Chain 31337</header>
 <h1>Agreement 01 settled</h1><p>Design approved in full. Handoff disputed and settled by the arbiter.</p>
 <section><div>Funded<strong>500 tUSD</strong></div><div>Freelancer<strong>${formatEther(pay)} tUSD</strong></div><div>Client refund<strong>${formatEther(refund)} tUSD</strong></div><div>Remaining<strong>0 tUSD</strong></div></section>
 <article><table><tr><th>Milestone</th><th>Funded</th><th>Paid</th><th>Refunded</th></tr><tr><td>01 &nbsp; Design</td><td>200</td><td>200</td><td>0</td></tr><tr><td>02 &nbsp; Handoff</td><td>300</td><td>210</td><td>90</td></tr></table></article>
 <details open><summary>Transaction receipts (${rows.length})</summary><article><table><tr><th>Action</th><th>Block</th><th>Gas</th><th>Local transaction hash</th></tr>${rows.join("")}</table></article></details>
 <p>Ephemeral test network. No real funds. These transactions are local to this run.</p><code>Contract ${c.target}</code></main>`;
  fs.writeFileSync("generated/receipt.html", page);
  console.log(
    "PASS: 410 tUSD paid, 90 refunded, 0 held. See generated/receipt.html",
  );
} finally {
  rpc.destroy();
  await net.close();
}
