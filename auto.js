// Auto Trade: rules that buy and sell for you while the site is closed. Your HYPE and coins stay in your own vault
// (only you can withdraw them); a keeper only presses the button when your price is hit. Uses the visitor's wallet.
import { encodeFunctionData, parseAbi, formatUnits, parseUnits, getAddress } from "/viem.js";

const POOL = "(uint8 venue,address target,address token,address hype,bool tokenIs0,uint24 fee,int24 tickSpacing,address hooks)";
const RULE = `(address owner,uint8 kind,bool active,uint16 slipBps,uint40 expiry,${POOL} pool,uint256 amount,uint256 trigger,uint256 floor,address whale,uint256 budget,uint256 maxPerTrade,uint16 tpBps,uint16 slBps)`;
const ABI = parseAbi([
  "function hypeOf(address) view returns (uint256)",
  "function coinOf(address,address) view returns (uint256)",
  `function ruleOf(uint256) view returns (${RULE})`,
  `function positionsOf(uint256) view returns ((bool open,address token,uint256 amt,uint256 cost,${POOL} pool)[])`,
  "function deposit() payable",
  "function depositCoin(address token,uint256 amount)",
  "function withdraw(uint256 amount)",
  "function withdrawCoin(address token,uint256 amount)",
  `function createLimitBuy(${POOL} pool,uint256 hypeAmount,uint256 minCoins,uint16 slipBps,uint40 expiry) returns (uint256)`,
  `function createSell(uint8 kind,${POOL} pool,uint256 coins,uint256 trigger,uint256 floor,uint16 slipBps,uint40 expiry) returns (uint256)`,
  "function createCopy(address whale,uint256 budget,uint256 maxPerTrade,uint16 tpBps,uint16 slBps,uint16 slipBps,uint40 expiry) returns (uint256)",
  "function cancel(uint256 id)",
  "function closePosition(uint256 id,uint256 index)",
]);
const QUOTE = parseAbi([`function quote(${POOL} p,bool isBuy,uint256 amountIn) returns (uint256)`]);
const ERC20 = parseAbi(["function balanceOf(address) view returns (uint256)", "function allowance(address,address) view returns (uint256)", "function approve(address,uint256) returns (bool)"]);
const CREATED = parseAbi(["event RuleCreated(uint256 indexed id,address indexed user,uint8 kind,address token)"])[0];
const KINDS = ["Limit buy", "Take profit", "Stop loss", "Copy whale"];
const TABS = [["buy", "Limit buy"], ["tp", "Take profit"], ["sl", "Stop loss"], ["copy", "Copy whale"]];

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmt = (v, d = 18, p = 4) => (v == null ? "—" : Number(formatUnits(v, d)).toLocaleString("en-US", { maximumFractionDigits: p }));
const num = (s, d = 18) => { try { const v = String(s || "").replace(",", ".").trim(); return v && Number(v) > 0 ? parseUnits(v, d) : 0n; } catch { return 0n; } };
const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");

let H = null, V = null, tab = "buy", st = { hype: null, have: null, coins: [], rules: [], busy: "", msg: null, form: {}, tok: null };
let poll = 0, wired = false;

const pick = (name, d) => (st.form[name] ?? d);

async function loadChain() {
  const me = H.account();
  if (!V || !me) { st.hype = null; st.rules = []; st.coins = []; return; }
  st.hype = await H.pub.readContract({ address: V, abi: ABI, functionName: "hypeOf", args: [me] }).catch(() => null);
  const logs = await H.pub.getLogs({ address: V, event: CREATED, args: { user: me }, fromBlock: BigInt(H.fromBlock || 0), toBlock: "latest" }).catch(() => []);
  const out = [];
  for (const l of logs.slice(-40)) {
    const r = await H.pub.readContract({ address: V, abi: ABI, functionName: "ruleOf", args: [l.args.id] }).catch(() => null);
    if (!r) continue;
    const pos = r.kind === 3 ? await H.pub.readContract({ address: V, abi: ABI, functionName: "positionsOf", args: [l.args.id] }).catch(() => []) : [];
    out.push({ id: l.args.id, r, pos });
  }
  st.rules = out.reverse();
  // coins the vault holds for this wallet (bought by a rule, or deposited to sell)
  const toks = new Set();
  for (const { r, pos } of out) { if (r.kind !== 3) toks.add(r.pool.token); for (const p of pos) toks.add(p.token); }
  const coins = [];
  for (const t of toks) {
    const bal = await H.pub.readContract({ address: V, abi: ABI, functionName: "coinOf", args: [me, t] }).catch(() => 0n);
    if (bal > 0n) coins.push({ token: t, bal });
  }
  st.coins = coins;
  await loadHave().catch(() => {});
}

