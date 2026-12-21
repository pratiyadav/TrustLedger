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


const address="0x534e4b8921664260c02dfd5fbc69d9b63561158a";

const w=window.ethereum?.providers?.find(
  x=>x.isMetaMask
)??window.ethereum;
const roles = ["Client", "Freelancer", "Arbiter"];
const stages = ["Funded", "Submitted", "Disputed", "Released", "Refunded"];
const short = (a) => a.slice(0, 6) + "…" + a.slice(-4);
const eth = (n) => formatEther(n) + " ETH";
const size = (s) => new TextEncoder().encode(s).length;

async function local(p){
  if(BigInt(await p.send("eth_chainId",[]))!==11155111n)
    throw Error("Select Ethereum Sepolia in MetaMask.");
}

async function readChain(){
  if(!w?.isMetaMask)
    throw Error("Enable MetaMask in Chrome.");

  const p=new BrowserProvider(
    w,11155111,{cacheTimeout:-1}
  );

  await local(p);

  const signer=await p.getSigner();

  if((await p.getCode(address)).length!==9816)
    throw Error("Unexpected contract code size.");

  const c=new Contract(address,abi,p);
  const count=Number(await c.count());

  const items=await Promise.all(
    Array.from(
      {length:Math.min(count,12)},
      async(_,i)=>{
        const id=count-i;
        const m=await c.get(id);
        return {
          ...m.toObject(),
          id,
          stage:Number(m.stage)
        };
      }
    )
  );

  return {c,accounts:[signer],items,logs:[]};
}
function App() {
  const [data, setData] = useState(null),
    [who, setWho] = useState(0),
    [wallet, setWallet] = useState(null);
  const [busy, setBusy] = useState(false),
    [msg, setMsg] = useState("Choose Ethereum Sepolia and connect.");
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
  async function refresh(message = "Connected to Ethereum Sepolia.") {
    const next = await readChain();
    setData(next);
    setMsg(message);
  }
  useEffect(() => {
    
    const reset=()=>{setWallet(null);setData(null);setNotes({});setMsg('Wallet changed. Reconnect.');};
    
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

  function connect(){
    run(async ()=>{
      if(!w?.isMetaMask)
        throw Error("Enable MetaMask in Chrome.");

      await w.request({
        method:"eth_requestAccounts"
      });

      if(BigInt(await w.request({
        method:"eth_chainId"
      }))!==11155111n){

        await w.request({
          method:"wallet_switchEthereumChain",
          params:[{chainId:"0xaa36a7"}]
        });
      }

      await refresh();
    });
  }
  function send(method, ...args) {
    run(async () => {
      await local(signer.provider);
      if ((await signer.provider.send("eth_accounts",[]))[0]?.toLowerCase() !== me.toLowerCase())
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
      if (!title || size(title) > 100 || value <= 0n || value > parseEther('0.001'))
        throw Error("Enter a title up to 100 bytes and a positive amount up to 0.001 Sepolia ETH.");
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

  <button disabled={busy} onClick={connect}>
    Connect MetaMask
  </button>
        </main>
    );
  const { items, accounts, logs } = data;
  const mine = items.filter((m) =>
    [m.client, m.freelancer, m.arbiter].includes(me),
  );
  const locked = mine.reduce((a, m) => (m.stage < 3 ? a + m.amount : a), 0n);
  const label=short;
  return (
    <>
      <header>
        <div className="row">
          <strong>◈ TrustLedger</strong>
          <small>● Ethereum Sepolia - 11155111</small>
        </div>
      </header>
      <main>
        <div className="row">
          <div>
            <small>ESCROW WORKSPACE</small>
            <h1>Sepolia dashboard</h1>
          </div>
          <div className="row">

  <a href={"https://sepolia.etherscan.io/address/"+address}>
    Contract history
  </a>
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

  <p>Your roles in the latest 12 milestones.
  All notes are public.</p>
  <>
                  {!mine.length && (
                  <article>
                    <h2>No matching recent milestones</h2>
                    <p>Switch accounts in MetaMask to change roles.</p>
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
                      defaultValue="0.0001"
                      inputMode="decimal"
                    />
                  </label>
                  <label>
                    Freelancer address
                    <input
                      name="worker"
                      required
                      placeholder="0x..."
                    />
                  </label>
                  <label>
                    Arbiter address
                    <input
                      name="judge"
                      required
                      placeholder="0x..."
                    />
                  </label>
                  <button disabled={busy}>Fund milestone</button>
                </form>
              </article>
            )}
            <article>
              
  <small>SEPOLIA TEST ONLY</small>
  <p>Use three different test accounts you control.
  Switch accounts in MetaMask.
  Use fictional data only.</p>
  <p>Contract: {address}</p>
              </article>
          </aside>
        </div>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
