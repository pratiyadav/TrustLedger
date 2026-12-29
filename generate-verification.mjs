import fs from "node:fs";
import solc from "solc";

const input = {
  language: "Solidity",
  sources: {
    "TrustLedger.sol": {
      content: fs.readFileSync(
        "contracts/TrustLedger.sol",
        "utf8"
      )
    }
  },
  settings: {
    evmVersion: "paris",
    optimizer: {
      enabled: true,
      runs: 200
    },
    outputSelection: {
      "*": {
        "*": ["abi", "evm.bytecode.object"]
      }
    }
  }
};

const result = JSON.parse(solc.compile(JSON.stringify(input)));
const compiled = result.contracts["TrustLedger.sol"].TrustLedger;
const original = JSON.parse(
  fs.readFileSync("generated/contract.json", "utf8")
);

if ("0x" + compiled.evm.bytecode.object !== original.bytecode) {
  throw new Error("Bytecode mismatch. Stop before verification.");
}

fs.writeFileSync(
  "TrustLedger-verification.json",
  JSON.stringify(input, null, 2)
);

console.log("Compiler:", solc.version());
console.log("Local bytecode match successful");
console.log("Verification file generated successfully");
