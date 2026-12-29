# TrustLedger V2 | Ethereum Sepolia

[Open the V2 project](v2/README.md) | [Technical report](v2/docs/TECHNICAL-REPORT.md) | [V1 release](https://github.com/pratiyadav/TrustLedger/releases/tag/v1.0.0)

Multi-milestone ETH and demo token escrow with independent arbitration, encrypted IPFS evidence, a Rust event decoder and MiniLM text review. The arbiter decides the payout. The frontend and backend run locally.

- [V2 escrow on Sepolia](https://sepolia.etherscan.io/address/0xba1767010bf2935ef36bdfec026bfc826fec2927)
- [Deployment transaction](https://sepolia.etherscan.io/tx/0x274ebbb0294ddc399ee0200b3d8db303962deb2d57a80ee761541b98f780a080)
- Deployment block 12436324 on chain 11155111
- [Demo token](https://sepolia.etherscan.io/address/0xB2C63f2E96e01Ac3d89535c1a01AC3d55788f41c)

The creation input matched the V2 build. This is an unaudited testnet prototype. The screenshot below shows the seeded local demo.

![TrustLedger V2 demo](v2/docs/dashboard.png)

---

## Ethereum Sepolia workflow

- [Sepolia dashboard](v2/docs/screenshots/01.png)
- [Agreement creation](v2/docs/screenshots/02.png)
- [Funded milestones](v2/docs/screenshots/03.png)
- [Evidence submission](v2/docs/screenshots/04.png)
- [MiniLM evidence review](v2/docs/screenshots/05.png)
- [Mismatched evidence](v2/docs/screenshots/06.png)
- [Dispute](v2/docs/screenshots/07.png)
- [Payment settlement](v2/docs/screenshots/09.png)

## Version 1 documentation

# TrustLedger | Freelance milestone escrow

A client deposits test ETH before a freelancer begins work. The freelancer submits a delivery note, and the client can release payment. If they disagree, either party can open a dispute and an independent arbiter chooses the recipient. The recipient withdraws the credit in a separate transaction.

**Solidity 0.8.30 · React · Ethers.js · Hardhat · MetaMask · Vite**

[Sepolia contract](https://sepolia.etherscan.io/address/0x534e4b8921664260c02dfd5fbc69d9b63561158a) · [Deployment transaction](https://sepolia.etherscan.io/tx/0xe92fdd04836d360b01aeb3c46147bfbf39e867a849d1335818b884b8207a9b5d) · [Solidity source](contracts/TrustLedger.sol) · [Tests](test/escrow.js)

![TrustLedger connected to Ethereum Sepolia with a MetaMask account and a new milestone form](docs/sepolia-dashboard.webp)

## Ethereum Sepolia deployment

| Detail | Value |
|---|---|
| Network | Ethereum Sepolia, chain ID 11155111 |
| Contract | `0x534e4b8921664260c02dfd5fbc69d9b63561158a` |
| Creation block | [12,383,983](https://sepolia.etherscan.io/block/12383983) |
| Deployment receipt | Successful, 487,280 gas used |
| Solidity build | 0.8.30+commit.73712a01, Paris EVM, optimizer enabled with 200 runs |
| Runtime comparison | All 4,907 bytes of compiled runtime code matched the result of `eth_getCode` at deployment review. |

The runtime comparison was performed locally. It does not establish an Etherscan source verification badge or a security audit.

### Workflows tested on Sepolia

Three MetaMask accounts acted as client, freelancer and arbiter. Each milestone used 0.0001 Sepolia ETH.

| Scenario | Actions | Outcome |
|---|---|---|
| Accepted work | Fund → Submit → Approve → Withdraw | Freelancer collected the payment |
| Disputed work | Fund → Submit → Dispute → Return to client → Withdraw | Client collected the refund |

## Run the Sepolia dashboard

The contract is deployed on Sepolia. The React interface runs locally. Use Node.js 24, npm and a browser with MetaMask. From the repository root, run these commands in PowerShell.

```powershell
npm.cmd ci
npm.cmd run compile
npm.cmd run dev
```

Open [the Sepolia dashboard](http://127.0.0.1:5173/sepolia.html) and click **Connect MetaMask**. Check the network and active address. The dashboard shows records involving that address among the latest 12 milestones. The locked amount and dispute count cover this window. Withdrawal credit is read directly from the contract.

Reading the dashboard requires no test ETH. To try a full workflow, use three distinct test accounts and give each signing account enough test ETH for network fees. Enter fictional details only. All notes and addresses are public. Switch accounts in MetaMask and reconnect to change roles. The Sepolia page uses the existing contract and requires no new deployment.

## Local Hardhat demo

For a wallet-free demo, follow the [Windows walkthrough](TrustLedger-Windows.md). The local dashboard uses three test signers and a separate contract on chain 31337.

![Arbiter reviewing a dispute in the local Hardhat demo](docs/arbiter.png)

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

## How local history works

React reads milestone data from the contract through Ethers.js. The selected local account signs each write. Solidity checks the caller and milestone state before updating the record. The dashboard reads the contract's Updated and Withdrawn events to build the history.

## Run the local demo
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
| sepolia.html and src/sepolia.jsx | Sepolia dashboard, role checks and MetaMask requests |
| vite.config.js | Builds the local and Sepolia pages together |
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

## Limits and safeguards

This unaudited prototype is for test ETH only. The constructor permits local Hardhat and Ethereum Sepolia. Keep the local RPC server on loopback because its demo accounts are unlocked. Never send real assets to demo accounts. There are no automatic timeouts or appeals. A dispute can remain unresolved if the arbiter becomes unavailable.

## Developer checks

Run `npm.cmd test` for the isolated contract suite and `npm.cmd run build` for a production frontend build. The GitHub Actions workflow runs only when started manually. No cloud account or paid service is needed for the local walkthrough.

Stopping Hardhat erases local state. Restart the chain, deploy again and restart Vite to begin a new session.
