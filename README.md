# TrustLedger | Freelance escrow DApp

TrustLedger lets a client fund a milestone before work begins. A freelancer can submit a delivery note or refund the client. If either party disputes the terms, a third account decides who receives the deposit. The recipient withdraws the funds in a separate transaction.

**Solidity 0.8.30 · Hardhat · Ethers.js · React · JavaScript · Node.js · Vite**

[Windows walkthrough](TrustLedger-Windows.md) · [Smart contract](contracts/TrustLedger.sol) · [Automated tests](test/escrow.js)

![Arbiter reviewing a disputed milestone on the local Hardhat network](docs/arbiter.png)

## Local verification

Six automated contract tests passed, and the Vite build succeeded. A separate browser walkthrough exercised all three roles on a fresh Hardhat chain. Each row below includes a withdrawal.

| Workflow | Test ETH funded | Recipient | History events |
|---|---:|---|---:|
| Client approved submitted work | 0.1 | Freelancer | 4 |
| Freelancer voluntarily refunded | 0.2 | Client | 3 |
| Arbiter returned funds to client | 0.3 | Client | 4 |
| Arbiter awarded funds to freelancer | 0.4 | Freelancer | 4 |
| **Total** | **1.0** | **4 withdrawals** | **15** |

To reproduce the last row, fund a fourth milestone, open a dispute as the client, choose **Pay freelancer** as the arbiter and withdraw as the freelancer. Open **History** to inspect transaction hashes and block numbers.

## How it works

React reads milestone data from the contract through Ethers.js. The selected local account signs each write. Solidity checks the caller and milestone state before updating the record. The dashboard reads the contract's Updated and Withdrawn events to build the history.

## Quick start
Use Node.js 24 and npm. In terminal 1, from the folder containing package.json, run each command separately.

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run chain
```

Keep the chain running. Open terminal 2 in the same folder.

```powershell
npm.cmd run deploy
npm.cmd run dev
```

Open http://127.0.0.1:5173 and use the account menu. No wallet extension is required.

## Implementation map

| File | Responsibility |
|---|---|
| contracts/TrustLedger.sol | Role checks, milestone state, balances and events |
| scripts/compile.js | Uses the installed solc compiler to produce ABI and bytecode |
| hardhat.config.js | Hardhat project configuration |
| scripts/deploy.js | Deploys the compiled bytecode and writes public/local.json |
| scripts/faucet.js | Optional transfer of local test ETH to a demo address |
| src/main.jsx | React UI, ethers signers, form validation and event history |
| src/style.css | Responsive dashboard styling |
| test/escrow.js | Six tests on a separate in-memory Hardhat network |
| .github/workflows/ci.yml | Optional manually triggered test and build workflow |

## Contract rules
Each milestone has its own numeric ID. Use a shared project prefix in the titles to group related work visually. Funding two milestones creates two independent deposits.

| Current state | Caller and action | Result |
|---|---|---|
| New | Client funds | Funded |
| Funded | Freelancer submits a delivery note | Submitted |
| Submitted | Client approves | Released |
| Funded or Submitted | Freelancer refunds voluntarily | Refunded |
| Funded or Submitted | Client or freelancer disputes | Disputed |
| Disputed | Arbiter chooses a recipient | Released or Refunded |

Released and refunded are final. The recipient receives a credit. Withdraw collects all available credits for the calling account. The contract clears the credit before sending test ETH. A failed transfer reverts the transaction. The history shows the amount associated with each event, so adding every row would double-count funds.

## Scope
Educational prototype, unaudited. Deployment requires chain ID 31337. The demo account switcher uses unlocked local signers. Anyone with RPC access can control those accounts. Keep both servers bound to loopback. Never fund demo accounts with real assets. No database, hosted backend, paid API, public deployment, identity verification, encrypted storage, automatic timeouts or appeal process. An unavailable arbiter can leave a dispute unresolved. The app reads the entire local event history and is intended for small demos.

## Developer checks

Run `npm.cmd test` for the isolated contract suite and `npm.cmd run build` for a production frontend build. The GitHub Actions workflow runs only when started manually. No cloud account or paid service is needed for the local walkthrough.

Stopping Hardhat erases local state. Restart the chain, deploy again and restart Vite to begin a new session.
