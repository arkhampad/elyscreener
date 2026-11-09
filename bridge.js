// Bridge: put HYPE on Elysium. HYPE from HyperEVM goes through Elysium's official bridge inbox; USDC from any
// big chain is converted to HYPE on HyperEVM by Relay and then bridged. Uses the visitor's own wallet.
import { createPublicClient, http, fallback, encodeFunctionData, parseAbi, formatUnits, parseUnits, getAddress } from "/viem.js";

const HYPEREVM = 999;
const HYPEREVM_RPC = "https://rpc.hyperliquid.xyz/evm";
const INBOX = "0xce59f8b65ad41c9dae4c07a0571a39824bd92cff"; // Elysium's official bridge inbox on HyperEVM
const RELAY = "https://api.relay.link";
const KEEP = 10n ** 16n; // 0.01 HYPE stays behind for the bridge transaction's gas
const ERC20 = parseAbi(["function balanceOf(address) view returns (uint256)"]);
const DEPOSIT = encodeFunctionData({ abi: parseAbi(["function depositEth() payable returns (uint256)"]), functionName: "depositEth" });
const ORIGINS = [
  { id: 8453, name: "Base", usdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", dec: 6, gas: "ETH", rpcs: ["https://mainnet.base.org", "https://base-rpc.publicnode.com"] },
  { id: 42161, name: "Arbitrum", usdc: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", dec: 6, gas: "ETH", rpcs: ["https://arb1.arbitrum.io/rpc", "https://arbitrum-one-rpc.publicnode.com"] },
  { id: 1, name: "Ethereum", usdc: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", dec: 6, gas: "ETH", rpcs: ["https://ethereum-rpc.publicnode.com", "https://cloudflare-eth.com"] },
  { id: 10, name: "Optimism", usdc: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", dec: 6, gas: "ETH", rpcs: ["https://mainnet.optimism.io", "https://optimism-rpc.publicnode.com"] },
  { id: 137, name: "Polygon", usdc: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", dec: 6, gas: "POL", rpcs: ["https://polygon-rpc.com", "https://polygon-bor-rpc.publicnode.com"] },
  { id: 56, name: "BNB Chain", usdc: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d", dec: 18, gas: "BNB", rpcs: ["https://bsc-dataseed.binance.org", "https://bsc-rpc.publicnode.com"] },
];
const mk = (id, name, sym, rpcs) => createPublicClient({ chain: { id, name, nativeCurrency: { name: sym, symbol: sym, decimals: 18 }, rpcUrls: { default: { http: rpcs } } }, transport: fallback(rpcs.map((u) => http(u, { timeout: 6000, retryCount: 1 }))) });
const clients = new Map(ORIGINS.map((o) => [o.id, mk(o.id, o.name, o.gas, o.rpcs)]));
const hyper = mk(HYPEREVM, "HyperEVM", "HYPE", [HYPEREVM_RPC]);

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fmt = (v, d = 18, p = 4) => (v == null ? "—" : Number(formatUnits(v, d)).toLocaleString("en-US", { maximumFractionDigits: p }));
const num = (s, d) => { try { const v = String(s || "").replace(",", ".").trim(); return v && Number(v) > 0 ? parseUnits(v, d) : 0n; } catch { return 0n; } };

let H = null; // hooks from the page: { eth, connect, account, toast, pub }
let tab = "usdc", origin = ORIGINS[0], bals = null, hbal = null, quote = null, busy = "", msg = null, qTimer = 0, amtUsdc = "", amtHype = "", poll = 0;

async function switchTo(id) {
  const hex = "0x" + id.toString(16);
  const cur = await H.eth().request({ method: "eth_chainId" });
  if (cur?.toLowerCase() === hex) return;
  try { await H.eth().request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex }] }); }
  catch (e) {
    if (id === HYPEREVM && (e?.code === 4902 || /unrecognized|not added|4902/i.test(String(e?.message)))) {
      await H.eth().request({ method: "wallet_addEthereumChain", params: [{ chainId: hex, chainName: "HyperEVM", nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 }, rpcUrls: [HYPEREVM_RPC], blockExplorerUrls: ["https://hyperevmscan.io"] }] });
    } else throw e;
  }
}
async function send(chainId, tx) {
  await switchTo(chainId);
  const client = chainId === HYPEREVM ? hyper : clients.get(chainId);
  const acct = H.account();
  const gas = client ? await client.estimateGas({ account: acct, to: tx.to, data: tx.data, value: tx.value }).then((g) => (g * 13n) / 10n).catch(() => null) : null;
  const p = { from: acct, to: tx.to, data: tx.data, value: tx.value ? "0x" + tx.value.toString(16) : undefined };
  if (gas) p.gas = "0x" + gas.toString(16);
  return H.eth().request({ method: "eth_sendTransaction", params: [p] });
}
async function receipt(chainId, hash) {
  const c = chainId === HYPEREVM ? hyper : clients.get(chainId);
  const r = await c.waitForTransactionReceipt({ hash, timeout: 120000 });
  if (r.status !== "success") throw new Error("failed");
}
async function sign(s) {
  const dom = s.domain || {};
  await switchTo(Number(dom.chainId));
  const types = { ...s.types }; delete types.EIP712Domain;
  const T = { name: "string", version: "string", chainId: "uint256", verifyingContract: "address", salt: "bytes32" };
  const EIP712Domain = Object.keys(T).filter((k) => dom[k] !== undefined).map((k) => ({ name: k, type: T[k] }));
  const data = JSON.stringify({ domain: dom, types: { EIP712Domain, ...types }, primaryType: s.primaryType, message: s.value });
  return H.eth().request({ method: "eth_signTypedData_v4", params: [H.account(), data] });
}

async function loadBalances() {
  const me = H.account(); if (!me) { bals = null; hbal = null; return; }
  const [per, h] = await Promise.all([
    Promise.all(ORIGINS.map(async (o) => {
      const c = clients.get(o.id);
      const [u, g] = await Promise.all([c.readContract({ address: o.usdc, abi: ERC20, functionName: "balanceOf", args: [me] }).catch(() => 0n), c.getBalance({ address: me }).catch(() => 0n)]);
      return { o, usdc: u, gas: g, usd: Number(formatUnits(u, o.dec)) };
    })),
    hyper.getBalance({ address: me }).catch(() => null),
  ]);
  const first = !bals; bals = per; hbal = h;
  if (first) { const best = per.slice().sort((a, b) => b.usd - a.usd)[0]; if (best && best.usd >= 1) origin = best.o; }
}

function draw() {
  const host = $("bridge"); if (!host || host.hidden) return;
  const me = H.account();
  const cur = bals?.find((x) => x.o.id === origin.id);
  const maxH = hbal != null && hbal > KEEP ? hbal - KEEP : 0n;
  const aU = num(amtUsdc, origin.dec), aH = num(amtHype, 18);
  let goLabel, goOff = false;
  if (busy) { goLabel = busy; goOff = true; }
  else if (!me) goLabel = "Connect wallet";
  else if (tab === "usdc") {
    if (aU <= 0n) { goLabel = "Enter an amount"; goOff = true; }
    else if (aU < 10n ** BigInt(origin.dec)) { goLabel = "Minimum 1 USDC"; goOff = true; }
    else if (cur && aU > cur.usdc) { goLabel = `Not enough USDC on ${origin.name}`; goOff = true; }
    else if (!quote) { goLabel = "Getting the best rate…"; goOff = true; }
    else goLabel = "Convert and bridge";
  } else {
    if (aH <= 0n) { goLabel = "Enter an amount"; goOff = true; }
    else if (aH > maxH) { goLabel = "Not enough HYPE on HyperEVM"; goOff = true; }
    else goLabel = `Bridge ${amtHype} HYPE`;
  }
  const chips = ORIGINS.map((o) => { const b = bals?.find((x) => x.o.id === o.id); return `<button data-o="${o.id}" class="${o.id === origin.id ? "on" : ""}">${o.name}${b && b.usd >= 0.01 ? ` · $${b.usd.toFixed(2)}` : ""}</button>`; }).join("");
  host.innerHTML = `<div class="brw">
    <div class="br-hero"><h1>Bridge to Elysium</h1><p>Move HYPE or USDC onto Elysium with your own wallet. HYPE uses Elysium's official bridge and arrives in about a minute.</p></div>
    <div class="br-card">
      <div class="br-tabs" id="br-tabs"><button data-t="usdc" class="${tab === "usdc" ? "on" : ""}">USDC</button><button data-t="hype" class="${tab === "hype" ? "on" : ""}">HYPE</button></div>
      ${tab === "usdc" ? `
        <div class="br-lab">From</div><div class="br-chips" id="br-chips">${chips}</div>
        <div class="br-in"><div class="br-top"><span>You pay</span><span class="dim">${me ? `${origin.name}: ${fmt(cur?.usdc, origin.dec, 2)} USDC` : ""}</span></div>
          <div class="br-row"><input id="br-amt" inputmode="decimal" placeholder="0" value="${amtUsdc}" autocomplete="off"><b>USDC</b></div></div>
        <div class="br-q" id="br-q">${["10", "50", "100"].map((v) => `<button data-v="${v}">${v}</button>`).join("")}<button data-v="max">Max</button></div>
        <div class="br-recv"><span>You get on Elysium</span><b class="m">${quote ? `≈ ${fmt(quote.out)} HYPE` : "—"}</b></div>` : `
        <div class="br-in"><div class="br-top"><span>Amount</span><span class="dim">${me ? `HyperEVM: ${fmt(hbal)} HYPE` : ""}</span></div>
          <div class="br-row"><input id="br-amt" inputmode="decimal" placeholder="0" value="${amtHype}" autocomplete="off"><b>HYPE</b></div></div>
        <div class="br-q" id="br-q"><button data-v="25">25%</button><button data-v="50">50%</button><button data-v="75">75%</button><button data-v="max">Max</button></div>
        <p class="br-note">This moves HYPE you already hold on HyperEVM. Withdraw from an exchange to the HYPE EVM (HyperEVM) network first if you need to.</p>`}
      <button class="gobtn" id="br-go" ${goOff ? "disabled" : ""}>${goLabel}</button>
      ${msg ? `<div class="br-msg ${msg.ok ? "ok" : "bad"}" role="status">${msg.text}</div>` : ""}
      <p class="br-note">${tab === "usdc" ? "Rate from Relay, then Elysium's official bridge. Usually under two minutes. About 0.01 HYPE stays on HyperEVM for the network fee." : "About 0.01 HYPE stays on HyperEVM for the network fee."} Your wallet will ask you to switch networks.</p>
    </div>
    <div class="br-help"><b>Coming back?</b> Withdrawals to HyperEVM use Elysium's official bridge and take about 5.5 days.</div></div>`;
  const amt = $("br-amt");
  amt.addEventListener("input", () => { const v = amt.value.replace(/[^0-9.,]/g, ""); if (tab === "usdc") { amtUsdc = v; getQuote(); } else amtHype = v; amt.value = v; msg = null; refreshGo(); });
  $("br-q").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; const v = b.dataset.v;
    if (tab === "usdc") { amtUsdc = v === "max" ? (cur ? formatUnits(cur.usdc, origin.dec) : "") : v; getQuote(); }
    else { const f = v === "max" ? 100n : BigInt(v); amtHype = formatUnits((maxH * f) / 100n, 18); }
    draw(); });
  $("br-tabs").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b || busy) return; tab = b.dataset.t; msg = null; draw(); });
  const ch = $("br-chips"); if (ch) ch.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b || busy) return; origin = ORIGINS.find((o) => o.id === +b.dataset.o); amtUsdc = ""; quote = null; msg = null; draw(); });
  $("br-go").addEventListener("click", go);
}
// update just the button and the receive line while typing (the input keeps focus)
function refreshGo() { const f = document.activeElement?.id === "br-amt"; const v = $("br-amt")?.value, p = $("br-amt")?.selectionStart; draw(); if (f) { const a = $("br-amt"); a.focus(); a.value = v; try { a.setSelectionRange(p, p); } catch {} } }

