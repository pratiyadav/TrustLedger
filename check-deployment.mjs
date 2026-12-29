import fs from "node:fs";
import solc from "solc";
import { JsonRpcProvider } from "ethers";

const provider = new JsonRpcProvider(
  "https://ethereum-sepolia-rpc.publicnode.com"
);

const address =
  "0x534e4b8921664260c02dfd5fbc69d9b63561158a";

try {
  const network = await provider.getNetwork();

  if (network.chainId !== 11155111n)
    throw Error("Incorrect network");

  const input = JSON.parse(
    fs.readFileSync("TrustLedger-verification.json", "utf8")
  );

  input.settings.outputSelection = {
    "*": {
      "*": ["evm.deployedBytecode.object"]
    }
  };

  const output = JSON.parse(
    solc.compile(JSON.stringify(input))
  );

  const localCode = "0x" +
    output.contracts["TrustLedger.sol"]
    .TrustLedger.evm.deployedBytecode.object;

  const deployedCode = await provider.getCode(address);

  console.log("Network: Ethereum Sepolia");
  console.log("Contract:", address);
  console.log("Local size:", (localCode.length-2)/2);
  console.log("On-chain size:", (deployedCode.length-2)/2);

  if (localCode.toLowerCase() === deployedCode.toLowerCase()) {
    console.log("SUCCESS: Exact runtime bytecode match!");
  } else {
    console.log("Bytecode mismatch. Investigate before proceeding.");
  }
} finally {
  provider.destroy();
}
