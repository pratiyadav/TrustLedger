// Optional local wallet exercise. No keys or recovery phrases required.
import { JsonRpcProvider, getAddress, parseEther, ZeroAddress } from "ethers";
const provider = new JsonRpcProvider("http://127.0.0.1:8545");
try {
  if ((await provider.getNetwork()).chainId !== 31337n)
    throw Error("Wrong network");
  const to = getAddress(process.argv[2]);
  if (to === ZeroAddress) throw Error("Invalid address");
  const sender = await provider.getSigner(0);
  await (await sender.sendTransaction({ to, value: parseEther("2") })).wait();
  console.log("Sent 2 local test ETH to", to);
} finally {
  provider.destroy();
}