// how many of the picked coin the wallet and the vault hold together (for the sell tabs)
async function loadHave() {
  const me = H.account(), t = st.tok;
  if (!V || !me || !t) { st.have = null; return; }
  const token = getAddress(t.address);
  const [w, v] = await Promise.all([
    H.pub.readContract({ address: token, abi: ERC20, functionName: "balanceOf", args: [me] }).catch(() => 0n),
    H.pub.readContract({ address: V, abi: ABI, functionName: "coinOf", args: [me, token] }).catch(() => 0n),
  ]);
  st.have = { token, total: w + v };
}

function draw() {
  const host = $("auto"); if (!host) return;
  const me = H.account();
  if (!V) {
    host.innerHTML = `<div class="aqw"><div class="aq-hero"><h1>Auto Trade</h1><p>Rules that buy and sell for you while you are away. Your funds stay in your own vault.</p></div><div class="aq-card"><p class="aq-note">Opening soon.</p></div></div>`;
    return;
  }
  const kind = tab;
  const coin = st.tok;
  const sym = coin?.symbol || "";
  const dis = !!st.busy;
  host.innerHTML = `<div class="aqw">
    <div class="aq-hero"><h1>Auto Trade</h1><p>Set a price once. We buy or sell for you when it is hit, even when the site is closed. Your HYPE and coins stay in your own vault and only you can take them out.</p></div>
    <div class="aq-card">
      <div class="aq-top"><span>Your vault</span><b>${me ? `${fmt(st.hype)} HYPE` : "Connect a wallet"}</b></div>
      <div class="aq-row"><input id="aq-dep" inputmode="decimal" placeholder="HYPE amount" autocomplete="off" value="${esc(pick("dep", ""))}"><button id="aq-deposit" ${dis ? "disabled" : ""}>${st.busy === "Depositing…" ? "Depositing…" : "Deposit"}</button><button id="aq-withdraw" class="ghost" ${dis ? "disabled" : ""}>${st.busy === "Withdrawing…" ? "Withdrawing…" : "Withdraw"}</button></div>
      ${me && st.hype ? `<div class="aq-chips aq-maxrow"><button id="aq-maxw" ${dis ? "disabled" : ""}>Max</button><span class="dim">withdraw all ${fmt(st.hype)} HYPE</span></div>` : ""}
      ${st.busy ? `<div class="aq-msg wait" role="status">${esc(st.busy)} Confirm in your wallet if it asks, then wait a few seconds.</div>` : ""}
    </div>
    <div class="aq-card">
      <div class="aq-tabs" id="aq-tabs">${TABS.map(([k, n]) => `<button data-t="${k}" class="${k === tab ? "on" : ""}">${n}</button>`).join("")}</div>
      ${kind === "copy" ? `
        <label>Wallet to copy<input id="aq-whale" placeholder="0x…" autocomplete="off" value="${esc(pick("whale", ""))}"></label>
        <label>Budget for this rule (HYPE)<input id="aq-budget" inputmode="decimal" placeholder="e.g. 5" value="${esc(pick("budget", ""))}"></label>
        <label>Most per copied buy (HYPE)<input id="aq-max" inputmode="decimal" placeholder="e.g. 1" value="${esc(pick("max", ""))}"></label>
        <div class="aq-two"><label>Take profit %<input id="aq-tp" inputmode="decimal" placeholder="50" value="${esc(pick("tp", "50"))}"></label><label>Stop loss %<input id="aq-sl" inputmode="decimal" placeholder="30" value="${esc(pick("sl", "30"))}"></label></div>
        <p class="aq-note">When that wallet buys a coin, we buy it for you with this budget and sell at your take profit or stop loss. If the budget runs out, copying stops. Coins whose contract can block sellers are skipped.</p>`
      : `
        <label>Coin address<input id="aq-coin" placeholder="0x…" autocomplete="off" value="${esc(pick("coin", ""))}"></label>
        <div class="aq-coin" id="aq-ci">${coin ? `<b>${esc(sym)}</b> <span>${esc(coin.name || "")}</span>` : `<span class="dim">Paste a coin address, or open Auto Trade from a coin page.</span>`}</div>
        ${kind !== "buy" && coin ? `<div class="aq-hold">${me ? `You hold <b>${st.have ? fmt(st.have.total) : "…"}</b> ${esc(sym)}` : "Connect your wallet to see how many you hold."}</div>
        <div class="aq-chips" id="aq-frac">${[25, 50, 75, 100].map((f) => `<button data-f="${f}">${f}%</button>`).join("")}</div>` : ""}
        <label>${kind === "buy" ? "HYPE to spend" : "Coins to sell"}<input id="aq-amt" inputmode="decimal" placeholder="0" value="${esc(pick("amt", ""))}"></label>
        <label>${kind === "buy" ? "Buy when the price drops by" : kind === "tp" ? "Sell when the price is up by" : "Sell when the price is down by"}
          <div class="aq-chips" id="aq-pct">${(kind === "buy" ? [1, 5, 10, 20, 50] : kind === "tp" ? [3, 25, 50, 100, 200] : [1, 5, 10, 20, 50]).map((p) => `<button data-p="${p}" class="${+pick("pct", kind === "tp" ? 50 : 20) === p ? "on" : ""}">${kind === "tp" ? "+" : "−"}${p}%</button>`).join("")}</div></label>`}
      <label>Slippage<div class="aq-chips" id="aq-slip">${[1, 3, 5, 10].map((p) => `<button data-s="${p}" class="${+pick("slip", 5) === p ? "on" : ""}">${p}%</button>`).join("")}</div></label>
      <label>Runs for<div class="aq-chips" id="aq-exp">${[[7, "7 days"], [30, "30 days"], [0, "Until I cancel"]].map(([d, n]) => `<button data-e="${d}" class="${+pick("exp", 30) === d ? "on" : ""}">${n}</button>`).join("")}</div></label>
      <button class="gobtn" id="aq-go" ${dis ? "disabled" : ""}>${st.busy || (me ? "Create rule" : "Connect wallet")}</button>
      ${st.msg ? `<div class="aq-msg ${st.msg.ok ? "ok" : "bad"}" role="status">${st.msg.text}</div>` : ""}
      <p class="aq-note">A rule fires from your vault balance. Swaps use the same router and 0.5% fee as the rest of the site. Fills are not guaranteed: if the price jumps past your slippage the rule waits.</p>
    </div>
    ${st.coins.length ? `<div class="aq-card"><div class="aq-top"><span>Coins in your vault</span><b>${st.coins.length}</b></div>
      ${st.coins.map((c) => `<div class="aq-rule"><div><b>${esc(H.token(c.token)?.symbol || short(c.token))}</b> <span class="dim">${short(c.token)}</span></div><div class="dim">${fmt(c.bal)} coins</div><button data-wc="${c.token}" class="ghost" ${dis ? "disabled" : ""}>Withdraw to wallet</button></div>`).join("")}
    </div>` : ""}
    <div class="aq-card"><div class="aq-top"><span>Your rules</span><b>${st.rules.length}</b></div>
      ${st.rules.length ? st.rules.map(({ id, r, pos }) => `<div class="aq-rule${r.active ? "" : " off"}">
        <div><b>${KINDS[r.kind]}</b> <span class="dim">#${id}</span>${r.kind === 3 ? ` <span class="dim">copy ${short(r.whale)}</span>` : ` <span class="dim">${short(r.pool.token)}</span>`}</div>
        <div class="dim">${r.kind === 0 ? `${fmt(r.amount)} HYPE` : r.kind === 3 ? `${fmt(r.budget)} HYPE left` : `${fmt(r.amount)} coins`} · ${r.active ? "waiting" : "done / cancelled"}</div>
        ${r.active ? `<button data-cancel="${id}" class="ghost" ${dis ? "disabled" : ""}>Cancel</button>` : ""}
        ${pos.map((p, i) => (p.open ? `<div class="aq-pos"><span>${short(p.token)} · ${fmt(p.cost)} HYPE in</span><button data-close="${id}:${i}" class="ghost" ${dis ? "disabled" : ""}>Sell now</button></div>` : "")).join("")}
      </div>`).join("") : `<p class="aq-note">No rules yet.</p>`}
    </div>
    <p class="aq-foot">Auto Trade only trades coins ElyScreener can quote on Elysium. Prices move fast; a rule is not a promise of profit. Withdraw from your vault whenever you like.</p></div>`;
  wire();
}

