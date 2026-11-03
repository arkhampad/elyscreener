// ElyScreener — every launchpad on Elysium, one screen. Data: public read-only tables. Swaps: one router, every pool.
import { createPublicClient, http, fallback, encodeFunctionData, decodeErrorResult, decodeFunctionResult, parseAbi, formatUnits, parseUnits, getAddress } from "/viem.js";
import { createChart, CrosshairMode, ColorType } from "/lw.js";

const C = window.ES;
const $ = (id) => document.getElementById(id);
const H = { apikey: C.supabaseKey, Authorization: `Bearer ${C.supabaseKey}` };
const rest = (p) => fetch(`${C.supabaseUrl}/rest/v1/${p}`, { headers: H }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))));

/* ---------- formatting ---------- */
const usd = (n) => (n == null || !isFinite(n) ? "—" : n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}K` : `$${n.toFixed(n < 1 ? 2 : 0)}`);
const num = (n) => (n == null ? "—" : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)}K` : Math.round(n).toLocaleString("en-US"));
const price = (p) => { if (p == null || !isFinite(p) || p <= 0) return "—"; if (p >= 1) return `$${p.toFixed(p >= 100 ? 2 : 4)}`; const s = p.toPrecision(4); return `$${Number(s).toString().replace(/e-(\d+)/, (m, e) => `e-${e}`)}`; };
const pct = (v) => (v == null || !isFinite(v) ? `<span class="m" style="color:var(--dim)">—</span>` : `<span class="m ${v >= 0 ? "up" : "dn"}">${v >= 0 ? "+" : "−"}${Math.abs(v) >= 1000 ? Math.round(Math.abs(v)) : Math.abs(v).toFixed(1)}%</span>`);
const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");
const ago = (iso) => { const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000); return s < 60 ? `${Math.floor(s)}s` : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`; };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const imgUrl = (u) => (!u ? "" : u.startsWith("ipfs://") ? `https://ipfs.io/ipfs/${u.slice(7)}` : u);
const avatar = (t, cls = "av") => { const u = imgUrl(t.image); const ini = esc((t.symbol || "?").slice(0, 2).toUpperCase()); return `<span class="${cls}" style="background:${hue(t.symbol)}">${u ? `<img src="${esc(u)}" alt="" loading="lazy" onerror="this.remove()">` : ""}${u ? "" : ini}</span>`; };
const hue = (s) => { let h = 0; for (const c of String(s || "")) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 70% 70%)`; };
const padInfo = (name) => C.pads[name] || { color: hue(name), site: "" };
const padName = (t) => t.launchpad || "Other";
const toast = (html, ms = 6000) => { const el = $("toast"); el.innerHTML = html; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), ms); };

/* ---------- data ---------- */
let tokens = [], byAddr = new Map(), hypeUsd = 0;
async function loadHype() {
  try { const r = await rest("ely_meta?select=v&k=eq.hype_usd&limit=1"); const v = r?.[0]?.v; hypeUsd = typeof v === "number" ? v : Number(v?.usd ?? v?.price ?? v) || hypeUsd; } catch {}
  const he = $("hype"); if (he) he.textContent = hypeUsd ? `HYPE $${hypeUsd.toFixed(2)}` : "HYPE —";
}
async function loadTokens() {
  const cols = "address,name,symbol,decimals,supply,uri,image,launchpad,venue,pool,manager,whype,token_is0,fee,tick_spacing,hooks,creator,created_at,price_hype,mcap_hype,mcap_usd,vol24_hype,buys24,sells24,change24,holders,top10_pct,last_trade_at";
  let rows = [], off = 0;
  for (let i = 0; i < 8; i++) { const page = await rest(`ely_tokens?select=${cols}&order=vol24_hype.desc,address.asc&limit=1000&offset=${off}`); rows = rows.concat(page); if (page.length < 1000) break; off += 1000; }
  tokens = rows.filter((t) => t.symbol && t.symbol !== "?");
  byAddr = new Map(tokens.map((t) => [t.address.toLowerCase(), t]));
}
const volUsd = (t) => (t.vol24_hype || 0) * hypeUsd;
const mcUsd = (t) => t.mcap_usd ?? (t.mcap_hype != null ? t.mcap_hype * hypeUsd : null);
const isNew = (t) => t.created_at && Date.now() - Date.parse(t.created_at) < 86400e3;
function pads() {
  const m = new Map();
  for (const t of tokens) {
    const n = padName(t); const p = m.get(n) || { name: n, coins: 0, vol: 0, tx: 0, holders: 0, today: 0, top: null };
    p.coins++; p.vol += volUsd(t); p.tx += (t.buys24 || 0) + (t.sells24 || 0); p.holders += t.holders || 0; if (isNew(t)) p.today++;
    if (!p.top || volUsd(t) > volUsd(p.top)) p.top = t;
    m.set(n, p);
  }
  // real launchpads first, by volume; coins that no listed pad launched go last
  return [...m.values()].sort((a, b) => (a.name === "Other") - (b.name === "Other") || b.vol - a.vol || b.coins - a.coins);
}

/* ---------- home ---------- */
function renderHome() {
  const ps = pads(); const max = Math.max(1, ...ps.map((p) => p.vol)); const total = ps.reduce((s, p) => s + p.vol, 0);
  $("k-vol").textContent = usd(total); $("k-tx").textContent = num(tokens.reduce((s, t) => s + (t.buys24 || 0) + (t.sells24 || 0), 0)); $("k-new").textContent = num(tokens.filter(isNew).length); $("k-coins").textContent = num(tokens.length);
  const top = [...tokens].sort((a, b) => volUsd(b) - volUsd(a)).slice(0, 10);
  $("trend").innerHTML = top.map((t) => `<button class="tcard" data-coin="${t.address}">${avatar(t)}<span class="t">${esc(t.symbol)}<small>${esc(padName(t))}</small></span><span class="p">${price((t.price_hype || 0) * hypeUsd)}${pct(t.change24)}</span><span class="v">${usd(volUsd(t))} · 24h</span></button>`).join("");
  $("topcoins").innerHTML = top.map((t, i) => crow(t, i, true)).join("");
  if (!$("tape").innerHTML) { const items = top.map((t) => `<span><b>${esc(t.symbol)}</b> ${price((t.price_hype || 0) * hypeUsd)} ${pct(t.change24)}</span>`).join(""); $("tape").innerHTML = `<div>${items}${items}</div>`; }
  $("pads").innerHTML = ps.length ? ps.map((p, i) => { const pi = padInfo(p.name); return `<button class="prow" data-pad="${esc(p.name)}" style="--pc:${pi.color}">
    <span class="rk">${p.name === "Other" ? "–" : i + 1}</span>
    <span class="id"><span class="dot" style="background:${pi.color}">${p.name === "Other" ? "?" : esc(p.name.slice(0, 2).toUpperCase())}</span><span style="min-width:0"><span class="nm">${esc(p.name)}</span><span class="sub">${p.name === "Other" ? `${p.coins} coins not from a listed pad` : `${p.coins} coins${p.today ? ` · <em>+${p.today} today</em>` : ""} · ${num(p.tx)} txns`}</span></span></span>
    <span class="val"><b>${usd(p.vol)}</b><span>${num(p.holders)} holders</span></span>
    <span class="sh"><i style="--p:${Math.max(2, (p.vol / max) * 100)}%"></i></span></button>`; }).join("") : `<div class="empty">No coins indexed yet.</div>`;
}

/* ---------- pad ---------- */
let curPad = null, sortBy = "vol", shown = 25;
const sorters = { vol: (a, b) => volUsd(b) - volUsd(a), new: (a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0), mc: (a, b) => (mcUsd(b) || 0) - (mcUsd(a) || 0), holders: (a, b) => (b.holders || 0) - (a.holders || 0), gain: (a, b) => (b.change24 ?? -1e9) - (a.change24 ?? -1e9) };
const qbHTML = (t) => `<button class="qb" data-qb="${t.address}" ${canTrade(t) ? "" : "disabled"} title="Buy ${C.quickBuy} HYPE"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>${C.quickBuy}</button>`;
const crow = (t, i, showPad) => `<div class="crow" data-coin="${t.address}" role="button" tabindex="0"><span class="rk">${i + 1}</span>${avatar(t)}
  <span style="min-width:0"><span class="t">${esc(t.symbol)}${isNew(t) ? "<em>NEW</em>" : ""}${showPad ? `<i>${esc(padName(t))}</i>` : ""}</span><span class="s">MC ${usd(mcUsd(t))} · ${num(t.holders)} holders · ${num((t.buys24 || 0) + (t.sells24 || 0))} txns</span></span>
  <span class="pr"><b>${price((t.price_hype || 0) * hypeUsd)}</b>${pct(t.change24)}</span>${qbHTML(t)}</div>`;
function renderPad() {
  const p = pads().find((x) => x.name === curPad); if (!p) { location.hash = ""; return; }
  const pi = padInfo(p.name); const lg = $("p-lg"); lg.textContent = p.name.slice(0, 2).toUpperCase(); lg.style.background = pi.color;
  $("p-nm").textContent = p.name; $("p-sub").textContent = `${p.coins} coins · ${p.today} launched today`;
  const site = $("p-site"); site.hidden = !pi.site; site.href = pi.site || "#";
  $("p-k1").textContent = usd(p.vol); $("p-k2").textContent = num(p.tx); $("p-k3").textContent = num(p.holders); $("p-k4").textContent = p.today;
  const list = tokens.filter((t) => padName(t) === curPad).sort(sorters[sortBy]);
  $("plist").innerHTML = list.slice(0, shown).map((t, i) => crow(t, i, false)).join("") || `<div class="empty">No coins yet.</div>`;
  $("more").hidden = list.length <= shown;
}
$("sort").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; sortBy = b.dataset.s; shown = 25; $("sort").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); renderPad(); });
$("more").addEventListener("click", () => { shown += 25; renderPad(); });

/* ---------- all coins ---------- */
let cSort = "vol", cShown = 50;
function renderCoins() {
  const list = [...tokens].sort(sorters[cSort]);
  $("coins-sub").textContent = `${tokens.length} coins · ${pads().filter((p) => p.name !== "Other").length} launchpads · ${usd(tokens.reduce((s, t) => s + volUsd(t), 0))} traded today`;
  $("clist").innerHTML = list.slice(0, cShown).map((t, i) => crow(t, i, true)).join("") || `<div class="empty">No coins yet.</div>`;
  $("cmore").hidden = list.length <= cShown;
}
$("csort").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; cSort = b.dataset.s; cShown = 50; $("csort").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); renderCoins(); });
$("cmore").addEventListener("click", () => { cShown += 50; renderCoins(); });

/* ---------- search ---------- */
$("q").addEventListener("input", () => {
  const q = $("q").value.trim().toLowerCase(); const box = $("hits");
  if (!q) { box.hidden = true; return; }
  const hits = tokens.filter((t) => t.symbol.toLowerCase().includes(q) || (t.name || "").toLowerCase().includes(q) || t.address.toLowerCase() === q).slice(0, 8);
  box.innerHTML = hits.map((t) => `<button data-coin="${t.address}">${avatar(t)}<span><b>${esc(t.symbol)}</b> <span style="color:var(--dim)">${esc(t.name)}</span></span><small>${esc(padName(t))} · ${usd(volUsd(t))}</small></button>`).join("") || `<button disabled style="color:var(--dim)">Nothing found</button>`;
  box.hidden = false;
});
document.addEventListener("click", (e) => { if (!e.target.closest(".search")) $("hits").hidden = true; });

/* ---------- coin ---------- */
let cur = null, tf = 15, trades = [], side = "buy";
async function renderCoin() {
  const t = cur; if (!t) return;
  $("c-back").textContent = `← ${padName(t)}`; $("c-back").href = `#pad=${encodeURIComponent(padName(t))}`;
  $("c-av").outerHTML = avatar(t, "av").replace('class="av"', 'class="av" id="c-av"');
  $("c-sym").textContent = t.symbol; $("c-sub").innerHTML = `${esc(t.name)} · ${esc(padName(t))}${t.created_at ? ` · ${ago(t.created_at)} old` : ""} · <span class="m">${short(t.address)}</span>`;
  $("c-price").textContent = price((t.price_hype || 0) * hypeUsd); $("c-chg").innerHTML = pct(t.change24) + ` <span style="color:var(--dim)">today</span>`;
  $("s-mc").textContent = usd(mcUsd(t)); $("s-vol").textContent = usd(volUsd(t)); $("s-tx").textContent = num((t.buys24 || 0) + (t.sells24 || 0));
  $("s-h").textContent = num(t.holders); $("s-t10").textContent = t.top10_pct != null ? `${t.top10_pct.toFixed(1)}%` : "—"; $("s-bots").textContent = "…";
  const links = C.explorer ? [[`${C.explorer}/token/${t.address}`, "Explorer"]] : []; $("c-links").innerHTML = links.map(([h, l]) => `<a href="${h}" target="_blank" rel="noopener">${l}</a>`).join("");
  metaLinks(t);
  const tradable = canTrade(t); $("swap").classList.toggle("off", !tradable);
  $("note").textContent = tradable ? "Pay with HYPE on Elysium. One transaction; you pay only network gas." : "This pool type can't be traded here yet.";
  $("amt").value = ""; $("out").textContent = "—"; setSide("buy"); refreshBal();
  // trades + chart + holders + clusters in parallel
  rest(`ely_trades?select=at,side,hype,amount,price_hype,trader,tx&token=eq.${t.address}&order=at.desc&limit=400`).then((r) => { trades = r; renderTrades(); drawChart(); }).catch(() => { trades = []; renderTrades(); drawChart(); });
  rest(`ely_balances?select=holder,amount&token=eq.${t.address}&order=amount.desc&limit=8`).then(renderHolders).catch(() => ($("holders").innerHTML = ""));
  rest(`rpc/ely_clusters?p_coin=${t.address}`).then((r) => { const c = Array.isArray(r) ? r[0] : r; if (!c) return; const p = Number(c.cluster_supply_pct || 0); $("s-bots").textContent = `${p.toFixed(1)}%`; $("s-bots").className = p >= 20 ? "dn" : p >= 10 ? "" : "up";
    const al = $("bots-alert"); al.hidden = false; al.className = "alert" + (p < 10 ? " ok" : ""); al.innerHTML = p > 0 ? `<span>${p >= 10 ? "⚠" : "✓"}</span><div><b>${p.toFixed(1)}% of supply in ${c.clusters} bot cluster${c.clusters === 1 ? "" : "s"}</b> · ${c.cluster_wallets} wallets bought in the same block. Biggest cluster ${Number(c.biggest_cluster_pct || 0).toFixed(1)}%.</div>` : `<span>✓</span><div><b>No bot clusters found</b> · no same-block bundle buys.</div>`; }).catch(() => ($("s-bots").textContent = "—"));
}
async function metaLinks(t) {
  if (!t.uri) return; try { const r = await fetch(imgUrl(t.uri), { signal: AbortSignal.timeout(5000) }); const j = await r.json(); const x = j.twitter || j.x || j.twitter_url || j.extensions?.twitter || j.links?.twitter || j.socials?.twitter; const w = j.website || j.web || j.homepage || j.extensions?.website || j.links?.website; const tg = j.telegram || j.tg || j.extensions?.telegram || j.links?.telegram;
    if (cur !== t) return; const add = []; if (w) add.push([w, "Website"]); if (x) add.push([x.startsWith("http") ? x : `https://x.com/${x.replace(/^@/, "")}`, "X"]); if (tg) add.push([tg.startsWith("http") ? tg : `https://t.me/${tg.replace(/^@/, "")}`, "Telegram"]);
    $("c-links").insertAdjacentHTML("afterbegin", add.map(([h, l]) => `<a href="${esc(h)}" target="_blank" rel="noopener">${l}</a>`).join("")); } catch {}
}
function renderTrades() {
  $("trades").innerHTML = trades.slice(0, 15).map((x) => `<div class="tr"><span class="k ${x.side === "buy" ? "up" : "dn"}">${x.side === "buy" ? "Buy" : "Sell"}</span>${C.explorer ? `<a class="w" href="${C.explorer}/tx/${x.tx}" target="_blank" rel="noopener">${short(x.trader)}</a>` : `<span class="w">${short(x.trader)}</span>`}<span class="a">${(x.hype || 0).toFixed(x.hype >= 10 ? 1 : 3)} HYPE</span><span class="t">${ago(x.at)}</span></div>`).join("") || `<div class="empty">No trades yet</div>`;
}
function renderHolders(rows) {
  const t = cur; const sup = Number(t.supply || 0); const pool = (t.pool || "").toLowerCase();
  const ok = rows.filter((r) => Number(r.amount) > 0 && r.holder.toLowerCase() !== pool);
  $("h-sub").textContent = t.holders ? `${num(t.holders)} holders` : "";
  $("holders").innerHTML = ok.slice(0, 6).map((r) => { const p = sup > 0 ? (Number(r.amount) / sup) * 100 : 0; const isPool = r.holder.toLowerCase() === pool; return `<div class="hr">${C.explorer ? `<a class="w" href="${C.explorer}/address/${r.holder}" target="_blank" rel="noopener">${short(r.holder)}</a>` : `<span class="w">${short(r.holder)}</span>`}<span class="b"><i style="--p:${Math.min(100, p * 2)}%"></i></span><span class="p">${p.toFixed(1)}%</span>${isPool ? `<span class="tag pool">POOL</span>` : `<span></span>`}</div>`; }).join("") || `<div class="empty">No holders yet</div>`;
}
let chart = null, candles = null, vols = null, chartKey = "";
function fmtPrice(v) { if (!(v > 0)) return "—"; if (v >= 1) return v.toFixed(v >= 100 ? 2 : 4); const s = v.toPrecision(4); return Number(s).toString(); }
function ensureChart() {
  if (chart) return;
  const host = document.createElement("div"); $("chart").prepend(host);
  const css = getComputedStyle(document.documentElement); const c = (n) => css.getPropertyValue(n).trim();
  chart = createChart(host, { autoSize: true, layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: c("--mut"), fontFamily: "JetBrains Mono, monospace", fontSize: 11 },
    grid: { vertLines: { color: "rgba(255,255,255,.04)" }, horzLines: { color: "rgba(255,255,255,.05)" } }, crosshair: { mode: CrosshairMode.Normal },
    rightPriceScale: { borderColor: "rgba(255,255,255,.1)", scaleMargins: { top: 0.08, bottom: 0.22 } }, timeScale: { borderColor: "rgba(255,255,255,.1)", timeVisible: true, secondsVisible: false, rightOffset: 4 },
    handleScroll: true, handleScale: true, localization: { locale: "en-US", priceFormatter: (v) => "$" + fmtPrice(v) } });
  candles = chart.addCandlestickSeries({ upColor: c("--up"), downColor: c("--dn"), borderVisible: false, wickUpColor: c("--up"), wickDownColor: c("--dn"), priceFormat: { type: "custom", minMove: 1e-12, formatter: (v) => "$" + fmtPrice(v) } });
  vols = chart.addHistogramSeries({ priceFormat: { type: "volume" }, priceScaleId: "vol", color: "rgba(155,92,255,.35)", lastValueVisible: false, priceLineVisible: false });
  chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
}
function buildCandles() {
  const pts = trades.filter((x) => x.price_hype > 0).map((x) => ({ t: Date.parse(x.at), p: x.price_hype * hypeUsd, v: x.hype || 0 })).sort((a, b) => a.t - b.t);
  const bucket = tf * 60e3; const m = new Map();
  for (const x of pts) { const k = Math.floor(x.t / bucket) * bucket; const c = m.get(k); if (!c) m.set(k, { time: k / 1000, open: x.p, close: x.p, high: x.p, low: x.p, v: x.v }); else { c.close = x.p; c.high = Math.max(c.high, x.p); c.low = Math.min(c.low, x.p); c.v += x.v; } }
  // fill gaps so the chart doesn't jump: carry the close forward
  const ks = [...m.keys()].sort((a, b) => a - b); const out = [];
  for (let i = 0; i < ks.length; i++) { out.push(m.get(ks[i])); const next = ks[i + 1]; if (next) for (let k = ks[i] + bucket; k < next && out.length < 2000; k += bucket) { const p = m.get(ks[i]).close; out.push({ time: k / 1000, open: p, close: p, high: p, low: p, v: 0 }); } }
  return out;
}
function drawChart() {
  if ($("coin").hidden) return;
  ensureChart();
  const cs = buildCandles();
  $("cempty").hidden = cs.length > 0;
  const key = `${cur?.address}:${tf}`; const fresh = key !== chartKey; chartKey = key;
  candles.setData(cs.map(({ v, ...c }) => c));
  vols.setData(cs.map((c) => ({ time: c.time, value: c.v, color: c.close >= c.open ? "rgba(61,220,151,.35)" : "rgba(255,92,92,.35)" })));
  if (fresh) chart.timeScale().fitContent();
}
$("tf").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; tf = +b.dataset.tf; $("tf").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); chartKey = ""; drawChart(); });