function getQuote() {
  quote = null; clearTimeout(qTimer);
  const me = H.account(), a = num(amtUsdc, origin.dec);
  if (!me || a < 10n ** BigInt(origin.dec)) return;
  const o = origin, key = a.toString() + o.id;
  qTimer = setTimeout(async () => {
    try {
      const r = await fetch(`${RELAY}/quote/v2`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ user: me, recipient: me, originChainId: o.id, destinationChainId: HYPEREVM, originCurrency: o.usdc, destinationCurrency: "0x0000000000000000000000000000000000000000", amount: a.toString(), tradeType: "EXACT_INPUT", usePermit: true }) });
      const j = await r.json();
      if (num(amtUsdc, origin.dec).toString() + origin.id !== key) return;
      if (j?.details?.currencyOut?.amount) { quote = { out: BigInt(j.details.currencyOut.amount), steps: j.steps }; refreshGo(); }
    } catch {}
  }, 450);
}

async function deposit(amount) {
  busy = "Confirm in wallet…"; draw();
  const hash = await send(HYPEREVM, { to: INBOX, data: DEPOSIT, value: amount });
  busy = "Bridging…"; draw();
  await receipt(HYPEREVM, hash);
}
const done = (n) => `Done. About ${n} HYPE is on its way to Elysium and shows up in about a minute. <a href="#">Back to the coins</a>`;
const fail = (e) => { const m = String(e?.message ?? ""); return /reject|denied|cancel|4001/i.test(m) ? "Cancelled." : /insufficient/i.test(m) ? "Not enough funds for this amount and the network fee." : "Something went wrong. Nothing more was sent. If you already sent USDC it arrives as HYPE on HyperEVM, so use the HYPE tab to finish."; };