function remember() {
  for (const [k, id] of [["dep", "aq-dep"], ["whale", "aq-whale"], ["budget", "aq-budget"], ["max", "aq-max"], ["tp", "aq-tp"], ["sl", "aq-sl"], ["coin", "aq-coin"], ["amt", "aq-amt"]]) { const el = $(id); if (el) st.form[k] = el.value; }
}

function wire() {
  const me = H.account();
  $("aq-tabs").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b || st.busy) return; remember(); tab = b.dataset.t; st.msg = null; draw(); });
  for (const [id, key, attr] of [["aq-pct", "pct", "p"], ["aq-slip", "slip", "s"], ["aq-exp", "exp", "e"]]) { const el = $(id); if (el) el.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; remember(); st.form[key] = +b.dataset[attr]; draw(); }); }
  const fr = $("aq-frac"); if (fr) fr.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b || !st.have || !st.have.total) return; remember(); const v = (st.have.total * BigInt(b.dataset.f)) / 100n; st.form.amt = formatUnits(v, 18); draw(); });
  const c = $("aq-coin"); if (c) c.addEventListener("change", () => { remember(); lookup(); });
  const mw = $("aq-maxw"); if (mw) mw.addEventListener("click", () => { if (!st.hype) return; remember(); st.form.dep = formatUnits(st.hype, 18); draw(); });
  $("aq-deposit").addEventListener("click", () => run("Depositing…", async () => { const v = num($("aq-dep").value); if (!v) throw new Error("Enter a HYPE amount."); await tx({ functionName: "deposit", value: v }); }));
  $("aq-withdraw").addEventListener("click", () => run("Withdrawing…", async () => { const v = num($("aq-dep").value); if (!v) throw new Error("Enter a HYPE amount."); await tx({ functionName: "withdraw", args: [v] }); }));
  $("aq-go").addEventListener("click", () => { if (!me) return H.connect(); remember(); run("Creating rule…", create); });
  document.querySelectorAll("[data-wc]").forEach((b) => b.addEventListener("click", () => run("Withdrawing…", async () => { const c = st.coins.find((x) => x.token === b.dataset.wc); if (!c) throw new Error("Nothing to withdraw."); await tx({ functionName: "withdrawCoin", args: [c.token, c.bal] }); })));
  document.querySelectorAll("[data-cancel]").forEach((b) => b.addEventListener("click", () => run("Cancelling…", () => tx({ functionName: "cancel", args: [BigInt(b.dataset.cancel)] }))));
  document.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => { const [id, i] = b.dataset.close.split(":"); run("Selling…", () => tx({ functionName: "closePosition", args: [BigInt(id), BigInt(i)] })); }));
}