/* ---------- chain + wallet ---------- */
const CHAIN = { id: C.chainId, name: "Elysium", nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 }, rpcUrls: { default: { http: C.rpcs } }, ...(C.explorer ? { blockExplorers: { default: { name: "Explorer", url: C.explorer } } } : {}) };
const pub = createPublicClient({ chain: CHAIN, transport: fallback(C.rpcs.map((u) => http(u, { timeout: 6000 }))) });
const POOL = "(uint8 venue,address target,address token,address hype,bool tokenIs0,uint24 fee,int24 tickSpacing,address hooks)";
const ROUTER_ABI = parseAbi([`function buy(${POOL} p, uint256 minOut, uint256 deadline) payable returns (uint256)`, `function sell(${POOL} p, uint256 amountIn, uint256 minOut, uint256 deadline) returns (uint256)`, `function quote(${POOL} p, bool isBuy, uint256 amountIn) returns (uint256)`, "error Quote(uint256 amountOut)"]);
const ERC20 = parseAbi(["function balanceOf(address) view returns (uint256)", "function allowance(address,address) view returns (uint256)", "function approve(address,uint256) returns (bool)"]);
const ZERO = "0x0000000000000000000000000000000000000000";
function poolArg(t) { if (t.venue === "cl") return null; const v4 = t.venue === "v4"; const target = v4 ? t.manager : t.pool; if (!target || !/^0x[0-9a-f]{40}$/i.test(target) || t.whype == null) return null; return { venue: v4 ? 4 : 3, target: getAddress(target), token: getAddress(t.address), hype: getAddress(t.whype), tokenIs0: !!t.token_is0, fee: t.fee ?? 0, tickSpacing: t.tick_spacing ?? 0, hooks: getAddress(t.hooks || ZERO) }; }
function canTrade(t) { return !!C.router && !!poolArg(t); }

