import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  JsonRpcProvider,
  BrowserProvider,
  Contract,
  formatEther,
  parseEther,
  getAddress,
} from "ethers";
import abi from "../generated/abi.json";
import "./style.css";

const rpc = new JsonRpcProvider("http://127.0.0.1:8545", 31337, {
  cacheTimeout: -1,
});
const roles = ["Client", "Freelancer", "Arbiter"];
const stages = ["Funded", "Submitted", "Disputed", "Released", "Refunded"];
const short = (a) => a.slice(0, 6) + "…" + a.slice(-4);
const eth = (n) => formatEther(n) + " ETH";
const size = (s) => new TextEncoder().encode(s).length;
const local = async (p) => {
  if (BigInt(await p.send("eth_chainId", [])) !== 31337n)
    throw Error("Select the local Hardhat chain (31337).");
};
async function readChain() {
  await local(rpc);
  const { address } = await (
    await fetch("/local.json", { cache: "no-store" })
  ).json();
  if (!address || (await rpc.getCode(address)) === "0x")
    throw Error("Run npm.cmd run deploy and refresh.");
  const c = new Contract(address, abi, rpc);
  const accounts = (await rpc.listAccounts()).slice(0, 3);
  const [count, logs] = await Promise.all([c.count(), c.queryFilter("*", 0)]);
  const items = await Promise.all(
    Array.from({ length: Number(count) }, async (_, i) => {
      const id = Number(count) - i,
        m = await c.get(id);
      return { ...m.toObject(), id, stage: Number(m.stage) };
    }),
  );
  return { c, accounts, items, logs: logs.reverse() };
}
function App() {
  const [data, setData] = useState(null),
    [who, setWho] = useState(0),
    [wallet, setWallet] = useState(null);
  const [busy, setBusy] = useState(false),
    [msg, setMsg] = useState("Connecting to Hardhat…");
  const [notes, setNotes] = useState({}),
    [credit, setCredit] = useState(0n);
  const [tab, setTab] = useState("Milestones");
  const signer = wallet || data?.accounts[who],
    me = signer?.address;
  async function run(fn) {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setMsg(e.reason || e.shortMessage || e.message);
    } finally {
      setBusy(false);
    }
  }
  async function refresh(message = "Synced with the local chain.") {
    const next = await readChain();
    setData(next);
    setMsg(message);
  }
  useEffect(() => {
    run(() => refresh());
    const reset = () => location.reload();
    const w = window.ethereum;
    w?.on?.("accountsChanged", reset);
    w?.on?.("chainChanged", reset);
    return () => {
      w?.removeListener?.("accountsChanged", reset);
      w?.removeListener?.("chainChanged", reset);
    };
  }, []);
  useEffect(() => {
    let current = true;
    setCredit(0n);
    if (me)
      data.c
        .credit(me)
        .then((v) => {
          if (current) setCredit(v);
        })
        .catch((e) => setMsg(e.message));
    return () => {
      current = false;
    };
  }, [data, me]);
  function connect() {
    run(async () => {
      if (!window.ethereum)
        throw Error("No wallet detected. Use the three demo accounts instead.");
      const p = new BrowserProvider(window.ethereum);
      await local(p);
      await p.send("eth_requestAccounts", []);
      const s = await p.getSigner();
      if (
        (await p.getCode(data.c.target)) !== (await rpc.getCode(data.c.target))
      )
        throw Error("Wallet is on a different network.");
      setWallet(s);
      setMsg("Wallet connected. Use local test ETH only.");
    });
  }
  function send(method, ...args) {
    run(async () => {
      await local(signer.provider);
      if (wallet && (await signer.provider.getSigner()).address !== me)
        throw Error("Reconnect your wallet.");
      setMsg("Waiting for confirmation…");
      const tx = await data.c.connect(signer)[method](...args);
      await tx.wait();
      await refresh("Confirmed • " + short(tx.hash));
      setNotes({});
      setTab("Milestones");
    });
  }
  function fund(event) {
    event.preventDefault();
    try {
      const f = new FormData(event.currentTarget);
      const title = f.get("title").trim(),
        value = parseEther(f.get("amount"));
      const worker = getAddress(f.get("worker").trim()),
        judge = getAddress(f.get("judge").trim());
      if (!title || size(title) > 100 || value <= 0n)
        throw Error("Enter a title up to 100 bytes and a positive amount.");
      if (new Set([worker, judge, me]).size !== 3)
        throw Error("Choose three distinct addresses.");
      send("fund", title, worker, judge, { value });
    } catch (e) {
      setMsg(e.shortMessage || e.message);
    }
  }
  if (!data)
    return (
      <main>
        <h1>TrustLedger</h1>
        <p>{msg}</p>
        <p>
          Start the local chain and deploy the contract before opening this
          page.
        </p>
        <button onClick={() => location.reload()}>Retry</button>
      </main>
    );
  const { items, accounts, logs } = data;
  const mine = items.filter((m) =>
    [m.client, m.freelancer, m.arbiter].includes(me),
  );
  const locked = mine.reduce((a, m) => (m.stage < 3 ? a + m.amount : a), 0n);
  const label = (a) =>
    roles[accounts.findIndex((s) => s.address === a)] || short(a);
  return (
    <>
      <header>
        <div className="row">
          <strong>◈ TrustLedger</strong>
          <small>● Local only · 31337</small>
        </div>
      </header>
      <main>
        <div className="row">
          <div>
            <small>ESCROW WORKSPACE</small>
            <h1>{wallet ? "Wallet" : roles[who]} dashboard</h1>
          </div>
          <div className="row">
            <select
              aria-label="Active account"
              disabled={busy}
              value={wallet ? "wallet" : who}
              onChange={(e) => {
                setWallet(null);
                setWho(+e.target.value);
                setNotes({});
                setTab("Milestones");
              }}
            >
              {wallet && <option value="wallet">MetaMask</option>}
              {accounts.map((a, i) => (
                <option key={i} value={i}>
                  {roles[i]} · {short(a.address)}
                </option>
              ))}
            </select>
            <button disabled={busy} onClick={connect}>
              MetaMask
            </button>
          </div>
        </div>
        <p className="address">Active account · {me}</p>
        <section className="stats">
          <div>
            Locked in my milestones<b>{eth(locked)}</b>
          </div>
          <div>
            Open disputes<b>{mine.filter((m) => m.stage === 2).length}</b>
          </div>
          <div>
            Available to withdraw<b>{eth(credit)}</b>
          </div>
          <button disabled={!credit || busy} onClick={() => send("withdraw")}>
            Withdraw
          </button>
        </section>
        <div className="row status">
          <span role="status">{msg}</span>
          <button disabled={busy} onClick={() => run(() => refresh())}>
            Refresh
          </button>
        </div>
        <div className="grid">
          <div>
            <nav>
              {["Milestones", "History"].map((t) => (
                <button
                  key={t}
                  className={tab === t ? "selected" : ""}
                  onClick={() => setTab(t)}
                >
                  {t}
                </button>
              ))}
            </nav>
            {tab === "History" ? (
              <article>
                <h2>All contract events</h2>
                {!logs.length && <p>No transactions yet.</p>}
                {logs.map((l) => (
                  <div className="event" key={l.transactionHash + l.index}>
                    <strong>
                      {l.eventName === "Updated"
                        ? "#" + l.args.id + " · " + stages[Number(l.args.stage)]
                        : "Withdrawal"}{" "}
                      · {eth(l.args.amount)}
                    </strong>
                    <p>
                      {label(l.args.actor || l.args.payee)} · Block{" "}
                      {l.blockNumber}
                    </p>
                    <code>{l.transactionHash}</code>
                  </div>
                ))}
              </article>
            ) : (
              <>
                {!mine.length && (
                  <article>
                    <h2>No milestones yet</h2>
                    <p>Switch to Client and fund a milestone to begin.</p>
                  </article>
                )}
                {mine.map((m) => {
                  const worker = me === m.freelancer,
                    client = me === m.client,
                    judge = me === m.arbiter;
                  const note = (notes[m.id] || "").trim(),
                    valid = !!note && size(note) <= 240;
                  return (
                    <article key={m.id}>
                      <div className="row">
                        <small>
                          #{m.id} · {stages[m.stage]}
                        </small>
                        <strong>{eth(m.amount)}</strong>
                      </div>
                      <h2>{m.title}</h2>
                      <details>
                        <summary>Participants</summary>
                        {["client", "freelancer", "arbiter"].map((k) => (
                          <p key={k}>
                            {k} · {m[k]}
                          </p>
                        ))}
                      </details>
                      {m.delivery && <p>Delivery · {m.delivery}</p>}
                      {m.reason && <p>Dispute · {m.reason}</p>}
                      {m.stage < 2 && !judge && (
                        <input
                          aria-label="Note"
                          placeholder="Delivery note or dispute reason"
                          value={notes[m.id] || ""}
                          onChange={(e) =>
                            setNotes({ ...notes, [m.id]: e.target.value })
                          }
                        />
                      )}
                      <div className="actions">
                        {worker && m.stage === 0 && (
                          <button
                            disabled={busy || !valid}
                            onClick={() => send("submit", m.id, note)}
                          >
                            Submit work
                          </button>
                        )}
                        {client && m.stage === 1 && (
                          <button
                            disabled={busy}
                            onClick={() => send("approve", m.id)}
                          >
                            Approve release
                          </button>
                        )}
                        {worker && m.stage < 2 && (
                          <button
                            disabled={busy}
                            onClick={() => send("refund", m.id)}
                          >
                            Refund client
                          </button>
                        )}
                        {!judge && m.stage < 2 && (
                          <button
                            className="warn"
                            disabled={busy || !valid}
                            onClick={() => send("dispute", m.id, note)}
                          >
                            Open dispute
                          </button>
                        )}
                        {judge && m.stage === 2 && (
                          <>
                            <button
                              disabled={busy}
                              onClick={() => send("resolve", m.id, true)}
                            >
                              Pay freelancer
                            </button>
                            <button
                              disabled={busy}
                              onClick={() => send("resolve", m.id, false)}
                            >
                              Return to client
                            </button>
                          </>
                        )}
                      </div>
                    </article>
                  );
                })}
              </>
            )}
          </div>
          <aside>
            {(wallet || who === 0) && (
              <article>
                <h2>New milestone</h2>
                <form onSubmit={fund}>
                  <label>
                    Project / milestone
                    <input
                      required
                      name="title"
                      defaultValue="Atlas / Landing page"
                    />
                  </label>
                  <label>
                    Test ETH
                    <input
                      required
                      name="amount"
                      defaultValue="0.1"
                      inputMode="decimal"
                    />
                  </label>
                  <label>
                    Freelancer address
                    <input
                      name="worker"
                      required
                      defaultValue={accounts[1].address}
                    />
                  </label>
                  <label>
                    Arbiter address
                    <input
                      name="judge"
                      required
                      defaultValue={accounts[2].address}
                    />
                  </label>
                  <button disabled={busy}>Fund milestone</button>
                </form>
              </article>
            )}
            <article>
              <small>LOCAL DEMO</small>
              <p>
                Switch accounts to act as each participant. Use fictional data
                and test ETH only.
              </p>
              <details>
                <summary>Contract and demo addresses</summary>
                <p>Contract · {data.c.target}</p>
                {accounts.map((a, i) => (
                  <p key={i}>
                    {roles[i]} · {a.address}
                  </p>
                ))}
              </details>
            </article>
          </aside>
        </div>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
