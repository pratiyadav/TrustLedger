import fs from "node:fs";
const path = "README.md";
let text = fs.readFileSync(path, "utf8");
const anchor = "## Run the Sepolia dashboard";
if (!text.includes(anchor)) throw Error("Check the README version.");
const shots = [
  ["released.png","Sepolia milestone released after client approval"],
  ["disputed.png","Open dispute on Ethereum Sepolia"],
  ["refunded.png","Sepolia milestone refunded by the arbiter"],
  ["withdrawal.png","Successful withdrawal transaction on Ethereum Sepolia"]
];
for (const [name,caption] of shots) {
  const file = "docs/"+name;
  if (!fs.existsSync(file) || text.includes("("+file+")")) continue;
  if (fs.readFileSync(file).subarray(0,8).toString("hex") !== "89504e470d0a1a0a") throw Error("Save as a PNG: "+file);
  text = text.replace(anchor,"!["+caption+"]("+file+")\n\n"+anchor);
  console.log("Added",file);
}
fs.writeFileSync(path,text);
