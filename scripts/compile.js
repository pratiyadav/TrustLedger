import solc from "solc";
import fs from "node:fs";
const file = "TrustLedger.sol";
const result = JSON.parse(
  solc.compile(
    JSON.stringify({
      language: "Solidity",
      sources: {
        [file]: { content: fs.readFileSync("contracts/" + file, "utf8") },
      },
      settings: {
        evmVersion: "paris",
        optimizer: { enabled: true, runs: 200 },
        outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } },
      },
    }),
  ),
);
for (const e of result.errors || []) console.error(e.formattedMessage);
if (result.errors?.some((e) => e.severity === "error")) process.exit(1);
const { abi, evm } = result.contracts[file].TrustLedger;
fs.mkdirSync("generated", { recursive: true });
fs.writeFileSync(
  "generated/contract.json",
  JSON.stringify({ abi, bytecode: "0x" + evm.bytecode.object }),
);
fs.writeFileSync("generated/abi.json", JSON.stringify(abi));
console.log("Compiled TrustLedger with", solc.version());