async function go() {
  if (!H.account()) { try { await H.connect(); await loadBalances(); getQuote(); } catch {} draw(); return; }
  msg = null;
  try {
    if (tab === "hype") {
      const a = num(amtHype, 18); const sent = a;
      await deposit(a);
      msg = { ok: true, text: done(fmt(sent)) }; amtHype = "";
    } else {
      if (!quote) return;
      const me = H.account(); const start = await hyper.getBalance({ address: me }); let requestId = "";
      for (const s of quote.steps) {
        requestId = s.requestId || requestId;
        for (const it of s.items) {
          if (it.status === "complete") continue;
          if (s.kind === "signature") {
            const sg = it.data.sign, post = it.data.post;
            if (!sg || sg.signatureKind !== "eip712" || !post) throw new Error("unsupported step");
            busy = "Confirm in wallet…"; draw();
            const signature = await sign(sg);
            busy = "Sending USDC…"; draw();
            const r = await fetch(`${RELAY}${post.endpoint}?signature=${signature}`, { method: post.method || "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(post.body) });
            if (!r.ok) throw new Error("relay post failed");
            continue;
          }
          if (s.kind !== "transaction") throw new Error("unsupported step");
          busy = s.id === "approve" ? "Approve USDC in wallet…" : "Confirm in wallet…"; draw();
          const hash = await send(it.data.chainId, { to: it.data.to, data: it.data.data, value: it.data.value ? BigInt(it.data.value) : undefined });
          busy = s.id === "approve" ? "Approving…" : "Sending USDC…"; draw();
          await receipt(it.data.chainId, hash);
        }
      }
      busy = "Converting to HYPE…"; draw();
      let got = false;
      for (let i = 0; i < 120; i++) {
        await wait(2000);
        const now = await hyper.getBalance({ address: me });
        if (now > start) { got = true; break; }
        if (requestId && i % 5 === 4) { const st = await fetch(`${RELAY}/intents/status/v3?requestId=${requestId}`).then((r) => r.json()).catch(() => null); if (st?.status === "failure" || st?.status === "refund") throw new Error("relay failed"); }
      }
      if (!got) throw new Error("timeout");
      const total = await hyper.getBalance({ address: me });
      const amount = total > KEEP ? total - KEEP : 0n;
      await deposit(amount);
      msg = { ok: true, text: done(fmt(amount)) }; amtUsdc = ""; quote = null;
    }
  } catch (e) { msg = { ok: false, text: /timeout/.test(String(e?.message)) ? "Still converting. Your HYPE will be on HyperEVM shortly, then use the HYPE tab to finish." : fail(e) }; }
  busy = ""; await loadBalances().catch(() => {}); draw();
}

let wired = false;
export async function open(hooks) {
  H = hooks; clearInterval(poll);
  if (!wired) { wired = true; addEventListener("es-account", async () => { bals = null; hbal = null; quote = null; if ($("bridge") && !$("bridge").hidden) { await loadBalances().catch(() => {}); getQuote(); draw(); } }); }
  msg = null; draw();
  await loadBalances().catch(() => {}); getQuote(); if (!busy) draw();
  poll = setInterval(async () => { const host = $("bridge"); if (!host || host.hidden) { clearInterval(poll); return; } if (busy || document.activeElement?.id === "br-amt") return; await loadBalances().catch(() => {}); draw(); }, 12000);
}