function lookup() {
  const a = (st.form.coin || "").trim();
  st.tok = /^0x[0-9a-fA-F]{40}$/.test(a) ? H.token(a) || null : null;
  st.have = null; draw();
  loadHave().then(draw).catch(() => {});
}

async function tx({ functionName, args = [], value }) {
  await H.ensureChain();
  const me = H.account();
  const data = encodeFunctionData({ abi: ABI, functionName, args });
  const gas = await H.pub.estimateGas({ account: me, to: V, data, value }).then((g) => (g * 13n) / 10n).catch(() => 800000n);
  const hash = await H.send({ to: V, data, value, gas });
  const rc = await H.pub.waitForTransactionReceipt({ hash, timeout: 120_000, pollingInterval: 1000 });
  if (rc.status !== "success") throw new Error("The transaction failed.");
}

async function run(label, fn) {
  if (st.busy) return;
  const me = H.account();
  if (!me) return H.connect();
  st.busy = label; st.msg = null; remember(); draw();
  try { await fn(); st.msg = { ok: true, text: "Done." }; }
  catch (e) { const m = String(e?.shortMessage || e?.message || ""); st.msg = { ok: false, text: /reject|denied|cancel/i.test(m) ? "Cancelled in your wallet." : esc(m.split("\n")[0].slice(0, 160) || "Something went wrong.") }; }
  st.busy = "";
  await loadChain().catch(() => {});
  draw();
}

async function quote(pool, isBuy, amount) {
  const r = await H.pub.simulateContract({ address: H.router, abi: QUOTE, functionName: "quote", args: [pool, isBuy, amount], account: H.account() });
  return r.result;
}

