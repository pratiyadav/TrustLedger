import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { BrowserProvider, ContractFactory, ZeroAddress } from "ethers";
import { network } from "hardhat";
import fs from "node:fs";

let chain, rpc, client, worker, judge, outsider;
const { abi, bytecode } = JSON.parse(
  fs.readFileSync("generated/contract.json"),
);
before(async () => {
  chain = await network.create();
  rpc = new BrowserProvider(chain.provider, undefined, { cacheTimeout: -1 });
  [client, worker, judge, outsider] = await rpc.listAccounts();
});
after(async () => {
  rpc.destroy();
  await chain.close();
});
async function fixture() {
  const c = await new ContractFactory(abi, bytecode, client).deploy();
  await c.waitForDeployment();
  await (
    await c.fund("Prototype", worker.address, judge.address, { value: 50n })
  ).wait();
  return c;
}
const balance = (c) => rpc.getBalance(c.target);
test("a funded milestone locks the correct amount", async () => {
  const c = await fixture();
  assert.equal(await balance(c), 50n);
  assert.equal((await c.get(1)).client, client.address);
  assert.equal((await c.get(1)).stage, 0n);
});
test("reject invalid funding and unknown IDs", async () => {
  const c = await fixture();
  await assert.rejects(c.get(0));
  await assert.rejects(c.fund("X", worker.address, judge.address));
  for (const address of [client.address, judge.address, ZeroAddress])
    await assert.rejects(c.fund("X", address, judge.address, { value: 1n }));
});
test("only worker submits and only client approves after delivery", async () => {
  const c = await fixture();
  await assert.rejects(c.approve(1));
  await assert.rejects(c.submit(1, "No"));
  await assert.rejects(c.connect(worker).submit(1, ""));
  await (await c.connect(worker).submit(1, "Ready")).wait();
  assert.equal((await c.get(1)).delivery, "Ready");
  await assert.rejects(c.connect(outsider).approve(1));
  await (await c.approve(1)).wait();
  assert.equal(await c.credit(worker.address), 50n);
  await assert.rejects(c.approve(1));
  await assert.rejects(c.connect(worker).refund(1));
  await assert.rejects(c.withdraw());
  await (await c.connect(worker).withdraw()).wait();
  assert.equal(await balance(c), 0n);
  await assert.rejects(c.connect(worker).withdraw());
});
test("voluntary refund leaves other milestones intact", async () => {
  const c = await fixture();
  await (
    await c.fund("Second", worker.address, judge.address, { value: 7n })
  ).wait();
  await assert.rejects(c.refund(1));
  await (await c.connect(worker).refund(1)).wait();
  await (await c.withdraw()).wait();
  assert.equal(await balance(c), 7n);
  assert.equal((await c.get(2)).stage, 0n);
});
for (const pay of [true, false])
  test("arbitration awards " + (pay ? "worker" : "client"), async () => {
    const c = await fixture();
    await assert.rejects(c.connect(outsider).dispute(1, "No"));
    await assert.rejects(c.connect(judge).resolve(1, pay));
    await (await c.connect(worker).submit(1, "v1")).wait();
    await (await c.connect(pay ? worker : client).dispute(1, "Scope")).wait();
    await assert.rejects(c.approve(1));
    await assert.rejects(c.connect(worker).refund(1));
    await assert.rejects(c.resolve(1, pay));
    await (await c.connect(judge).resolve(1, pay)).wait();
    await assert.rejects(c.connect(judge).resolve(1, !pay));
    assert.equal(await c.credit((pay ? worker : client).address), 50n);
    assert.equal((await c.get(1)).stage, pay ? 3n : 4n);
  });
