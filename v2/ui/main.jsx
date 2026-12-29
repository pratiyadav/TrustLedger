import React, { useState as state, useEffect as effect } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserProvider, hexlify, toUtf8Bytes, getAddress,
  ContractFactory,
  formatEther,
  parseEther,
} from "ethers";
import "./style.css";
const roles = ["Client", "Freelancer", "Arbiter"],
  stages = ["", "Funded", "Submitted", "Disputed", "Settled"];
const short = (s) => s?.slice(0, 6) + "…" + s?.slice(-4);
let ticket = "",
  signer;
async function api(path, role = 0, data) {
  const res = await fetch("/api/" + path, {
    signal: AbortSignal.timeout(path==="state"?45000:25000),
    method: data ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      "X-Role": String(role),
      "X-Session": ticket,
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "Request failed");
  return result;
}
let selected;
let announced;
window.addEventListener("eip6963:announceProvider",e=>{
  if(e.detail?.info?.rdns==="io.metamask") announced=e.detail.provider;
});
window.dispatchEvent(new Event("eip6963:requestProvider"));
function choose(){
 const p=window.ethereum;
 const candidates=(p?.providers||[p]).filter(w=>w?.isMetaMask&&!w.isRabby&&!w.isCoinbaseWallet&&!w.isBraveWallet);
 const w=announced||(candidates.length===1?candidates[0]:null);
 if(!w?.request)throw Error("MetaMask not detected. Check extension access for this page.");
 return w;
}
async function timed(label,job,ms=15000){
 let timer;
 try{return await Promise.race([job,new Promise((_,fail)=>{timer=setTimeout(()=>fail(Error(label+" timed out. Check MetaMask and Alt+Tab for a pending window.")),ms)})])}
 catch(e){
 if(e.code===-32002)throw Error("Request already pending. Check MetaMask or Alt+Tab before retrying.");
 if(e.code===4001)throw Error("Wallet request declined.");
 if(e.message?.includes("timed out"))throw e;
 throw Error(label+": "+(e.shortMessage||e.message));
 }finally{clearTimeout(timer)}
}
async function wallet(progress=()=>{}){
 const w=choose();
 progress("Checking wallet access…");
 let accounts=await timed("Account lookup",w.request({method:"eth_accounts"}));
 if(!accounts.length){
   progress("Open MetaMask to connect your account…");
   accounts=await timed("Connection",w.request({method:"eth_requestAccounts"}),60000);
 }
 if(!accounts[0])throw Error("Select a MetaMask account.");
 progress("Checking Ethereum Sepolia…");
 if(await timed("Network check",w.request({method:"eth_chainId"}))!=="0xaa36a7")throw Error("Select Ethereum Sepolia in MetaMask and reconnect.");
 const provider=new BrowserProvider(w);
 selected=w;
 return timed("Signer setup",provider.getSigner(accounts[0]));
}
const blank = () => ({ name: "", amount: "", days: 7, requirements: "" });
function App() {
  const [linked,link]=state("");
  const [h, H] = state(),
    [s, S] = state(),
    [role, R] = state(0),
    [notice, N] = state(""),
    [busy, B] = state(false),
    [tab, T] = state("Agreements"),
    [sel, L] = state([1, 1]),
    [review, V] = state(),
    [form, F] = state({ title: "", plan: [blank()], token: false }),
    [note, M] = state(""),
    [file, U] = state(),
    [award, A] = state(""),
    [deployment, P] = state(null),
    [warning, W] = state("");
  const deal = s?.deals.find((d) => d.id === sel[0]),
    m = deal?.parts[sel[1]],
    pos = { deal: sel[0], item: sel[1] };
  const run = async (f) => {
    if (busy) return;
    B(true);
    N("");
    try {
      await f();
    } catch (e) {
      N(e.shortMessage || e.message);
    } finally {
      B(false);
    }
  };
  async function load(r = role) {
    const next = await api("state", r);
    S(next);
    if (!next.deals.some((d) => d.id === sel[0] && d.parts[sel[1]]))
      L([next.deals[0]?.id, 0]);
  }
  effect(() => {
    run(async () => {
      const config = await api("health");
      H(config);
      if (!config.remote) await load();
    });
  }, []);
  effect(() => {
    if (!h?.remote || !linked) return;
    const reset = () => location.reload();
    selected?.on?.("accountsChanged", reset);
    selected?.on?.("chainChanged", reset);
    return () => {
      selected?.removeListener?.("accountsChanged", reset);
      selected?.removeListener?.("chainChanged", reset);
    };
  }, [h,linked]);
  effect(() => {
    let alive = true;
    V(null);
    M("");
    A("");
    U(null);
    W("");
    if (m && m.stage > 1)
      api("review/" + sel.join("/"), role)
        .then((x) => alive && V(x))
        .catch((e) => alive && W(e.message));
    return () => {
      alive = false;
    };
  }, [sel, role, m?.stage]);
  effect(() => {
    if (!s) return;
    let active = true;
    const interval = setInterval(
      async () => {
        if (busy) return;
        try {
          const n = await api("state", role);
          if (active && n.events[0]?.tx !== s.events[0]?.tx) {
            S(n);
            N("New activity • " + n.events[0]?.kind);
          }
        } catch (e) {
          if (active) N(e.message);
        }
      },
      h.remote ? 30000 : 8000,
    );
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [s, busy, role]);
  async function transact(action, fields = {}) {
    const tx = await api("action", role, { action, ...fields });
    let hash = tx.hash;
    if (h.remote) {
      if (
        (await selected.request({ method: "eth_chainId" })) !==
        "0xaa36a7"
      )
        throw Error("Switch to Sepolia");
      if (![h.contract, h.token].includes(tx.to))
        throw Error("Unexpected contract");
      const sent = await signer.sendTransaction(tx);
      N("Waiting for Sepolia confirmation");
      await sent.wait();
      hash = sent.hash;
    }
    const next = await api("state", role);
    S(next);
    if (action === "create") {
      L([next.deals[0]?.id, 0]);
      F({ title: "", plan: [blank()], token: false });
      T("Agreements");
    }
    N("Confirmed • " + short(hash));
  }
  const act = (action, data = {}) =>
    run(() => transact(action, { ...pos, ...data }));
  function submit(action) {
    run(async () => {
      if (file?.size > 2000000) throw Error("Choose a file below 2 MB");
      let content = "";
      if (file)
        content = await new Promise((ok, no) => {
          const reader = new FileReader();
          reader.onload = () => ok(reader.result.split(",")[1]);
          reader.onerror = no;
          reader.readAsDataURL(file);
        });
      await transact(action, {
        ...pos,
        note,
        filename: file?.name,
        file: content,
      });
    });
  }
  const count = (stage) =>
    s?.deals.flatMap((d) => d.parts).filter((x) => x.stage === stage).length;
  const update = (i, key, val) =>
    F({
      ...form,
      plan: form.plan.map((x, n) => (i === n ? { ...x, [key]: val } : x)),
    });
  const actionText = m?.stage === 1 ? "Submit evidence" : "Open dispute";
  const late = m && s.now >= m.deadline;
  const calc = () =>
    formatEther(
      form.plan.reduce((sum, x) => sum + parseEther(x.amount || "0"), 0n),
    );
  return (
    <>
      <header>
        <div className="wrap bar">
          <div className="logo">
            <i>◆</i> TrustLedger <small>V2</small>
          </div>
          <div className="line">
            <span className="badge">
              {h?.remote ? "Sepolia" : "Local demo"}
            </span>
            {h && !h.remote && (
              <select
                aria-label="Demo role"
                disabled={busy}
                value={role}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  run(async () => {
                    await load(next);
                    R(next);
                    T("Agreements");
                  });
                }}
              >
                {roles.map((r, i) => (
                  <option key={r} value={i}>
                    {r}
                  </option>
                ))}
              </select>
            )}
            {s && <code>{short(s.user)}</code>}
          </div>
        </div>
      </header>
      <main className="wrap">
        <nav>
          {["Agreements", "Activity", "Sepolia"].map((x) => (
            <button
              key={x}
              className={tab === x ? "on" : ""}
              onClick={() => T(x)}
            >
              {x}
            </button>
          ))}
          {s && (
            <button
              className="right"
              disabled={busy}
              onClick={() => run(() => load())}
            >
              ↻ Refresh
            </button>
          )}
        </nav>
        {(notice || busy) && (
          <div role="status">
            {busy && !notice ? "Working… " : ""}
            {notice}
          </div>
        )}
        {h?.remote && !s && (
          <article>
          <h2>Sepolia sign-in</h2>
          {linked?<><p>Connected account</p><code>{linked}</code>
          <p>Sign the TrustLedger V2 login message. No payment or token approval is required.</p>
          <button disabled={busy} onClick={()=>run(async()=>{
            if(!ticket){
              N("Requesting sign-in message…");
              const {text}=await timed("Login challenge",api("challenge",0,{address:linked}));
              const lines=text.split("\n");
              if(lines.length!==5||lines[0]!=="TrustLedger V2 | "+location.host||lines[1]!=="Sign in to Sepolia escrow "+h.contract||lines[2]!=="Address "+linked||!/^Nonce [0-9a-f-]{36}$/.test(lines[3])||lines[4]!=="No transfer requested.")throw Error("Unexpected sign-in message. Stopped.");
              N("Waiting for your signature. Open MetaMask or press Alt+Tab…");
              const signature=await timed("Signature",selected.request({method:"personal_sign",params:[hexlify(toUtf8Bytes(text)),linked.toLowerCase()]}),90000);
              N("Verifying your signature…");
              ticket=(await timed("Signature verification",api("login",0,{address:linked,signature}))).ticket;
            }
            N("Signed in. Loading Sepolia agreements…");
            try{await timed("Loading agreements",load(),48000)}catch(e){if(e.message.includes("Sign in again"))ticket="";throw e}
            N("Signed in • "+short(linked));
          })}>{ticket?"Retry loading agreements":"Sign login message"}</button>
          <button className="pale" disabled={busy} onClick={()=>location.reload()}>Reconnect</button>
          </>:<><p>Connect first. You will sign separately.</p>
          <button disabled={busy} onClick={()=>run(async()=>{
            signer=await wallet(N);
            link(getAddress(await signer.getAddress()));N("");
          })}>Connect MetaMask</button></>}
          </article>
        )}
        {tab === "Sepolia" && (
          <article>
            <h2>Ethereum Sepolia</h2>
            <p>
              Current contract <code>{h?.contract}</code>
            </p>
            {h?.remote ? (
              <a href={"https://sepolia.etherscan.io/address/" + h.contract}>
                View contract on Etherscan
              </a>
            ) : (
              <>
                <p>
                  Optional deployment. Select a test account on Sepolia.
                  Deployment uses test ETH for gas. Review the wallet prompt.
                  Save the receipt before closing this page.
                </p>
                <button
                  disabled={busy || !!deployment}
                  onClick={() =>
                    run(async () => {
                      const w = await wallet();
                      const a = await api("artifact");
                      const c = await new ContractFactory(
                        a.abi,
                        a.bytecode,
                        w,
                      ).deploy();
                      const tx = c.deploymentTransaction();
                      P({ hash: tx.hash });
                      const r = await tx.wait();
                      P({
                        hash: tx.hash,
                        address: c.target,
                        block: r.blockNumber,
                      });
                    })
                  }
                >
                  Deploy V2 with MetaMask
                </button>
                {deployment && (
                  <>
                    <p>
                      <a
                        href={
                          "https://sepolia.etherscan.io/tx/" + deployment.hash
                        }
                      >
                        Deployment receipt
                      </a>
                    </p>
                    {deployment.address && (
                      <pre>
                        SEPOLIA_ADDRESS={deployment.address}
                        {"\n"}FROM_BLOCK={deployment.block}
                      </pre>
                    )}
                  </>
                )}
                <p>
                  After confirmation follow the Sepolia instructions in
                  README.md. Keep private keys out of this app.
                </p>
              </>
            )}
          </article>
        )}
        {s && tab === "Activity" && (
          <article>
            <h2>Contract activity</h2>
            <p>Latest 100 events · Rust decoder · PostgreSQL</p>
            {s.events.map((e) => (
              <div className="event" key={e.tx + e.idx}>
                <b>{e.kind}</b>
                <span>
                  {e.deal ? "Agreement " + Number(e.deal) : "Withdrawal"}{" "}
                  {e.item ? "• Item " + (Number(e.item) + 1) : ""}
                </span>
                <span>Block {e.block}</span>
                {h.remote ? (
                  <a href={"https://sepolia.etherscan.io/tx/" + e.tx}>
                    {short(e.tx)}
                  </a>
                ) : (
                  <code title={e.tx}>{short(e.tx)}</code>
                )}
                {e.paid && (
                  <small>
                    Paid {formatEther(e.paid)} · Returned{" "}
                    {formatEther(e.returned)}
                  </small>
                )}
              </div>
            ))}
          </article>
        )}
        {s && tab === "New" && (
          <article>
            <h2>Fund a new agreement</h2>
            <p>
              Every milestone is funded up front. Review lasts 3 days. If an
              arbiter misses the 7-day deadline the amount splits equally, with
              odd base units going to the client.
            </p>
            <label>
              Project title
              <input
                value={form.title}
                onChange={(e) => F({ ...form, title: e.target.value })}
              />
            </label>
            {h.remote ? (
              ["worker", "arbiter"].map((k) => (
                <label key={k}>
                  {k} address
                  <input
                    onChange={(e) => F({ ...form, [k]: e.target.value })}
                  />
                </label>
              ))
            ) : (
              <p>Uses the demo freelancer and arbiter accounts.</p>
            )}
            <select
              value={form.token ? "tUSD" : "ETH"}
              onChange={(e) => F({ ...form, token: e.target.value === "tUSD" })}
            >
              <option>ETH</option>
              <option>tUSD</option>
            </select>
            {form.plan.map((x, i) => (
              <fieldset key={i}>
                <legend>Milestone {i + 1}</legend>
                <label>
                  Title
                  <input
                    value={x.name}
                    onChange={(e) => update(i, "name", e.target.value)}
                  />
                </label>
                <div className="line">
                  <label>
                    Amount
                    <input
                      value={x.amount}
                      onChange={(e) => update(i, "amount", e.target.value)}
                    />
                  </label>
                  <label>
                    Due in days
                    <input
                      type="number"
                      min="1"
                      max="365"
                      value={x.days}
                      onChange={(e) => update(i, "days", e.target.value)}
                    />
                  </label>
                </div>
                <label>
                  Acceptance criteria · one per line
                  <textarea
                    value={x.requirements}
                    onChange={(e) => update(i, "requirements", e.target.value)}
                  />
                </label>
              </fieldset>
            ))}
            <div className="line">
              <button
                className="pale"
                disabled={form.plan.length >= 20}
                onClick={() => F({ ...form, plan: [...form.plan, blank()] })}
              >
                + Add milestone
              </button>
              {form.plan.length > 1 && (
                <button
                  className="pale"
                  onClick={() => F({ ...form, plan: form.plan.slice(0, -1) })}
                >
                  Remove last
                </button>
              )}
            </div>
            {form.token && (
              <>
                <p>
                  Balance {s.balance} tUSD · Approved {s.allowance} tUSD
                </p>
                <div className="line">
                  <button disabled={busy} onClick={() => act("faucet")}>
                    Mint 1,000 tUSD
                  </button>
                  <button
                    disabled={busy}
                    onClick={() =>
                      run(() => transact("allow", { amount: calc() }))
                    }
                  >
                    Approve exact total
                  </button>
                </div>
              </>
            )}
            <hr />
            <button
              disabled={busy}
              onClick={() => run(() => transact("create", form))}
            >
              Fund agreement
            </button>{" "}
            <button className="pale" onClick={() => T("Agreements")}>
              Cancel
            </button>
          </article>
        )}
        {s && tab === "Agreements" && (
          <>
            <div className="bar">
              <h1>Escrow overview</h1>
              {(role === 0 || h.remote) && (
                <button onClick={() => T("New")}>+ New agreement</button>
              )}
            </div>
            <section className="stats">
              <div>
                Agreements<strong>{s.deals.length}</strong>
              </div>
              <div>
                In review<strong>{count(2)}</strong>
              </div>
              <div>
                Disputed<strong>{count(3)}</strong>
              </div>
              <div>
                Settled<strong>{count(4)}</strong>
              </div>
            </section>
            {s.credits.map(
              (v, i) =>
                Number(v) > 0 && (
                  <div key={i} className="bar credit">
                    <b>
                      {v} {i ? "tUSD" : "ETH"} available
                    </b>
                    <button
                      disabled={busy}
                      onClick={() => act("withdraw", { token: !!i })}
                    >
                      Withdraw
                    </button>
                  </div>
                ),
            )}
            <div className="grid">
              <aside>
                {!s.deals.length && <p>No agreements for this wallet.</p>}
                {s.deals.map((d) => (
                  <div key={d.id}>
                    <h3>
                      #{d.id} &nbsp; {d.title}
                    </h3>
                    {d.parts.map((x, i) => (
                      <button
                        key={i}
                        className={
                          d.id === sel[0] && i === sel[1]
                            ? "item active"
                            : "item"
                        }
                        onClick={() => L([d.id, i])}
                      >
                        <b>{x.name}</b>
                        <div className="bar">
                          <span>
                            {x.amount} {d.asset}
                          </span>
                          <small className={"st" + x.stage}>
                            {stages[x.stage]}
                          </small>
                        </div>
                      </button>
                    ))}
                  </div>
                ))}
              </aside>
              {m && (
                <article key={sel.join("-")}>
                  <div className="bar">
                    <small>
                      {roles[deal.role]} · Milestone {sel[1] + 1}
                    </small>
                    <small className={"st" + m.stage}>{stages[m.stage]}</small>
                  </div>
                  <h2>{m.name}</h2>
                  <b>
                    {m.amount} {deal.asset}
                  </b>
                  {m.stage !== 4 && (
                    <p>
                      {["", "Delivery", "Review", "Arbitration"][m.stage]} ends{" "}
                      {new Date(m.deadline * 1000).toLocaleString()}
                    </p>
                  )}
                  <h4>Acceptance criteria</h4>
                  <p className="multi">
                    {m.requirements || "No off-chain metadata on this server."}
                  </p>
                  {warning && <p>{warning}</p>}
                  {[review?.submission, review?.reason].map(
                    (x, i) =>
                      x && (
                        <div key={i}>
                          <h4>{i ? "Dispute reason" : "Submission"}</h4>
                          <p className="multi">{x.note}</p>
                          <details>
                            <summary>Verified digest · encrypted IPFS</summary>
                            <code>{x.cid}</code>
                          </details>
                          {x.file && (
                            <a
                              download={x.name || "evidence.bin"}
                              href={
                                "data:application/octet-stream;base64," + x.file
                              }
                            >
                              Download {x.name}
                            </a>
                          )}
                        </div>
                      ),
                  )}
                  {review?.review.length > 0 && (
                    <section className="ai">
                      <h3>MiniLM evidence review</h3>
                      <p>
                        Text similarity only. Check the files yourself before
                        deciding.
                      </p>
                      {review.review.map((x, i) => (
                        <div key={i}>
                          <b>{x.requirement}</b>
                          <p>“{x.excerpt}”</p>
                          <small>
                            {x.label} · cosine {x.similarity}
                          </small>
                        </div>
                      ))}
                    </section>
                  )}
                  {m.stage !== 4 && (
                    <>
                      <hr />
                      {late ? (
                        <button disabled={busy} onClick={() => act("expire")}>
                          Apply timeout rule
                        </button>
                      ) : (
                        <>
                          {m.stage === 2 && deal.role === 0 && (
                            <button
                              disabled={busy}
                              onClick={() => act("approve")}
                            >
                              Approve full payment
                            </button>
                          )}
                          {((m.stage === 1 && deal.role === 1) ||
                            (m.stage === 2 && deal.role !== 2)) && (
                            <>
                              <label>
                                {m.stage === 1
                                  ? "Delivery note"
                                  : "Reason for dispute"}
                                <textarea
                                  value={note}
                                  onChange={(e) => M(e.target.value)}
                                />
                              </label>
                              <input
                                aria-label="Attachment"
                                type="file"
                                onChange={(e) => U(e.target.files[0])}
                              />
                              <button
                                disabled={busy || !note.trim()}
                                onClick={() =>
                                  submit(m.stage === 1 ? "submit" : "dispute")
                                }
                              >
                                {actionText}
                              </button>
                            </>
                          )}
                          {deal.role === 1 && m.stage < 3 && (
                            <button
                              className="pale"
                              disabled={busy}
                              onClick={() =>
                                confirm(
                                  "Return the entire milestone to the client?",
                                ) && act("refund")
                              }
                            >
                              Refund client
                            </button>
                          )}
                          {deal.role === 2 && m.stage === 3 && (
                            <>
                              <label>
                                Freelancer award in {deal.asset} (0 to{" "}
                                {m.amount})
                                <input
                                  value={award}
                                  onChange={(e) => A(e.target.value)}
                                />
                              </label>
                              <p>
                                The client receives the remainder. Settlement is
                                final.
                              </p>
                              <button
                                disabled={busy || !award}
                                onClick={() => act("resolve", { award })}
                              >
                                Resolve dispute
                              </button>
                            </>
                          )}
                        </>
                      )}
                    </>
                  )}
                </article>
              )}
            </div>
          </>
        )}
        <footer>
          Test assets only ·{" "}
          {h?.remote
            ? "Sepolia · use fictional evidence"
            : "Local chain resets when the web service restarts"}{" "}
          · v2.0
        </footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
