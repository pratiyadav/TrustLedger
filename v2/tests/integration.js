// Only for a fresh, disposable local demo. Never send transactions to Sepolia.
import assert from "node:assert/strict";
import { Wallet } from "ethers";
const url = "http://127.0.0.1:8042/api/";
let checks = 0;
function ok(value, name) {
  assert(value, name);
  checks++;
  console.log("PASS", name);
}
async function call(path, role = 0, body, expected = 200) {
  const r = await fetch(url + path, {
    headers: { "Content-Type": "application/json", "X-Role": String(role) },
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await r.json();
  assert.equal(r.status, expected, JSON.stringify(result));
  return result;
}
const health = await call("health");
ok(health.remote === false, "Local chain");
ok(health.accounts.length === 3, "Three roles");
ok(health.model === "all-MiniLM-L6-v2", "Model loaded");
const state = (r = 0) => call("state", r);
const first = await state();
ok(first.deals.length === 2, "Demo seed");
ok(
  first.events.some((x) => x.kind === "Created"),
  "Indexed creation",
);
ok(
  first.events.some((x) => x.kind === "Disputed"),
  "Indexed dispute",
);
ok(
  first.events.some((x) => x.kind === "Settled"),
  "Indexed settlement",
);
const report = await call("review/1/1", 2);
ok(report.review.length === 3, "Criteria count");
ok(report.review[1].label === "Check wording", "Negation warning");
ok(report.submission.cid.startsWith("b"), "IPFS evidence");
ok(report.reason.note.includes("missing"), "Dispute retrieval");
ok((await call("artifact")).bytecode.startsWith("0x"), "Deployment artifact");
const w = Wallet.createRandom(),
  address = w.address;
const { text } = await call("challenge", 0, { address });
const signature = await w.signMessage(text);
ok(
  (await call("login", 0, { signature, address })).ticket,
  "Signed wallet challenge",
);
ok(
  (await call("login", 0, { signature, address }, 400)).error,
  "Reject nonce reuse",
);
ok((await call("state", 9, null, 400)).error, "Invalid demo role");
const action = (r, action, params = {}, status = 200) =>
  call("action", r, { action, deal: 1, item: 1, ...params }, status);
ok((await action(2, "unknown", {}, 400)).error, "Invalid action");
ok(
  (await action(0, "resolve", { award: "99" }, 400)).error,
  "Only judge resolves",
);
ok((await action(2, "resolve", { award: "210" })).hash, "Split ruling");
ok((await state(1)).credits[1] === "410.0", "Freelancer credit");
ok((await state()).credits[1] === "90.0", "Buyer credit");
ok((await action(1, "withdraw", { token: true })).hash, "Withdraw tokens");
ok((await state(1)).credits[1] === "0.0", "Clear credit");
ok(
  (
    await action(1, "submit", {
      deal: 2,
      item: 1,
      note: "Mobile layout and dark mode",
      filename: "test.txt",
      file: "YWJj",
    })
  ).hash,
  "Upload evidence",
);
ok(
  (await call("review/2/1")).submission.file === "YWJj",
  "Encrypted attachment round trip",
);
ok((await action(0, "approve", { deal: 2, item: 1 })).hash, "Pay ETH");
ok((await state(1)).credits[0] === "0.03", "Native balance");
ok(
  (
    await action(0, "create", {
      title: "Third",
      plan: [
        { name: "Test", amount: "0.01", days: 1, requirements: "Invoice" },
      ],
    })
  ).hash,
  "New contract agreement",
);
ok((await state()).deals[0].title === "Third", "Postgres metadata");
console.log(checks, "integration checks passed");
