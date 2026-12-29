# TrustLedger V2 | Technical report

## Question

How can a client pay for accepted work while keeping the disputed portion available for independent review? The demonstration uses a two-part website project worth 500 tUSD. Its 200 tUSD landing page is approved. Its 300 tUSD handoff lacks a promised icon library. A 210 tUSD award on that second item gives the freelancer 410 in total and the client a refund of 90.

## Design and boundaries

1. React presents role-specific actions and polls for activity. Express validates inputs. Local demo signers are unlocked and the role selector is intentionally available to anyone on this computer. In Sepolia mode, MetaMask signs a time-limited challenge and each transaction. Bearer sessions last one hour in memory.
2. Solidity holds the full deposit and tracks each item independently. Only test ETH or the contract's own unrestricted faucet token are accepted. An award creates withdrawal credits. OpenZeppelin SafeERC20 and ReentrancyGuard protect token transfer and withdrawal paths. Terms and evidence digests are Keccak-256 values over JSON envelopes with random nonces. The terms envelope covers title and plan. Addresses, asset and actual deadlines live on chain.
3. The Node gateway encrypts notes and optional files with AES-256-GCM before sending them to offline Kubo. PostgreSQL stores CIDs and unencrypted project metadata. The server checks the authentication tag and digest on retrieval. This is server-managed encryption. A server operator can decrypt submissions. Losing the key or storage breaks retrieval. Never upload client secrets.
4. The gateway fetches contract logs on refresh in batches of 500 blocks and passes them to the Rust decoder. Rust checks the address and topics and decodes 256-bit amounts without rounding. PostgreSQL deduplicates by run, transaction and log index. Activity shows up to 100 events. Polling notifications are in-page. There is no reorg rollback, background alert delivery or finality guarantee.
5. FastAPI uses sentence-transformers/all-MiniLM-L6-v2 through ONNX Runtime. It mean-pools masked token vectors, normalizes the result and ranks sentence excerpts by cosine similarity. The first 12 criteria and 30 delivery sentences are considered, with 256 tokens per input. A 0.55 heuristic threshold and a short English negation list flag excerpts for review. Neither payment nor dispute rulings are automated by this model.

## Results and limits

Local tests passed for 61 contract cases, one Rust decoder test and 28 integration checks. A Chromium walkthrough exercised a split award, withdrawal, file submission, approval, creation and event history, including a mobile-width overflow check. The AI smoke set scored 1.0 precision, recall and F1 on eight hand-written examples. These are synthetic checks with an intentionally small vocabulary. No general accuracy claim is justified. There was no model training. The UI compares delivery notes only. It does not read binary attachments or verify whether software works.

The full service test used Node 24, PostgreSQL 19 beta, Kubo 0.43.2, a Python 3.12 environment, a compiled Rust binary and a local Hardhat chain. Docker Compose configuration passed validation. The Docker configuration targets PostgreSQL 16 and Kubo 0.36.0. Windows Docker deployment, Ethereum Sepolia contract deployment and MetaMask wallet authentication were successfully completed. Hosted CI and live escrow workflows require separate verification.

## Risks to discuss in an interview

The client chooses the arbiter without counter-signature. The seven-day fallback can encourage tactical delays. Deposits are limited to twenty milestones with a maximum horizon of one year. Only submitted work is disputable. A late claim needs an explicit transaction. An unpaid worker can voluntarily refund before settlement. Failed wallet actions can leave unused encrypted objects in Kubo. The app reads agreements sequentially and is designed for small demos. Review the current npm audit, including the previously flagged Hardhat/Zod dependency. No formal security audit has been performed.
