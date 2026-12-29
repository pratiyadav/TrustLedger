# Two-minute technical presentation

## 1 · Why escrow?
Open the Agreements dashboard. A client can approve one piece of a project while another remains disputed. The smart contract keeps those balances separate.

## 2 · Why review evidence?
Select Studio website → Design handoff. Read the requirement for the icon library and the sentence saying it is missing. A sentence can score highly for similarity while contradicting a requirement. The wording flag draws attention to the contradiction.

## 3 · Who controls the money?
Choose Arbiter. Enter 210 and resolve the dispute. The original 200 and new 210 are credited to the freelancer. Switch to Freelancer to withdraw 410 tUSD. Switch to Client and show the 90 tUSD refund.

## 4 · How can we trace it?
Open Activity. Point to the settlement and withdrawal. Rust decodes the event payloads and PostgreSQL stores them. The contract decides balances.

## 5 · What did we test?
Show the contract test report and explain one boundary case, such as an odd amount after an arbitration timeout. State which chain you demonstrated. Close by explaining why arbiter consent and chain reorganization handling are next steps.
