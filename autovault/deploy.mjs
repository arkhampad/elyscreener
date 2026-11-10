// Deploys ElyAutoVault on Elysium mainnet from the Ops wallet (secret OPS_KEY), then checks it end to end with a
// tiny deposit and withdraw (0.001 HYPE) from the same wallet. Prints the vault address and block.
import fs from "node:fs";
import { createPublicClient, createWalletClient, defineChain, encodeDeployData, fallback, getAddress, http, parseEther } from "viem";
import { privateKeyToAccount } from "viem/accounts";

// several RPCs: one of them answering 429/502 must not stop the deploy
const RPCS = process.env.TEST_ROUTER ? [process.env.ELY_RPC] : [...new Set([...(process.env.ELY_RPC ? [process.env.ELY_RPC] : []), "https://rpc-live.elysp.com", "https://rpc-live.boxa.club", "https://arkhampad.com/api/ely-rpc"])];
const RPC = RPCS[0];
const transport = () => fallback(RPCS.map((u) => http(u, { timeout: 20000, retryCount: 4, retryDelay: 1500 })), { retryCount: 3 });
const ROUTER = getAddress(process.env.TEST_ROUTER || "0xB1EEcB952D4853EAFCD219c0060218EAc6F2150a"); // ArkhamRouter (the shared router and its 0.5% fee)
const POOL_MANAGER = getAddress(process.env.TEST_PM || "0xe2e105d3f7209a9da11f83ccf3e7398a753823f1"); // Ascend's v4 pool manager
const V3_FACTORY = getAddress(process.env.TEST_F3 || "0x75656d8d2A59293DBdA4178F11Af6EE506ef60dD"); // our own v3 factory
const raw = (process.env.OPS_KEY || "").trim();
if (!raw) throw new Error("OPS_KEY is not set");
const account = privateKeyToAccount(raw.startsWith("0x") ? raw : `0x${raw}`);
const chain = defineChain({ id: 99901, name: "Elysium", nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 }, rpcUrls: { default: { http: RPCS } } });
const pub = createPublicClient({ chain, transport: transport() });
const wallet = createWalletClient({ chain, account, transport: transport() });
const art = JSON.parse(fs.readFileSync(new URL("./ElyAutoVault.json", import.meta.url), "utf8"));

if ((await pub.getChainId()) !== 99901) throw new Error("wrong chain");
const bal = await pub.getBalance({ address: account.address });
console.log("deployer", account.address, "balance", Number(bal) / 1e18, "HYPE");
if (bal < parseEther("0.05")) throw new Error("the Ops wallet needs at least 0.05 HYPE for gas");
for (const [n, a] of [["router", ROUTER], ["pool manager", POOL_MANAGER], ["v3 factory", V3_FACTORY]]) {
  const code = await pub.getCode({ address: a });
  if (!code || code === "0x") throw new Error(`${n} ${a} has no code on this chain`);
}

const args = [account.address, ROUTER, POOL_MANAGER, V3_FACTORY];
const gas = await pub.estimateGas({ account, data: encodeDeployData({ abi: art.abi, bytecode: art.bytecode, args }) }).catch(() => null);
const hash = await wallet.deployContract({ abi: art.abi, bytecode: art.bytecode, args, gas: gas ? (gas * 15n) / 10n : 6_000_000n });
const rc = await pub.waitForTransactionReceipt({ hash, timeout: 180000, pollingInterval: 1500 });
if (rc.status !== "success" || !rc.contractAddress) throw new Error("deploy failed " + hash);
const vault = getAddress(rc.contractAddress);
console.log("VAULT", vault, "block", rc.blockNumber.toString(), "tx", hash);

const read = (functionName, a = []) => pub.readContract({ address: vault, abi: art.abi, functionName, args: a });
const write = async (functionName, a = [], value) => {
  const h = await wallet.writeContract({ address: vault, abi: art.abi, functionName, args: a, value, gas: 500000n });
  const r = await pub.waitForTransactionReceipt({ hash: h, timeout: 120000, pollingInterval: 1500 });
  if (r.status !== "success") throw new Error(functionName + " failed");
};
if ((await read("router")).toLowerCase() !== ROUTER.toLowerCase()) throw new Error("router mismatch");
if ((await read("owner")).toLowerCase() !== account.address.toLowerCase()) throw new Error("owner mismatch");
await write("setKeeper", [account.address, true]);
if (!(await read("keepers", [account.address]))) throw new Error("keeper not set");

// custody check: deposit 0.001 HYPE, see it credited, take it back out
const amt = parseEther("0.001");
await write("deposit", [], amt);
if ((await read("hypeOf", [account.address])) !== amt) throw new Error("deposit not credited");
await write("withdraw", [amt]);
if ((await read("hypeOf", [account.address])) !== 0n) throw new Error("withdraw failed");
console.log("custody check passed: deposit and withdraw work");
console.log(JSON.stringify({ vault, block: rc.blockNumber.toString(), keeper: account.address }));
