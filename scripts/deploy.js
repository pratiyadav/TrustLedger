import { ContractFactory, JsonRpcProvider } from "ethers";
import fs from "node:fs";
const rpc = new JsonRpcProvider("http://127.0.0.1:8545");
try {
  if ((await rpc.getNetwork()).chainId !== 31337n)
    throw Error("Start the local Hardhat chain first");
  const { abi, bytecode } = JSON.parse(
    fs.readFileSync("generated/contract.json"),
  );
  const contract = await new ContractFactory(
    abi,
    bytecode,
    await rpc.getSigner(0),
  ).deploy();
  await contract.waitForDeployment();
  const address = await contract.getAddress();
  fs.mkdirSync("public", { recursive: true });
  fs.writeFileSync("public/local.json", JSON.stringify({ address }));
  console.log("TrustLedger deployed locally at", address);
} finally {
  rpc.destroy();
}