let account = null;
const eth = () => window.ethereum;
async function connect() {
  if (!eth()) { toast(`No wallet found. Install <a href="https://metamask.io" target="_blank" rel="noopener">MetaMask</a> or open this page in your wallet's browser.`); return null; }
  const [a] = await eth().request({ method: "eth_requestAccounts" }); account = getAddress(a); $("connect").textContent = short(account); $("connect").classList.add("on"); refreshBal(); updateGo(); return account;
}
async function ensureChain() {
  const hex = "0x" + C.chainId.toString(16);
  const cur = await eth().request({ method: "eth_chainId" }); if (cur?.toLowerCase() === hex) return;
  try { await eth().request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex }] }); }
  catch (e) { if (e?.code === 4902 || /unrecognized|not added|4902/i.test(String(e?.message))) { await eth().request({ method: "wallet_addEthereumChain", params: [{ chainId: hex, chainName: "Elysium", nativeCurrency: CHAIN.nativeCurrency, rpcUrls: [C.rpcs[0]], ...(C.explorer ? { blockExplorerUrls: [C.explorer] } : {}) }] }); } else throw e; }
}
$("connect").addEventListener("click", () => connect().catch((e) => toast(esc(e?.message || "Could not connect"))));
eth()?.on?.("accountsChanged", (a) => { account = a?.[0] ? getAddress(a[0]) : null; $("connect").textContent = account ? short(account) : "Connect"; $("connect").classList.toggle("on", !!account); refreshBal(); updateGo(); });