async function create() {
  const exp = +pick("exp", 30), expiry = exp ? BigInt(Math.floor(Date.now() / 1000) + exp * 86400) : 0n;
  const slip = +pick("slip", 5) * 100;
  if (tab === "copy") {
    const whale = (st.form.whale || "").trim(), budget = num(st.form.budget), max = num(st.form.max);
    if (!/^0x[0-9a-fA-F]{40}$/.test(whale)) throw new Error("Paste the wallet address to copy.");
    if (!budget || !max || max > budget) throw new Error("Budget and per-buy amount: the per-buy amount can't be more than the budget.");
    if (budget > (st.hype ?? 0n)) throw new Error("Your vault has less HYPE than the budget. Deposit first.");
    const tp = Math.round(Number(String(st.form.tp ?? "50").replace(",", ".")) * 100) || 0, sl = Math.round(Number(String(st.form.sl ?? "30").replace(",", ".")) * 100) || 0;
    if (sl >= 10000) throw new Error("Stop loss must be under 100%.");
    return tx({ functionName: "createCopy", args: [getAddress(whale), budget, max, tp, sl, slip, expiry] });
  }
  const t = st.tok; if (!t) throw new Error("Paste a coin address ElyScreener lists.");
  const pool = H.poolArg(t); if (!pool) throw new Error("This coin can't be traded here yet.");
  if (await H.hookBad(t.hooks)) throw new Error("This coin's contract can block sellers. Auto Trade is off for it.");
  const amt = num(st.form.amt); if (!amt) throw new Error(tab === "buy" ? "Enter how much HYPE to spend." : "Enter how many coins to sell.");
  const pct = BigInt(Math.round(+pick("pct", tab === "tp" ? 50 : 20)));
  const me = H.account();
  if (tab === "buy") {
    if (amt > (st.hype ?? 0n)) throw new Error("Your vault has less HYPE than that. Deposit first.");
    const q = await quote(pool, true, amt); if (!q) throw new Error("No price for this coin right now.");
    const minCoins = (q * 100n) / (100n - pct); // wanted: this many coins for the same HYPE after the drop
    return tx({ functionName: "createLimitBuy", args: [pool, amt, minCoins, slip, expiry] });
  }
  // sells need the coins inside the vault: approve once, deposit what the rule needs
  const have = await H.pub.readContract({ address: V, abi: ABI, functionName: "coinOf", args: [me, pool.token] }).catch(() => 0n);
  if (have < amt) {
    const need = amt - have;
    const bal = await H.pub.readContract({ address: pool.token, abi: ERC20, functionName: "balanceOf", args: [me] });
    if (bal < need) throw new Error("You don't hold that many coins.");
    const al = await H.pub.readContract({ address: pool.token, abi: ERC20, functionName: "allowance", args: [me, V] });
    if (al < need) {
      await H.ensureChain();
      const d = encodeFunctionData({ abi: ERC20, functionName: "approve", args: [V, need] });
      const h = await H.send({ to: pool.token, data: d, gas: 120000n });
      const rc = await H.pub.waitForTransactionReceipt({ hash: h, timeout: 120_000, pollingInterval: 1000 });
      if (rc.status !== "success") throw new Error("The approval failed.");
    }
    await tx({ functionName: "depositCoin", args: [pool.token, need] });
  }
  const q = await quote(pool, false, amt); if (!q) throw new Error("No price for this coin right now.");
  if (tab === "tp") return tx({ functionName: "createSell", args: [1, pool, amt, (q * (100n + pct)) / 100n, 0n, slip, expiry] });
  return tx({ functionName: "createSell", args: [2, pool, amt, (q * (100n - pct)) / 100n, 0n, slip, expiry] });
}

export async function open(hooks) {
  H = hooks; V = H.vault ? getAddress(H.vault) : null; clearInterval(poll);
  const p = (location.hash.split("/")[1] || "").trim();
  if (/^0x[0-9a-fA-F]{40}$/.test(p) && !st.form.coin) { st.form.coin = p; tab = "buy"; st.tok = H.token(p) || null; }
  if (!wired) { wired = true; addEventListener("es-account", async () => { if ($("auto") && !$("auto").hidden) { await loadChain().catch(() => {}); draw(); } }); }
  st.msg = null; draw();
  await loadChain().catch(() => {}); if (!st.busy) draw();
  poll = setInterval(async () => { const host = $("auto"); if (!host || host.hidden) { clearInterval(poll); return; } if (st.busy || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || "")) return; await loadChain().catch(() => {}); draw(); }, 15000);
}
