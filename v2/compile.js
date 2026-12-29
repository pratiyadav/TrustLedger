import fs from "node:fs";
import solc from "solc";
const name = "TrustLedgerV2.sol";
const input = {
  language: "Solidity",
  sources: {
    [name]: { content: fs.readFileSync("contracts/" + name, "utf8") },
  },
  settings: {
    optimizer: { enabled: true, runs: 200 },
    viaIR: true,
    evmVersion: "paris",
    outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } },
  },
};
const result = JSON.parse(
  solc.compile(JSON.stringify(input), {
    import: (path) => ({
      contents: fs.readFileSync("node_modules/" + path, "utf8"),
    }),
  }),
);
for (const e of result.errors ?? []) console.error(e.formattedMessage);
if (result.errors?.some((e) => e.severity === "error"))
  throw Error("Compilation failed");
export const artifacts = Object.fromEntries(
  Object.entries(result.contracts[name]).map(([k, v]) => [
    k,
    { abi: v.abi, bytecode: "0x" + v.evm.bytecode.object },
  ]),
);
fs.mkdirSync("generated", { recursive: true });
fs.writeFileSync("generated/v2.json", JSON.stringify(artifacts));
console.log("Built V2 and DemoUSD with", solc.version());