/* ---------- swap panel ---------- */
let bal = { hype: 0n, tok: 0n };
async function refreshBal() {
  if (!account || !cur) { $("bal").textContent = account ? "" : "Connect to see balance"; return; }
  try { const [h, k] = await Promise.all([pub.getBalance({ address: account }), pub.readContract({ address: getAddress(cur.address), abi: ERC20, functionName: "balanceOf", args: [account] })]); bal = { hype: h, tok: k }; showBal(); } catch {}
}
const showBal = () => { if (!account) return; $("bal").textContent = side === "buy" ? `Balance ${Number(formatUnits(bal.hype, 18)).toFixed(3)} HYPE` : `Balance ${num(Number(formatUnits(bal.tok, cur?.decimals ?? 18)))} ${cur?.symbol || ""}`; };
function setSide(s) { side = s; $("tab-buy").classList.toggle("on", s === "buy"); $("tab-sell").classList.toggle("on", s === "sell"); $("pay-t").innerHTML = s === "buy" ? "<i></i>HYPE" : `<i style="background:${hue(cur?.symbol)}"></i>${esc(cur?.symbol || "")}`;
  $("quick").innerHTML = s === "buy" ? ["0.1", "0.5", "1", "5"].map((v) => `<button data-v="${v}">${v}</button>`).join("") + `<button data-v="max">Max</button>` : ["25", "50", "75", "100"].map((v) => `<button data-v="p${v}">${v}%</button>`).join("");
  $("amt").value = ""; $("out").textContent = "—"; showBal(); updateGo(); }
