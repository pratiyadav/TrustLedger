import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  BrowserProvider,
  ContractFactory,
  Contract,
  ZeroAddress,
  ZeroHash,
  id,
  toUtf8Bytes,
} from "ethers";
import { network } from "hardhat";
import { artifacts } from "./compile.js";
let net, rpc, buyer, worker, judge, other, c, t;
const wait = async (tx) => (await tx).wait();
const reject = async (tx) =>
  assert.rejects(
    wait(tx),
    (e) => e.code === "CALL_EXCEPTION" || /revert/i.test(e.message),
  );
const advance = async (seconds) => {
  await rpc.send("evm_increaseTime", [seconds]);
  await rpc.send("evm_mine", []);
};
before(async () => {
  net = await network.create();
  rpc = new BrowserProvider(net.provider, undefined, { cacheTimeout: -1 });
  [buyer, worker, judge, other] = await rpc.listAccounts();
});
after(async () => {
  rpc?.destroy();
  await net?.close();
});
async function init() {
  const a = artifacts.TrustLedgerV2;
  c = await new ContractFactory(a.abi, a.bytecode, buyer).deploy();
  await c.waitForDeployment();
  t = new Contract(await c.token(), artifacts.DemoUSD.abi, buyer);
}
const now = async () => (await rpc.getBlock("latest")).timestamp;
async function create(token = false, opts = {}) {
  const n = await now();
  const {
    w = worker.address,
    j = judge.address,
    terms = id("terms"),
    amounts = [101, 49],
    due = [n + 500, n + 1000],
    value = token ? 0 : 150,
  } = opts;
  return c.create(w, j, token, terms, amounts, due, { value });
}
const submit = () => wait(c.connect(worker).submit(1, 0, id("report")));
const dispute = () => wait(c.dispute(1, 0, id("incomplete")));
for (const token of [false, true]) {
  const run = (label, fn) =>
    test((token ? "tUSD" : "ETH") + " • " + label, async () => {
      await init();
      if (token) {
        await wait(t.faucet());
        await wait(t.approve(c.target, 150));
      }
      await wait(create(token));
      const asset = token ? t.target : ZeroAddress;
      const check = async (amount) => {
        assert.equal(await c.credit(asset, worker.address), BigInt(amount));
        assert.equal(
          await c.credit(asset, buyer.address),
          101n - BigInt(amount),
        );
        assert.equal((await c.items(1, 1)).stage, 1n);
        assert.equal((await c.items(1, 0)).stage, 4n);
      };
      await fn(asset, check);
    });
  run("fund both milestones", async (a) => {
    assert.equal((await c.deals(1)).count, 2n);
    assert.equal(
      token ? await t.balanceOf(c.target) : await rpc.getBalance(c.target),
      150n,
    );
    assert.equal((await c.deals(1)).asset, a);
  });
  run("approve, withdraw and reject repeat", async (a, check) => {
    await submit();
    await wait(c.approve(1, 0));
    await check(101);
    await wait(c.connect(worker).withdraw(a));
    await reject(c.connect(worker).withdraw(a));
    assert.equal(
      token ? await t.balanceOf(c.target) : await rpc.getBalance(c.target),
      49n,
    );
  });
  run("voluntary refund", async (a, check) => {
    await wait(c.connect(worker).refund(1, 0));
    await check(0);
  });
  for (const award of [0, 1, 50, 70, 100, 101])
    run("arbiter award " + award, async (a, check) => {
      await submit();
      await dispute();
      await wait(c.connect(judge).resolve(1, 0, award));
      await check(award);
      await reject(c.connect(judge).resolve(1, 0, award));
    });
  run("missed delivery", async (a, check) => {
    await advance(501);
    await reject(c.connect(worker).submit(1, 0, id("late")));
    await wait(c.expire(1, 0));
    await check(0);
  });
  run("silent client", async (a, check) => {
    await submit();
    await advance(259201);
    await reject(c.dispute(1, 0, id("late")));
    await wait(c.connect(other).expire(1, 0));
    await check(101);
  });
  run("arbiter timeout and rounding", async (a, check) => {
    await submit();
    await dispute();
    await advance(604801);
    await reject(c.connect(judge).resolve(1, 0, 100));
    await wait(c.expire(1, 0));
    await check(50);
    await reject(c.expire(1, 0));
  });
  run("evidence matches original bytes only", async () => {
    await submit();
    assert(await c.verify(1, 0, toUtf8Bytes("report")));
    assert(!(await c.verify(1, 0, toUtf8Bytes("edited"))));
  });
  run("both parties withdraw split", async (a) => {
    await submit();
    await dispute();
    await wait(c.connect(judge).resolve(1, 0, 70));
    await wait(c.withdraw(a));
    await wait(c.connect(worker).withdraw(a));
    assert.equal(
      token ? await t.balanceOf(c.target) : await rpc.getBalance(c.target),
      49n,
    );
  });
  for (const [label, action] of Object.entries({
    "outsider cannot submit": () => c.connect(other).submit(1, 0, id("text")),
    "empty submission": () => c.connect(worker).submit(1, 0, ZeroHash),
    "premature approval": () => c.approve(1, 0),
    "premature timeout": () => c.expire(1, 0),
    "missing milestone": () => c.expire(1, 8),
    "outsider refund": () => c.connect(other).refund(1, 0),
    "no withdrawal credit": (a) => c.withdraw(a),
    "worker self approval": async () => {
      await submit();
      return c.connect(worker).approve(1, 0);
    },
    "outsider dispute": async () => {
      await submit();
      return c.connect(other).dispute(1, 0, id("x"));
    },
    "duplicate submission": async () => {
      await submit();
      return c.connect(worker).submit(1, 0, id("new"));
    },
    "unauthorized ruling": async () => {
      await submit();
      await dispute();
      return c.resolve(1, 0, 5);
    },
    "excess award": async () => {
      await submit();
      await dispute();
      return c.connect(judge).resolve(1, 0, 102);
    },
  }))
    run(label, async (a) => reject(action(a)));
}
for (const [name, params] of Object.entries({
  "duplicate role": () => ({ w: buyer.address }),
  "zero worker": () => ({ w: ZeroAddress }),
  "empty terms": () => ({ terms: ZeroHash }),
  "empty plan": () => ({ amounts: [], due: [] }),
  "invalid dates": () => ({ due: [1, 2] }),
  "zero price": () => ({ amounts: [0, 150] }),
  "wrong funding": () => ({ value: 149 }),
  "length mismatch": () => ({ amounts: [150] }),
}))
  test(name, async () => {
    await init();
    await reject(create(false, params()));
  });
test("missing token allowance", async () => {
  await init();
  await wait(t.faucet());
  await reject(create(true));
});
