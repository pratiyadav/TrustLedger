# TrustLedger | Local Hardhat demo on Windows 11 and VS Code
## 1 • Prepare your workspace
Use this guide one step at a time. The example uses Node 24, VS Code and two PowerShell terminals. Your previously reported Node 24.21.0 is suitable. No Docker, Python, cloud subscription, payment method, real cryptocurrency, wallet or public faucet is needed. Internet access is required for the initial npm downloads.

1. In File Explorer, right-click TrustLedger.zip → Extract All. Choose C:\Projects as the destination. Avoid replacing an existing project folder.
2. In VS Code choose File → Open Folder and select C:\Projects\TrustLedger. Confirm package.json is directly inside. If Windows created an extra folder, open the inner folder containing package.json.
3. Choose Terminal → New Terminal. Run these commands individually in PowerShell.

```powershell
Get-Location
Test-Path .\package.json
node --version
npm.cmd --version
```

Look for the project folder, True, a v24 version and an npm version. If Node is missing, install Node.js 24 x64 with npm from https://nodejs.org/ and restart VS Code. npm.cmd runs the Windows command wrapper so you do not have to change PowerShell execution policy.

## 2 • Install and test
Run in terminal 1.

```powershell
npm.cmd ci
```

This reads package-lock.json and installs the pinned packages into node_modules. It replaces that generated folder if it already exists. Allow the command to finish.

```powershell
npm.cmd test
```

This compiles Solidity and runs six automated tests on a temporary chain. Expect six passes and zero failures. Tests cover locked funds, invalid inputs, approval, withdrawal, refunds, role restrictions and both dispute outcomes. The temporary test data disappears when the tests finish.

## 3 • Start your own blockchain
In the same terminal run the following command.

```powershell
npm.cmd run chain
```

Hardhat creates an in-memory Ethereum network at http://127.0.0.1:8545 with chain ID 31337. Leave this terminal open. The scrolling calls are normal. Hardhat prints publicly known development keys. Never copy these into a real wallet or post the terminal output. Use the dashboard account menu.

## 4 • Deploy your contract
Use the plus button in the VS Code terminal panel to open terminal 2. Check that you are still in the folder containing package.json.

```powershell
npm.cmd run deploy
```

The compiler creates an ABI (the list of callable functions and events) and bytecode (the instructions that run on the chain). Ethers sends a deployment transaction from the first local account. Expect “TrustLedger deployed locally at” followed by an address. The script saves it in public/local.json. Deploy only once per session unless you deliberately want a new empty contract.

## 5 • Open the dashboard
In terminal 2 run the following command and leave it running.

```powershell
npm.cmd run dev
```

Open http://127.0.0.1:5173 in your browser. Vite serves the React frontend. Ethers connects it to Hardhat. The top right account menu switches between three independent local addresses. The menu makes testing easy because Hardhat already has permission to sign for its demo accounts.

## 6 • Complete a payment
Wait for “Confirmed” after each transaction. Use Refresh if another tab changed the chain.

1. As Client, leave the default title, 0.1 test ETH and the two addresses unchanged. Click Fund milestone. The locked amount should become 0.1 ETH.
2. Select Freelancer. Enter “Landing page ready for review” in the note field. Click Submit work. The state becomes Submitted.
3. Select Client. Click Approve release. The state becomes Released and the locked amount drops to zero.
4. Select Freelancer. Check that 0.1 ETH is available. Click Withdraw. The available amount should return to zero.
5. Open History. Expect four events in reverse order, each with a block number and transaction hash.

The contract holds the deposit until settlement. Approval creates a credit, and withdrawal moves it into the recipient’s local account. Gas also uses simulated ETH.

## 7 • Test exceptions
1. As Client, fund a second milestone called “Atlas / Mobile layout”. Enter “Delivery missed” and choose Open dispute. Approval is now blocked.
2. Select Arbiter. Review the reason and click Return to client. Select Client, check the credit and withdraw. You can repeat the exercise with Pay freelancer to test the opposite decision.
3. For a voluntary refund, create another milestone as Client. Switch to Freelancer and click Refund client. Return to Client and withdraw. No decision from the arbiter is required.
4. If you did the four payment events, four dispute events and three voluntary refund events once each, History contains 11 entries.

Only use fictional notes. Titles are limited to 100 UTF-8 bytes and notes to 240. All data is visible on this local network.

## 8 • Learn by rebuilding
Read contracts/TrustLedger.sol first. Find the Stage enum, Milestone struct and records mapping. Trace fund → submit → approve → withdraw. Compare the require checks with the buttons in src/main.jsx. Find readChain for queries and send for signed writes. See how test/escrow.js checks each role.

For a first change, edit the default milestone title in src/main.jsx, save and refresh. For a contract exercise, add a test that rejects a title longer than 100 bytes. Rerun npm.cmd test. If you change Solidity, deploy again and restart the frontend to load the new ABI and address. Old milestones stay with the previous contract while that chain is running.

## 9 • Optional MetaMask exercise
Skip this entire section for the simplest demo. Use only a separate, empty development wallet in a dedicated browser profile. Never enter a secret recovery phrase or private key into this app. Do not buy tokens.

1. With the local node running, configure a custom wallet network named TrustLedger Local, RPC URL http://127.0.0.1:8545, chain ID 31337, currency ETH. Leave the explorer blank. Select that network.
2. Copy your demo wallet's public account address. In terminal 3 in the project folder, replace YOUR_PUBLIC_ADDRESS with the address starting with 0x.

```powershell
npm.cmd run faucet -- YOUR_PUBLIC_ADDRESS
```

3. The script sends 2 simulated ETH from the first unlocked local account. Use the MetaMask button on the dashboard to connect. Use the wallet as client, leave the other two roles at their defaults and fund a milestone. Confirm only if the wallet is on the local network. Use the account menu for the freelancer, then reconnect MetaMask to approve.
4. If your extension blocks localhost or network switching, return to the built-in accounts. The extension is optional. This walkthrough uses only the local chain. For the existing Sepolia deployment, see [Run the Sepolia dashboard](README.md#run-the-sepolia-dashboard).

## 10 • Finish and restart
Use Ctrl+C in terminal 2 to stop Vite. Stopping terminal 1 also erases the in-memory blockchain, including all previous transactions. Save any dashboard screenshots you want before stopping. To resume later repeat steps 3–5. You do not need to reinstall packages.

## Troubleshooting
- Missing package.json → open the correct folder and run Test-Path again.
- npm download failed → check the internet connection and retry npm.cmd ci. Avoid changing dependency versions while troubleshooting.
- Port 8545 already in use → check for an existing Hardhat terminal. Use only your own local Hardhat process.
- Port 5173 already in use → run npm.cmd run dev -- --port 5174 and use the URL Vite prints.
- Connection refused or missing local.json → start the chain first, run deploy in another terminal and reload the browser.
- Disabled Submit work or Open dispute → enter a short note. For approval, submit work as Freelancer first.
- Empty list → select the right participant. A redeployment creates a new contract and a chain restart clears the old data.

## Optional local build
Run npm.cmd run build to check that the frontend compiles. It produces dist. You can run tests and build locally without enabling GitHub Actions. The included workflow is manual only. Leave it disabled or unused for a local-only project. Never publish an unlocked local node or commit keys.