$("tab-buy").addEventListener("click", () => setSide("buy")); $("tab-sell").addEventListener("click", () => setSide("sell"));
$("quick").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; const v = b.dataset.v; const dec = cur?.decimals ?? 18;
  if (v === "max") $("amt").value = account ? Math.max(0, Number(formatUnits(bal.hype, 18)) - 0.01).toFixed(4) : "";
  else if (v.startsWith("p")) $("amt").value = account ? formatUnits((bal.tok * BigInt(v.slice(1))) / 100n, dec) : "";
  else $("amt").value = v; onAmt(); });
$("amt").addEventListener("input", onAmt);
let qTimer = 0, lastQuote = null;
function onAmt() { updateGo(); clearTimeout(qTimer); qTimer = setTimeout(doQuote, 250); }
function amountIn() { const v = Number($("amt").value); if (!cur || !isFinite(v) || v <= 0) return 0n; try { return parseUnits(String(v), side === "buy" ? 18 : cur.decimals ?? 18); } catch { return 0n; } }
function findRevertData(e) { let c = e; for (let i = 0; c && i < 8; i++) { const d = c.data; if (typeof d === "string" && d.startsWith("0x")) return d; if (d && typeof d.data === "string") return d.data; c = c.cause; } const m = String(e?.message ?? "").match(/0x[0-9a-fA-F]{8,}/); return m ? m[0] : null; }
async function quote(t, isBuy, amt) {
  const p = poolArg(t); if (!p || amt <= 0n) return null;
  try { const { result } = await pub.simulateContract({ address: C.router, abi: ROUTER_ABI, functionName: "quote", args: [p, isBuy, amt] }); return result; }
  catch (e) { const d = findRevertData(e); if (d) { try { const r = decodeErrorResult({ abi: ROUTER_ABI, data: d }); if (r.errorName === "Quote") return r.args[0]; } catch {} } }
  if (!account) return null;
  try { const dl = BigInt(Math.floor(Date.now() / 1000) + 600); const { result } = isBuy ? await pub.simulateContract({ account, address: C.router, abi: ROUTER_ABI, functionName: "buy", args: [p, 0n, dl], value: amt }) : await pub.simulateContract({ account, address: C.router, abi: ROUTER_ABI, functionName: "sell", args: [p, amt, 0n, dl] }); return result; } catch { return null; }
}
async function doQuote() {
  const amt = amountIn(); lastQuote = null; if (!cur || amt <= 0n) { $("out").textContent = "—"; return; }
  $("out").textContent = "…"; const q = await quote(cur, side === "buy", amt); if (amountIn() !== amt) return;
  lastQuote = q; $("out").textContent = q == null ? "no quote" : side === "buy" ? `${num(Number(formatUnits(q, cur.decimals ?? 18)))} ${cur.symbol}` : `${Number(formatUnits(q, 18)).toFixed(4)} HYPE`; updateGo();
}
function updateGo() { const b = $("go"); b.className = "gobtn" + (side === "sell" ? " sell" : ""); if (!account) { b.textContent = "Connect wallet"; b.disabled = false; return; } const amt = amountIn(); b.disabled = amt <= 0n; b.textContent = amt <= 0n ? "Enter an amount" : `${side === "buy" ? "Buy" : "Sell"} ${cur?.symbol || ""}`; }
$("go").addEventListener("click", async () => { if (!account) { await connect().catch((e) => toast(esc(e?.message || "Could not connect"))); return; } trade(cur, side, amountIn()).catch(() => {}); });
async function send(tx) { const gas = await pub.estimateGas({ account, ...tx }).then((g) => (g * 13n) / 10n).catch(() => 600000n); const hash = await eth().request({ method: "eth_sendTransaction", params: [{ from: account, to: tx.to, data: tx.data, value: tx.value ? "0x" + tx.value.toString(16) : undefined, gas: "0x" + gas.toString(16) }] }); return hash; }
async function trade(t, s, amt) {
  if (!t || amt <= 0n) return; const p = poolArg(t); if (!p) { toast("This pool can't be traded here yet."); return; }
  const go = $("go"); go.disabled = true; go.textContent = "Confirm in wallet…";
  try {
    await ensureChain();
    const q = lastQuote ?? (await quote(t, s === "buy", amt)); const minOut = q ? (q * BigInt(10000 - C.slippageBps)) / 10000n : 0n; const dl = BigInt(Math.floor(Date.now() / 1000) + 600);
    let hash;
    if (s === "buy") hash = await send({ to: C.router, data: encodeFunctionData({ abi: ROUTER_ABI, functionName: "buy", args: [p, minOut, dl] }), value: amt });
    else {
      const allow = await pub.readContract({ address: p.token, abi: ERC20, functionName: "allowance", args: [account, C.router] });
      if (allow < amt) { go.textContent = "Approve in wallet…"; const ah = await send({ to: p.token, data: encodeFunctionData({ abi: ERC20, functionName: "approve", args: [C.router, (1n << 256n) - 1n] }) }); go.textContent = "Approving…"; await pub.waitForTransactionReceipt({ hash: ah, timeout: 120000 }); go.textContent = "Confirm in wallet…"; }
      hash = await send({ to: C.router, data: encodeFunctionData({ abi: ROUTER_ABI, functionName: "sell", args: [p, amt, minOut, dl] }) });
    }
    go.textContent = "Sending…"; toast(C.explorer ? `Sent · <a href="${C.explorer}/tx/${hash}" target="_blank" rel="noopener">view</a>` : "Sent · waiting for confirmation…", 8000);
    const r = await pub.waitForTransactionReceipt({ hash, timeout: 120000 });
    if (r.status !== "success") throw new Error("Trade failed on chain. Nothing was spent except gas.");
    toast(`${s === "buy" ? "Bought" : "Sold"} ${t.symbol} ✓` + (C.explorer ? ` · <a href="${C.explorer}/tx/${hash}" target="_blank" rel="noopener">view</a>` : ""), 8000);
    $("amt").value = ""; $("out").textContent = "—"; refreshBal(); setTimeout(refresh, 4000);
  } catch (e) {
    const m = String(e?.shortMessage || e?.message || e); toast(/rejected|denied|cancel/i.test(m) ? "Cancelled." : /insufficient funds/i.test(m) ? "Not enough HYPE for this trade and gas." : /slippage|minOut|TooLittle/i.test(m) ? "Price moved. Try again." : esc(m.split("\n")[0].slice(0, 140)));
  } finally { go.disabled = false; updateGo(); }
}
// one-tap buy from a list row
document.addEventListener("click", async (e) => {
  const q = e.target.closest("[data-qb]"); if (q) { e.stopPropagation(); const t = byAddr.get(q.dataset.qb.toLowerCase()); if (!t) return; if (!account && !(await connect().catch(() => null))) return; cur = t; side = "buy"; lastQuote = null; q.textContent = "…"; try { await trade(t, "buy", parseUnits(C.quickBuy, 18)); } finally { q.innerHTML = qbHTML(t).replace(/^<button[^>]*>|<\/button>$/g, ""); } return; }
  const c = e.target.closest("[data-coin]"); if (c) { location.hash = `coin=${c.dataset.coin}`; return; }
  const p = e.target.closest("[data-pad]"); if (p) { location.hash = `pad=${encodeURIComponent(p.dataset.pad)}`; }
});

