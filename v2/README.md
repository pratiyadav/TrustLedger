# TrustLedger V2
A role-based milestone escrow demo with a React dashboard, Solidity settlement and a local MiniLM evidence assistant.

![Local dashboard](docs/dashboard.png)

## Windows quick start

Start Docker Desktop with Linux containers. Docker Compose v2 with support for --wait is required. Have internet access for the first build and several GB of free disk space. No local Python, Rust, PostgreSQL, MetaMask or Node installation is required for demo mode.

Save the archive in Downloads. Run once in PowerShell. A separate project folder protects the original V1 release and previous V2 files.

```powershell
$zip = "$HOME\Downloads\TrustLedger-V2-Full.zip"
$dest = "C:\Projects\TrustLedger-V2-Full"
if (Test-Path $dest) { throw "Folder already exists. Use the restart instructions instead." }
Expand-Archive -LiteralPath $zip -DestinationPath $dest
Set-Location "$dest\v2"
.\RUN-V2.cmd
```

The launcher creates local secrets, builds the services, waits for health checks and opens http://127.0.0.1:8042. Never share .env. The initial screen is a simulated local environment with unlocked demo accounts. Use fictional data. Do not expose the web service outside loopback.

## Demo

See [two-minute walkthrough](docs/DEMO.md). Approve Export reports as Client, submit Mobile layout as Freelancer, or resolve Design handoff as Arbiter. Enter 210 on the disputed 300 tUSD milestone. Check the resulting withdrawal credits and Activity. Create a new agreement with 1–20 items. For tUSD first mint the demo tokens, then approve the exact total, then fund. Demo ETH and tUSD have no monetary value. Files are limited to 2,000,000 bytes. AI analyzes delivery notes only.

## Start, stop and verify

Run from the extracted v2 directory.

```powershell
Set-Location C:\Projects\TrustLedger-V2-Full\v2
docker compose ps
Invoke-RestMethod http://127.0.0.1:8042/api/health
docker compose exec -T web npm test
docker compose exec -T ai python evaluate.py
```

Stop with `docker compose down`. Start again with `.\RUN-V2.cmd`. Each web process restart creates a fresh local chain and demo namespace. PostgreSQL and IPFS volumes persist, including earlier encrypted files. They do not restore an in-memory chain. Keep .env alongside the volumes. Do not delete it to fix a port issue.

For a disposable fresh demo only, run `docker compose exec -T web node tests/integration.js`. This exercises real local actions, including resolving the initial dispute. Restart the web service to restore fresh examples. The optional browser test in tests/browser.py requires Python Playwright with Chromium on the host and a separate fresh demo at port 8042.

If startup fails, inspect `docker compose logs --tail 60 web ai ipfs db`. Avoid pasting secrets. If port 8042 is busy, edit WEB_PORT in .env to 8043 and rerun the launcher. The browser test assumes 8042. If Docker cannot reach the registry or Hugging Face, retry with working internet. The model fetch checks SHA-256 and will stop on changed content. Do not disable these checks.

## Sepolia deployment — optional

1. Use only test accounts and Sepolia test ETH. The V1 address is incompatible with V2. Start the local app, open the Sepolia tab and switch MetaMask to Ethereum Sepolia (11155111). Select Deploy V2 with MetaMask. Inspect the request before confirming. It deploys the escrow and a test token. Copy the new contract address and deployment block. Do not publish wallet keys.
2. In PowerShell run `notepad .env`. Preserve the two secrets and WEB_PORT. Set SEPOLIA_ADDRESS to the V2 address, FROM_BLOCK to the decimal deployment block and RPC_URL to your own HTTPS Sepolia JSON-RPC endpoint supporting eth_getLogs over 500 blocks. Save. Run `.\RUN-V2.cmd`. This is optional and requires a working endpoint. Keep the URL secret when it contains an API key.
3. Sign in using MetaMask. The one-time challenge is valid for two minutes. Create a test agreement with two other distinct wallet addresses. The wallet signs each action. Use separate browser profiles or switch accounts and sign in again for the other roles. All three accounts need gas. Keep using the same local backend and volumes to retrieve off-chain metadata.
4. Verify the network and destination in each wallet prompt. A V2 contract address alone does not prove its source. Check the deployment transaction and the event receipts in Etherscan. TrustLedger V2 is deployed on Ethereum Sepolia at [0xba1767010Bf2935Ef36bDFeC026Bfc826FeC2927](https://sepolia.etherscan.io/address/0xba1767010Bf2935Ef36bDFeC026Bfc826FeC2927), block 12436324. Clear SEPOLIA_ADDRESS, FROM_BLOCK and RPC_URL and rerun the launcher to return to the local demo.

## Add to your existing repository

The archive has a v2 directory and a separate .github workflow. Run the following only from the clean feature branch used for your V2 work. This copies the package source and leaves your root V1 files unchanged. If you edited v2 yourself, review differences first. The backup is stored outside the repository. Do not commit local .env files.

```powershell
Set-Location C:\Projects\TrustLedger
git status
git branch --show-current
```

After checking the branch and preserving any uncommitted edits, run:

```powershell
$src = 'C:\Projects\TrustLedger-V2-Full'
if ((git branch --show-current) -ne 'feature/trustledger-v2') { throw 'Switch to your V2 feature branch first.' }
if (!(Test-Path "$src\v2\server.js")) { throw 'Extract the full ZIP first.' }
if (Test-Path .\v2) { Move-Item .\v2 ("..\TrustLedger-backup-" + (Get-Date -Format yyyyMMdd-HHmmss)) }
New-Item -ItemType Directory -Force .\v2, .\.github\workflows | Out-Null
Get-ChildItem "$src\v2" -Force | Where-Object { $_.Name -notin '.env','node_modules','dist','generated' } | Copy-Item -Recurse -Destination .\v2
Copy-Item "$src\.github\workflows\trustledger-v2.yml" .\.github\workflows
git add -- v2 .github/workflows/trustledger-v2.yml
git diff --cached --stat
```

Review the staged files. Once satisfied, commit and push your feature branch and open a pull request. To keep using the same demo volumes continue starting from the extracted folder. The repository copy intentionally excludes your .env.

## Delivery and private cloud use

The GitHub Actions workflow runs the Compose build and checks for V2 pushes and pull requests. Optional manual delivery to GitHub Container Registry requires setting the repository variable PUBLISH_V2 to true and dispatching the workflow on main. Images are tagged with the commit SHA. The default launcher builds locally. No cloud resources or public releases are created by running it.

For an existing private Linux VM such as EC2 with Docker Compose and OpenSSL installed, copy the sources without secrets and run `bash docs/private-host.sh` from v2 on that machine. Use an SSH tunnel from your laptop, for example `ssh -N -L 8042:127.0.0.1:8042 user@your-host`, and open the same local URL. Keep all service ports private. Cloud usage may incur charges. The script runs on an existing host and does not provision infrastructure.

## Documentation

- [Technical report, tests, trust assumptions and limitations](docs/TECHNICAL-REPORT.md)
- [Contract test results](docs/results/contract-tests.txt)
- [Integration results](docs/results/integration.txt)
- [Demo walkthrough](docs/DEMO.md)

Model source: [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2), Apache-2.0. The Docker build downloads ONNX weights and tokenizer. Solidity uses OpenZeppelin Contracts 5.4.0 (MIT). Source and dependency versions are in package-lock.json, indexer/Cargo.lock and ai/requirements.txt. Keep upstream license notices when redistributing. Educational prototype only.