/* ---------- routing + refresh ---------- */
function route() {
  const h = location.hash.slice(1); const [k, v] = h.split("="); const view = k === "pad" ? "pad" : k === "coin" ? "coin" : k === "coins" ? "coins" : "home";
  ["home", "pad", "coin", "coins"].forEach((id) => ($(id).hidden = id !== view));
  document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("on", a.dataset.nav === view || (a.dataset.nav === "home" && view === "pad")));
  if (view === "pad") { curPad = decodeURIComponent(v || ""); shown = 25; renderPad(); }
  else if (view === "coins") { cShown = 50; renderCoins(); }
  else if (view === "coin") { const t = byAddr.get((v || "").toLowerCase()); if (!t) { if (tokens.length) location.hash = ""; return; } cur = t; renderCoin(); }
  else renderHome();
  $("hits").hidden = true; $("q").value = ""; window.scrollTo(0, 0);
}
async function refresh() { try { await Promise.all([loadHype(), loadTokens()]); } catch (e) { if (!tokens.length) $("pads").innerHTML = `<div class="empty">Can't reach the data right now. Retrying…</div>`; return; }
  if (!$("home").hidden) renderHome(); else if (!$("pad").hidden) renderPad(); else if (!$("coins").hidden) renderCoins(); else if (cur) { cur = byAddr.get(cur.address.toLowerCase()) || cur; $("c-price").textContent = price((cur.price_hype || 0) * hypeUsd); $("c-chg").innerHTML = pct(cur.change24) + ` <span style="color:var(--dim)">today</span>`; $("s-mc").textContent = usd(mcUsd(cur)); $("s-vol").textContent = usd(volUsd(cur)); } }
$("xlink").href = C.x; $("yr").textContent = new Date().getFullYear();
addEventListener("hashchange", route);
refresh().then(route); setInterval(refresh, 20000);
// coin page: live trades every 8s
setInterval(() => { if (cur && !$("coin").hidden) rest(`ely_trades?select=at,side,hype,amount,price_hype,trader,tx&token=eq.${cur.address}&order=at.desc&limit=400`).then((r) => { trades = r; renderTrades(); drawChart(); }).catch(() => {}); }, 5000);
