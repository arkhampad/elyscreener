// ElyScreener: Elysium’s live screener. Data: public read-only tables. Swaps: one router, every pool.
import { createPublicClient, http, fallback, encodeFunctionData, decodeErrorResult, decodeFunctionResult, parseAbi, formatUnits, parseUnits, getAddress } from "/viem.js";
import { createChart, CrosshairMode, ColorType } from "/lw.js";
import { forceSimulation, forceManyBody, forceCollide, forceCenter, forceLink } from "/d3f.js";
import { keccak256, encodeAbiParameters, encodePacked } from "/v4h.js?v=2";
import { mountMascot } from "/askai.js?v=17";
import { shareTrending, sharePad } from "/share.js?v=20";
/* holder-movers state lives at the top: the page can open on that tab before the rest of the file has run */
let hWin = 15, hPad = "", hPrev = new Map(), hTimer = 0, hSince = null;
let hMostPrev = new Map();

// which chain the visitor picked (Elysium by default): the same site, another chain's data and settings
const CHAINS = window.ES.chains || {};
let CHAIN_ID = "elysium"; try { const q = new URLSearchParams(location.search).get("chain"); const v = q || localStorage.getItem("es-chain"); if (v && CHAINS[v]) { CHAIN_ID = v; if (q) localStorage.setItem("es-chain", v); } } catch {}
const C = { ...window.ES, ...(CHAIN_ID === "elysium" ? {} : CHAINS[CHAIN_ID]) };
C.name = C.name || "Elysium";
const SYM = C.symbol || "HYPE"; const PFX = C.prefix || "ely_";
/* dollar chains (Robinhood): sasa's contracts trade and launch in USDC, so the pay token is USDC, not the chain's coin */
const DOL0 = C.dollar || null; // the chain's dollar token: sasa coins are paid for with it; every other coin on the chain is paid for with the native coin through ArkhamRouter (C.arkRouter)
const sasaOf = (h) => { h = String(h || "").toLowerCase(); return (C.sasa || []).find((x) => x.hook.toLowerCase() === h) || null; };
const isDol = (t) => !!DOL0 && !!sasaOf(t?.hooks);
const SOLN = !!C.solana; const dolD = (t) => (isDol(t) ? DOL0.decimals : SOLN ? 9 : 18), paySym = (t) => (isDol(t) ? DOL0.symbol : SYM);
const routerOf = (t) => (t?.venue === "fourmeme" ? C.fourMeme?.manager || "" : t?.venue === "curve" ? C.curveRouter || "" : isDol(t) ? C.router : DOL0 ? C.arkRouter || "" : C.router);
const $ = (id) => document.getElementById(id);
// data functions that only exist for Elysium are refused on other chains (every caller already handles a failed read)
const REST_ANY = /^rpc\/es_(chat_|promos|order_)/;
const rest = (p) => { if (PFX !== "ely_") { if (p.startsWith("ely_")) p = "rh/" + PFX + p.slice(4); else if (!REST_ANY.test(p)) return Promise.reject(new Error("not on this chain")); } return restRaw(p); };
// features that run only on Elysium (their data and contracts live there) are not shown on the other chains
if (PFX !== "ely_") { const st = document.createElement("style"); st.textContent = '[data-nav="auto"],[data-autotrade],a.dl[href="#auto"],a.dl[href="#smart"],#htabs [data-t="smart"],#htabs [data-t="devs"],#htabs [data-t="buybacks"],#hpf [data-t="smart"]{display:none!important}'; document.head.appendChild(st); }
const restRaw = (p) => fetch(`${C.api}/${p}`).then((r) => (r.ok ? r.json() : r.text().then((t) => Promise.reject(new Error(`${r.status} ${t.slice(0, 140)}`)))));

/* ---------- formatting ---------- */
const usd = (n) => (n == null || !isFinite(n) ? "—" : n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}K` : `$${n.toFixed(n < 1 ? 2 : 0)}`);
const num = (n) => (n == null ? "—" : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)}K` : Math.round(n).toLocaleString("en-US"));
const price = (p) => { if (p == null || !isFinite(p) || p <= 0) return "—"; if (p >= 1) return `$${p.toFixed(p >= 100 ? 2 : 4)}`; return `$${p.toFixed(Math.min(18, Math.max(4, 3 - Math.floor(Math.log10(p)))))}`; }; /* small prices in plain decimals, never 5.4e-7 */
const pct = (v) => (v == null || !isFinite(v) ? `<span class="m" style="color:var(--dim)">—</span>` : `<span class="m ${v >= 0 ? "up" : "dn"}">${v >= 0 ? "+" : "−"}${Math.abs(v) >= 1000 ? Math.round(Math.abs(v)) : Math.abs(v).toFixed(1)}%</span>`);
const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");
const ago = (iso) => { const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000); return s < 60 ? `${Math.floor(s)}s` : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`; };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const imgUrl = (u) => (!u ? "" : u.startsWith("ipfs://") ? `https://ipfs.io/ipfs/${u.slice(7)}` : u);
const avatar = (t, cls = "av") => { const u = imgUrl(t.image); const ini = esc((t.symbol || "?").slice(0, 2).toUpperCase()); return `<span class="${cls}" style="background:${hue(t.symbol)}">${u ? `<img src="${esc(u)}" alt="" loading="lazy" onerror="this.remove()">` : ""}${u ? "" : ini}</span>`; };
const hue = (s) => { let h = 0; for (const c of String(s || "")) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 70% 70%)`; };
/* Robinhood stock tokens: shown as their own "Stocks" group. A token counts only if its contract code matches the real stock token's (see verifyStocks) */
const STOCK = new Set(); const STOCKSYM = new Set(["TSLA", "AAPL", "NVDA", "AMZN", "MSFT", "GOOGL", "META", "MSTR", "SPY", "QCOM", "COIN", "SPCX", "QQQ"]);
try { const c = JSON.parse(localStorage.getItem("es-stk") || "{}"); for (const a of c.ok || []) STOCK.add(a); for (const s of c.sym || []) STOCKSYM.add(s); } catch {}
const isStock = (t) => STOCK.has(String(t?.address || "").toLowerCase());
const stkB = (t) => (isStock(t) ? `<i class="stk" title="Official Robinhood stock token">Official</i>` : C.stockRef && STOCKSYM.has(String(t?.symbol || "").toUpperCase()) ? `<i class="stk bad" title="Same ticker as a Robinhood stock token, but not the real one">Not the stock token</i>` : "");
const padInfo = (name) => C.pads[name] || { color: hue(name), site: "" };
const padName = (t) => (isStock(t) ? "Stocks" : t.launchpad || "Other");
const toast = (html, ms = 6000) => { const el = $("toast"); el.innerHTML = html; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), ms); };

/* ---------- theme + menu ---------- */
function toggleTheme() { const cur = document.documentElement.getAttribute("data-theme") === "light" ? "dark" : "light"; document.documentElement.setAttribute("data-theme", cur); try { localStorage.setItem("es-theme", cur); } catch {} if (chart) { chart.remove(); chart = null; chartKey = ""; drawChart(); } bmDraw(); }
$("theme").addEventListener("click", toggleTheme); $("theme2").addEventListener("click", () => { toggleTheme(); openDrawer(false); });
const drawer = $("drawer"); const openDrawer = (o) => { drawer.hidden = !o; document.body.style.overflow = o ? "hidden" : ""; };
$("menu-btn").addEventListener("click", () => openDrawer(true)); $("drawer-x").addEventListener("click", () => openDrawer(false)); $("drawer-bg").addEventListener("click", () => openDrawer(false));
drawer.addEventListener("click", (e) => { if (e.target.closest("a")) openDrawer(false); });

/** Auto-scrolling strip: items are rendered twice; drifts right→left, pauses on hover, draggable with mouse/finger. */
function marquee(el, html, speed = 0.4) {
  const inner = el.firstElementChild; if (inner.dataset.html !== html) { inner.innerHTML = html + html; inner.dataset.html = html; }
  const st = el._m || (el._m = { x: 0, drag: false, px: 0, moved: 0, paused: false, raf: 0, speed });
  st.speed = speed;
  if (!st.raf) {
    const tick = () => { const half = inner.scrollWidth / 2; if (!st.drag && !st.paused && half > 0) { st.x -= st.speed; if (st.x <= -half) st.x += half; if (st.x > 0) st.x -= half; } inner.style.transform = `translate3d(${st.x}px,0,0)`; st.raf = requestAnimationFrame(tick); };
    st.raf = requestAnimationFrame(tick);
    el.addEventListener("mouseenter", () => (st.paused = true)); el.addEventListener("mouseleave", () => (st.paused = false));
    el.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && e.button !== 0) return; st.drag = true; st.px = e.clientX; st.moved = 0; el.classList.add("drag"); });
    window.addEventListener("pointermove", (e) => { if (!st.drag) return; const dx = e.clientX - st.px; st.px = e.clientX; st.x += dx; st.moved += Math.abs(dx); const half = inner.scrollWidth / 2; if (st.x <= -half) st.x += half; if (st.x > 0) st.x -= half; });
    const up = () => { if (!st.drag) return; st.drag = false; el.classList.remove("drag"); setTimeout(() => (st.moved = 0), 80); };
    window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    el.addEventListener("click", (e) => { if (st.moved > 6) { e.stopPropagation(); e.preventDefault(); } }, true);
  }
}

/* ---------- data ---------- */
let tokens = [], byAddr = new Map(), hypeUsd = 0, copySet = new Set();
/* coins just launched here: kept until the index has them, so the coin page opens at once (and after a reload) */
const PENDING = new Map(); try { for (const t of JSON.parse(localStorage.getItem("es_pending") || "[]")) if (Date.now() - Date.parse(t.created_at) < 3600e3) PENDING.set(t.address.toLowerCase(), t); } catch {}
const mergePending = () => { for (const [k, t] of PENDING) { if (byAddr.has(k)) { const r = byAddr.get(k); if (r.price_hype != null || r.mcap_hype != null) { PENDING.delete(k); continue; } } else { byAddr.set(k, t); tokens.unshift(t); } } try { localStorage.setItem("es_pending", JSON.stringify([...PENDING.values()])); } catch {} };
/**
 * Nov 6: some pads launch thousands of coins a day that nobody ever trades. Like Dexscreener, a coin older
 * than 2 hours with no trades in 24h and at most 2 holders (its creator and its pool) is left out of the
 * lists, the "New today" / "Coins" numbers and the launchpad counts.
 */
const QUIET_AFTER = 2 * 3600e3;
/* coins listed from outside (Base: Uniswap, Aerodrome) have no holder count here: they are judged by their market and volume only */
const EXT = (t) => !!t && (t.mkt || (C.extPads || []).includes(t.launchpad));
const quiet = (t) => !!t.created_at && Date.now() - Date.parse(t.created_at) > QUIET_AFTER && ((t.buys24 || 0) + (t.sells24 || 0)) === 0 && (EXT(t) || (t.holders || 0) <= 2);
async function loadHype() {
  try { const r = await rest("ely_meta?select=v&k=eq.hype_usd&limit=1"); const v = r?.[0]?.v; hypeUsd = typeof v === "number" ? v : Number(v?.usd ?? v?.price ?? v) || hypeUsd; } catch {}
  const he = $("hype"); if (he) he.textContent = hypeUsd ? `$${hypeUsd >= 1 ? hypeUsd.toFixed(2) : hypeUsd.toFixed(3)}` : "—";
}
let TOT = new Map(), totAll = 0, totActive = 0;
async function loadTotals() {
  try { const r = await rest("rpc/es_pad_totals"); const m = new Map(); let a = 0, b = 0; for (const x of r) { m.set(x.launchpad, x); a += x.total; b += x.active; } if (m.size) { TOT = m; totAll = a; totActive = b; } } catch {}
}
/* 24h mini charts: hourly last prices per coin (server cache, refreshed every 10 min) */
const SPK = new Map(); let spkAt = 0;
async function loadSpark() {
  if (Date.now() - spkAt < 240e3) return; spkAt = Date.now();
  try { const r = await rest("rpc/es_spark"); const nowH = Math.floor(Date.now() / 3600e3);
    for (const x of r) { const pts = x.pts || []; const a = []; let j = 0, last = null;
      for (let h = nowH - 24; h <= nowH; h++) { while (j < pts.length && pts[j][0] <= h) { last = pts[j][1]; j++; } a.push(last); }
      const first = a.find((v) => v != null); SPK.set(x.token.toLowerCase(), a.map((v) => (v == null ? first : v))); }
  } catch { spkAt = 0; }
}
const spark = (t) => { const a = SPK.get(t.address.toLowerCase()); if (!a || a.length < 3) return ""; const mn = Math.min(...a), mx = Math.max(...a), w = 44, h = 14; const up = a[a.length - 1] >= a[0];
  const d = a.map((v, i) => `${i ? "L" : "M"}${(i / (a.length - 1) * w).toFixed(1)} ${(mx === mn ? h / 2 : h - 1 - ((v - mn) / (mx - mn)) * (h - 2)).toFixed(1)}`).join("");
  return `<svg class="spk" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path d="${d}" fill="none" stroke="${up ? "var(--up)" : "var(--dn)"}" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"/></svg>`; };
async function loadTokens() {
  const cols = "address,name,symbol,decimals,supply,uri,image,launchpad,venue,pool,manager,whype,token_is0,fee,tick_spacing,hooks,creator,created_at,price_hype,mcap_hype,mcap_usd,vol24_hype,buys24,sells24,change24,holders,top10_pct,last_trade_at";
  // first 4 pages at once instead of one after another; more only if the 4th page is full
  const pg = (o) => rest(`ely_tokens?select=${cols}&order=vol24_hype.desc,address.asc&limit=1000&offset=${o}`);
  const first = await Promise.all([0, 1000, 2000, 3000].map((o) => pg(o).catch((e) => (o === 0 ? Promise.reject(e) : []))));
  let rows = first.flat(), off = 4000;
  if (first[3].length === 1000) for (let i = 0; i < 4; i++) { const page = await pg(off); rows = rows.concat(page); if (page.length < 1000) break; off += 1000; }
  if (C.sasa) for (const t of rows) if (!t.launchpad && sasaOf(t.hooks)) t.launchpad = "sasa";
  const all = rows.filter((t) => t.symbol && t.symbol !== "?" && !hookDenied(t.hooks) && !((t.mcap_usd ?? 0) > 5e10 || (t.change24 ?? 0) > 1e6 || (t.price_hype ?? 0) > 1e6));
  // lists and counts skip quiet coins (see quiet()); a coin page or an address search still finds them
  const copies = copycats(all);
  copySet = copies;
  tokens = all.filter((t) => (!quiet(t) || pinned(t)) && !copies.has(t.address.toLowerCase()));
  byAddr = new Map(all.map((t) => [t.address.toLowerCase(), t]));
  for (const st of QS.values()) for (const t of st.rows) if (!byAddr.has(t.address.toLowerCase())) byAddr.set(t.address.toLowerCase(), t);
  if (PFX !== "ely_") tokens = tokens.filter((t) => !(EXT(t) && MK_SKIP.test(String(t.symbol || ""))));
  mergePending(); mergeMarket(); loadMarket();
  verifyStocks(all).then((ch) => { if (ch && $("home") && !$("home").hidden) renderHome(); }).catch(() => {});
}

/* ---------- Market coins: the busiest coins on this chain from any DEX or launchpad (Uniswap, Aerodrome, PancakeSwap, Pons, ...), read straight from GeckoTerminal in the browser (every visitor uses their own request limit) ---------- */
{ const st = document.createElement("style"); st.textContent = "body.mkc #c-grade,body.mkc .st>div:nth-child(n+4),body.mkc #ctabs,body.mkc .cview,body.mkc:not(.agg) #swap .sg2,body.mkc:not(.agg) #swap .pay,body.mkc:not(.agg) #quick,body.mkc:not(.agg) #swap .get,body.mkc:not(.agg) #note,body.mkc #cbar .s{display:none!important}body.mkc #live{display:none}"; document.head.appendChild(st); }
const GT_NETS = { base_: ["base"], bnb_: ["bsc"], rh_: ["robinhood-chain", "robinhood", "robinhood-mainnet"], arb_: ["arbitrum"], mon_: ["monad"], arc_: ["arc"], hyp_: ["hyperevm"], sol_: ["solana"], eth_: ["eth"], pol_: ["polygon_pos"], op_: ["optimism"], avax_: ["avax"], linea_: ["linea"], sonic_: ["sonic"], bera_: ["berachain"], uni_: ["unichain"] };
const GT_DEX = (id) => { const d = String(id || "").toLowerCase(); return /pancake/.test(d) ? "PancakeSwap" : /aerodrome/.test(d) ? "Aerodrome" : /uniswap-v4|uniswap_v4/.test(d) ? "Uniswap v4" : /uniswap/.test(d) ? "Uniswap v3" : /pons/.test(d) ? "Pons" : /four/.test(d) ? "Four.Meme" : d ? d.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Other"; };
/* market data (GeckoTerminal) comes through our own doorway first, shared and cached for every visitor; if it is not there, straight from the browser */
const GT_H = { accept: "application/json;version=20230302" };
const GT_SB = "https://yvdudswzmdziwnfurwir.supabase.co/functions/v1/gt/";
async function gtGet(path) { let st = null; try { const r = await fetch(GT_SB + path); if (r.ok) { if (r.headers.get("x-stale") === "1" && Number(r.headers.get("x-age") || 0) > 90) st = r; else return r; } } catch {} try { const r = await fetch("/api/gt/" + path, { headers: GT_H }); if (r.ok) { /* our shared door is throttled and only has an old copy: ask GeckoTerminal straight from this visitor's own connection first, keep the old copy as the fallback */ if (r.headers.get("x-stale") === "1" && Number(r.headers.get("x-age") || 0) > 90) { st = r; } else return r; } } catch {} try { const d = await fetch("https://api.geckoterminal.com/api/v2/" + path, { headers: GT_H }); if (d.ok || !st) return d; } catch { if (!st) throw new Error("gt"); } return st; }
const MK_NATQ = { arb_: /^W?ETH$/i, mon_: /^W?MON$/i, arc_: /^USDC$/i, hyp_: /^W?HYPE$/i, sol_: /^W?SOL$/i, eth_: /^W?ETH$/i, pol_: /^W?(POL|MATIC)$/i, op_: /^W?ETH$/i, avax_: /^W?AVAX$/i, linea_: /^W?ETH$/i, sonic_: /^W?S$/i, bera_: /^W?BERA$/i, uni_: /^W?ETH$/i }; /* the chain coin as the other side of a pool: its dollar price is read from those pools */
const MK_SKIP = /^(W?ETH|W?BNB|W?MON|WHYPE|EURC|WSOL|JITOSOL|MSOL|BSOL|JUPSOL|INF|PYUSD|USDS|W?POL|WMATIC|W?AVAX|W?S|W?BERA|SAVAX|WEETH|RSETH|EZETH|SFRXETH|RETH|USDC|USDT|USDG|DAI|BUSD|FDUSD|USD1|WBTC|CBBTC|BTCB|CBETH|WSTETH|WEETH|STETH)$|USD/i;
/* famous coins: a coin everybody knows (on any chain) goes first in Trending, as long as the market is real (a copy with the same ticker has no real market cap or liquidity) */
const MJ_WRAP = /^(WBTC|CBBTC|BTCB|TBTC)$/i;
const MAJOR_RE = /^(WBTC|CBBTC|BTCB|TBTC|CAKE|XRP|DOGE|ADA|LINK|UNI|AAVE|SHIB|PEPE|TON|TRX|AVAX|DOT|LTC|ATOM|NEAR|INJ|FIL|FLOKI|BONK|WIF|JUP|RAY|JTO|PYTH|TRUMP|POPCAT|RENDER|HNT|ARB|OP|CRV|LDO|MKR|SNX|COMP|SUSHI|GMX|PENDLE|ENA|ONDO|FET|IMX|AERO|VIRTUAL|BRETT|DEGEN|MORPHO|XVS|TWT|SFP|BAKE|CHZ|SAND|MANA|GALA|AXS|APE|GRT|1INCH|ZRO|STG|WLD|SEI|POL|MATIC|HYPE|PURR|CRO|ZEC|BNB|SOL|ETH|STETH|WSTETH|CBETH|JITOSOL|MSOL|AI16Z|FARTCOIN|GOAT|PENGU|MOODENG|ORCA|W|KMNO|DRIFT|MEW|BOME|MYRO|SAMO|WEN|KAITO|S|BERA|MON|GRASS|IO|TNSR|MNDE|LAYER|ME|PNUT|ACT|CHILLGUY|GIGA|RETARDIO|SPX|MOG|TOSHI|HIGHER|ZORA|CLANKER|USUAL|EIGEN|ETHFI|REZ|ALT|MANTA|STRK|ZK|BLUR|LQTY|RPL|FXS|CVX|YFI|BAL|DYDX|ENS|ANKR|BAT|ZRX|KNC|SUSHI|CTSI|TUSD)$/i;
const isMajor = (t) => !!t && t.mkt && MAJOR_RE.test(String(t.symbol || "")) && (mcUsd(t) || 0) >= 30e6 && (t.liq || 0) >= 200000 ? 1 : 0;
const num0 = (v) => (v == null || v === "" || !isFinite(Number(v)) ? null : Number(v)); const mkSupply = (mc, px) => (mc > 0 && px > 0 ? (BigInt(Math.max(1, Math.round(mc / px))) * 10n ** 18n).toString() : null);
let MK = [], mkNet = null, mkAt = 0, mkBusy = false, mkTry = 0, MKNAT = 0; /* the chain coin's dollar price, read from the market list: chains without our own price feed (Arbitrum, Monad) use it */
try { const c = JSON.parse(localStorage.getItem("es-mk3:" + PFX) || "null"); if (c && Date.now() - c.at < 6 * 3600e3 && Array.isArray(c.l) && c.l.length >= 6) { MK = c.l; mkNet = c.net; mkAt = c.at; MKNAT = c.nat || 0; } } catch {}
/* $ELYS (our own coin on Solana) is always in the Solana lists, even before GeckoTerminal indexes it: it trades through Jupiter like every Solana coin */
window.__es = () => ({ PFX, n: tokens.length, has: byAddr.has("3wjjyngqt6aspq38cwer3w1agkfircjpbzvhekvrxbyj"), pin: PIN_FIRST.size });
const ELYS_CA = "3wJJyngqt6ASpQ38cwER3w1AGkFiRcjpbzvhEKvRXByj";
function addElys() { if (PFX !== "sol_" || byAddr.has(ELYS_CA.toLowerCase())) return; const t = { address: ELYS_CA, name: "ElyScreener", symbol: "ELYS", decimals: 6, image: "https://elyscreener.com/assets/icon-512.png", launchpad: "Polana", venue: "market", pool: "", mkt: true, weak: false, mkQ: false, qaddr: "", mkNet: "solana", liq: 0, pc: { m5: 0, h1: 0, h6: 0 }, supply: 1e9, vol_usd: 0, mcap_usd: null, price_hype: 0, change24: 0, holders: 0, created_at: new Date().toISOString() }; byAddr.set(ELYS_CA.toLowerCase(), t); tokens.push(t); }
function mergeMarket() {
  addElys();
  if (!MK.length) return;
  for (const m of MK) { const a = m.address.toLowerCase(); const have = byAddr.get(a); if (have) { if (have.mkt) continue; if (!(have.vol24_hype > 0) && !(have.holders > 0)) Object.assign(have, { change24: have.change24 ?? m.change24 }); continue; } byAddr.set(a, m); tokens.push(m); }
}
/* the market lists are fetched on a slow schedule by our own database and kept there: every visitor reads that copy, so GeckoTerminal never limits the page */
async function mkStored(path) { try { const a = await rest("ely_meta?select=v,updated_at&k=eq." + encodeURIComponent(path)); const x = Array.isArray(a) ? a[0] : null; if (!x || !x.v || !Array.isArray(x.v.data)) return null; if (Date.now() - Date.parse(x.updated_at) > 8 * 3600e3) return null; return new Response(JSON.stringify(x.v), { status: 200 }); } catch { return null; } }
async function loadMarket() {
  if (PFX === "ely_" || mkBusy || Date.now() - mkAt < 300e3) return; const nets = mkNet ? [mkNet] : GT_NETS[PFX]; if (!nets) return; mkBusy = true;
  try {
    for (const net of nets) {
      const rows = new Map(); const nats = []; let ok = false;
      const GP = []; for (const sort of ["h24_volume_usd_desc", "h24_tx_count_desc"]) for (let p = 1; p <= 10; p++) GP.push(`networks/${net}/pools?page=${p}&include=base_token,quote_token&sort=${sort}`);
      GP.push(`networks/${net}/trending_pools?include=base_token,quote_token&duration=24h`, `networks/${net}/trending_pools?page=2&include=base_token,quote_token&duration=24h`, `networks/${net}/trending_pools?page=3&include=base_token,quote_token&duration=24h`, `networks/${net}/new_pools?page=1&include=base_token,quote_token`, `networks/${net}/new_pools?page=2&include=base_token,quote_token`);
      const fin = () => { if (!(ok && rows.size)) return false; MK = [...rows.values()]; if (MK.filter((x) => !x.weak).length >= 15) MK = MK.filter((x) => !x.weak); mkNet = net; mkAt = Date.now(); if (rows.size < 6) mkAt -= 240e3; mkTry = 0; if (nats.length >= 2) { nats.sort((x, y) => x - y); MKNAT = nats[nats.length >> 1]; /* the data source quotes some chains' prices in another coin (Polygon in ETH): the price in the chain coin is worked out from the dollar price */ if (MK_NATQ[PFX] && MKNAT > 0) for (const r of rows.values()) if (r.px_usd > 0) r.price_hype = r.px_usd / MKNAT; if (MK_NATQ[PFX] || !hypeUsd) { hypeUsd = MKNAT; const he = $("hype"); if (he) he.textContent = `$${hypeUsd >= 1 ? hypeUsd.toFixed(2) : hypeUsd.toFixed(3)}`; } } try { localStorage.setItem("es-mk3:" + PFX, JSON.stringify({ at: mkAt, net, l: MK, nat: MKNAT })); } catch {} mergeMarket(); try { if (!$("home").hidden) renderHome(); const hh = location.hash.slice(1); if (hh.startsWith("coin=")) { const ca = hh.slice(5).toLowerCase(); if (byAddr.has(ca) && !(cur && String(cur.address).toLowerCase() === ca)) route(); } } catch {} return true; };
      let gi = 0, early = false; const exh = new Set();
      const PFm = new Map(); const pf = (g) => { if (!PFm.has(g)) PFm.set(g, (async () => { let st = false; try { let r = await mkStored(g); if (r) st = true; if (!r) r = await gtGet(g); if (r.status === 429) { await new Promise((z) => setTimeout(z, 2600)); r = await gtGet(g); } if (!r.ok) return { bad: r.status }; return { j: await r.json(), st }; } catch { return { err: 1 }; } })()); return PFm.get(g); };
      for (let k = 0; k < 6 && k < GP.length; k++) pf(GP[k]);
      for (const gp of GP) { gi++;
        if (!early && ((gi >= 4 && rows.size >= 6) || (gi >= 6 && rows.size >= 3))) { early = true; fin(); }
        const pm = /page=(\d+)&include=base_token,quote_token&sort=(\w+)/.exec(gp); if (pm && +pm[1] > 1 && exh.has(pm[2])) continue;
        /* the pages are fetched a few at a time, ahead of the loop, instead of one after the other (the list used to take ~17s to finish) */
        if (gi + 5 < GP.length) pf(GP[gi + 5]);
        let j, st = false; { const R = await pf(gp); if (R.bad) { if (R.bad === 404) break; continue; } if (R.err) continue; j = R.j; st = R.st; }
        ok = true; { const pm2 = /page=\d+&include=base_token,quote_token&sort=(\w+)/.exec(gp); if (pm2 && (j.data || []).length < 20) exh.add(pm2[1]); } const toks = new Map(); for (const x of j.included || []) if (x.type === "token") toks.set(x.id, x.attributes || {});
        for (const d0 of j.data || []) for (const Q of [0, 1]) {
          /* a pool of a coin against a stablecoin or the chain coin is often listed with the stablecoin first: then the coin is the other side of the pool, and it is read from there */
          let d = d0; if (Q) { const ob = toks.get(d0.relationships?.base_token?.data?.id)?.symbol; if (!ob || !MK_SKIP.test(ob) || MJ_WRAP.test(ob)) continue; const q = d0.relationships?.quote_token, qa = d0.attributes || {}, qt = toks.get(q?.data?.id) || {}; if (!q?.data) continue; d = { ...d0, relationships: { ...d0.relationships, base_token: q, quote_token: d0.relationships.base_token }, attributes: { ...qa, base_token_price_usd: qa.quote_token_price_usd, quote_token_price_usd: qa.base_token_price_usd, base_token_price_native_currency: qa.quote_token_price_native_currency, price_change_percentage: {}, market_cap_usd: qt.market_cap_usd || qt.fdv_usd || null, fdv_usd: qt.fdv_usd || null, transactions: { h24: { buys: qa.transactions?.h24?.sells, sells: qa.transactions?.h24?.buys } } } }; }
          const a = d.attributes || {}, bt = d.relationships?.base_token?.data?.id; if (!bt) continue; const SOLC = PFX === "sol_"; const raw = bt.slice(bt.lastIndexOf("_") + 1); const addr = SOLC ? raw : raw.toLowerCase(); if (SOLC ? !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addr) : !/^0x[0-9a-f]{40}$/.test(addr)) continue;
          const t = toks.get(bt) || {}; const sym = String(t.symbol || "").trim();
          if (!Q) { const re = MK_NATQ[PFX], lq = Number(a.reserve_in_usd) || 0; if (re && lq >= 20000) { const qid = d.relationships?.quote_token?.data?.id, qs = String(toks.get(qid)?.symbol || ""), qu = Number(a.quote_token_price_usd), bu = Number(a.base_token_price_usd); const WS = "So11111111111111111111111111111111111111112"; if (SOLC ? (qid && qid.endsWith(WS) && qu > 0) : (re.test(qs) && qu > 0)) nats.push(qu); else if (SOLC ? (addr === WS && bu > 0) : (re.test(sym) && bu > 0)) nats.push(bu); } }
          if (!sym || (MK_SKIP.test(sym) && !MJ_WRAP.test(sym)) || (SOLC && addr === "So11111111111111111111111111111111111111112")) continue;
          const liq = Number(a.reserve_in_usd) || 0, vol = Number(a.volume_usd?.h24) || 0; const mcv = Number(a.market_cap_usd) || Number(a.fdv_usd) || 0, strong = liq >= 10000 && vol >= 500 && mcv >= 100000; /* real coins: a market cap of at least $100K, liquidity in the pool and trades in the last day; small chains also get smaller coins ($30K+) until the list has enough */ /* Solana: coins still on their launch curve show no pool liquidity but trade heavily; keep the busy ones (they used to be dropped, which is why so few Solana coins showed) */ const thin = SOLC && !strong && liq < 5000 && vol >= 100000 && mcv >= 50000 && ((Number(a.transactions?.h24?.buys) || 0) + (Number(a.transactions?.h24?.sells) || 0)) >= 500; if (!strong && !thin && !(liq >= 5000 && vol >= 200 && mcv >= 30000)) continue;
          const cur = rows.get(addr); if (cur && (cur.vol_usd > vol || (cur.vol_usd === vol && cur.liq >= liq))) continue;
          const tx = a.transactions?.h24 || {}; const mc = Number(a.market_cap_usd) || Number(a.fdv_usd) || null;
          rows.set(addr, { address: addr, name: String(t.name || sym).slice(0, 60), symbol: sym.slice(0, 18), decimals: 18, image: typeof t.image_url === "string" && t.image_url.startsWith("https://") ? t.image_url : null, launchpad: GT_DEX(d.relationships?.dex?.data?.id), venue: "market", pool: SOLC ? String(a.address || "") : String(a.address || "").toLowerCase(), mkt: true, weak: !strong && !thin, mkQ: !!Q, qaddr: (() => { const q = String(d.relationships?.quote_token?.data?.id || ""); const a = q.slice(q.lastIndexOf("_") + 1).toLowerCase(); return /^0x[0-9a-f]{40}$/.test(a) ? a : ""; })(), mkNet: net, liq, pc: { m5: num0(a.price_change_percentage?.m5), h1: num0(a.price_change_percentage?.h1), h6: num0(a.price_change_percentage?.h6) }, supply: mkSupply(mc, Number(a.base_token_price_usd)), vol_usd: vol, mcap_usd: mc, price_hype: Number(a.base_token_price_native_currency) || 0, px_usd: Number(a.base_token_price_usd) || 0, change24: a.price_change_percentage?.h24 != null ? Number(a.price_change_percentage.h24) : null, buys24: Number(tx.buys) || 0, sells24: Number(tx.sells) || 0, holders: 0, creator: null, created_at: a.pool_created_at || null, last_trade_at: new Date().toISOString() });
        }
      }
      if (fin()) break;
    }
  } catch {}
  mkBusy = false;
  if (Date.now() - mkAt > 280e3 && mkTry++ < 4) setTimeout(() => { mkAt = 0; loadMarket(); }, 15000);
}

/* Market coins: chart candles and trades come from GeckoTerminal, drawn by our own chart and lists (same look, same theme as every other coin) */
const MKO = new Map(); let mkTrAt = 0;
/* a coin whose chart and trades come from GeckoTerminal: market coins, and coins from other DEXs that we list from our own database (their stored swaps can stop days before today) */
const gtOn = (t) => !!t && (t.mkt || (PFX !== "ely_" && EXT(t) && t.launchpad !== "ElyScreener" && !!(t.mkNet || mkNet || GT_NETS[PFX]?.[0]) && !!t.pool));
const mkBase = (t) => `networks/${t.mkNet || mkNet || GT_NETS[PFX][0]}/pools/${t.pool}`;
/* carry the last candle forward to now, so a chart with no recent trades still reaches today (like every other coin) */
/* every coin's chart reaches "now" at the coin's current price, even when its last stored trade is old */
const fillNow = (cs) => mkFill(cs);
const mkFill = (cs) => { if (!cs.length) return cs; const b = tf * 60, now = Math.floor(Date.now() / 1000 / b) * b; let last = cs[cs.length - 1], n = 0; const out = cs.slice(); for (let tm = last.time + b; tm <= now && n < 120; tm += b, n++) out.push({ time: tm, open: last.close, high: last.close, low: last.close, close: last.close, v: 0 }); /* a long quiet stretch is shortened (the chart still ends at today's price) so the real trades stay readable */ { const lt = out[out.length - 1]; if (lt.time < now) out.push({ time: now, open: last.close, high: last.close, low: last.close, close: last.close, v: 0 }); } return out; };
/* GeckoTerminal sometimes returns a single bad wick (25x the price for one candle) that flattens the whole chart: cut wicks that are wildly outside the coin's normal range */
const mkClean = (l) => { if (l.length < 4) return l; const cl = l.map((x) => x[4]).filter((v) => v > 0).sort((a, b) => a - b); const med = cl[cl.length >> 1] || 0; if (!med) return l; return l.map((x) => { const top = Math.max(x[1], x[4]), bot = Math.min(x[1], x[4]); let hi = x[2], lo = x[3]; if (hi > med * 5 && hi > top * 3) hi = top; if (lo < med / 5 && lo * 3 < bot) lo = bot; return [x[0], x[1], hi, lo, x[4], x[5]]; }); };
const mkCs = () => { const k = cmul(); return mkClean(MKO.get(`${cur.pool}:${tf}`) || []).map((x) => ({ time: x[0], open: x[1] * k, high: x[2] * k, low: x[3] * k, close: x[4] * k, v: x[5] || 0 })); };
const mktCs = () => mkFill(mkCs());
const mkTfParts = (tf) => (tf >= 240 ? ["hour", 4] : tf >= 60 ? ["hour", 1] : ["minute", tf]);
async function fetchMktOhlcv(t, tfv, tries = 3) {
  const key = `${t.pool}:${tfv}`; const have = MKO.get(key); if (have && have.ok && Date.now() - have.at < 28e3) return have; if (have && have.busy) return have;
  const slot = have || []; slot.busy = true; MKO.set(key, slot);
  try { const sk = "es-mko:" + key; if (!have) { try { const c = JSON.parse(sessionStorage.getItem(sk) || "null"); if (c && Date.now() - c.at < 600e3 && c.l?.length) { for (const r of c.l) slot.push(r); slot.at = c.at; if (cur === t && tfv === tf) drawChart(); } } catch {} }
    const [unit, agg] = mkTfParts(tfv);
    for (let a = 0; a < tries; a++) {
      try { const r = await gtGet(`${mkBase(t)}/ohlcv/${unit}?aggregate=${agg}&limit=200&currency=usd${t.mkQ ? "&token=quote" : ""}`);
        if (r.status === 429 || r.status >= 500) { await new Promise((x) => setTimeout(x, 2500 * (a + 1))); continue; }
        if (!r.ok) break; const j = await r.json(); const l = (j?.data?.attributes?.ohlcv_list || []).slice().sort((x, y) => x[0] - y[0]);
        slot.length = 0; for (const x of l) slot.push(x); slot.at = Date.now(); slot.ok = true; try { sessionStorage.setItem(sk, JSON.stringify({ at: slot.at, l })); } catch {} break; } catch { await new Promise((x) => setTimeout(x, 1500)); }
    }
  } finally { slot.busy = false; if (!slot.at) slot.at = Date.now() - 80e3; }
  if (cur === t && tfv === tf) drawChart();
  return slot;
}
async function loadMktOhlcv() {
  const t = cur; if (!gtOn(t)) return; await fetchMktOhlcv(t, tf);
  // then the other timeframes quietly, one at a time, so switching is instant
  if (!t.mkPreBusy && cur === t && !t.mkPreDone) { t.mkPreBusy = true; for (const o of []) { if (o === tf || cur !== t) continue; await new Promise((x) => setTimeout(x, 2200)); if (cur !== t) break; await fetchMktOhlcv(t, o, 1); } t.mkPreBusy = false; if (cur === t) t.mkPreDone = true; }
}
async function loadMktTrades(t) {
  if (!gtOn(t) || Date.now() - mkTrAt < 15e3) return; mkTrAt = Date.now();
  try { const r = await gtGet(`${mkBase(t)}/trades`); if (!r.ok) return; const j = await r.json(); if (cur !== t) return; const px = hypeUsd || 1;
    trades = (j.data || []).map((d) => { const a = d.attributes || {}, buy = (a.kind === "buy") !== !!t.mkQ, pu = Number(buy ? a.price_to_in_usd : a.price_from_in_usd), vu = Number(a.volume_in_usd) || Number(a.from_token_amount) * Number(a.price_from_in_usd) || Number(a.to_token_amount) * Number(a.price_to_in_usd) || 0; return { at: a.block_timestamp, side: buy ? "buy" : "sell", trader: a.tx_from_address || "", tx: a.tx_hash, hype: vu / px, amount: 0, price_hype: pu > 0 ? pu / px : 0 }; }).filter((x) => x.at);
    { const nw = (j.data || [])[0]?.attributes; if (nw) { const bu = (nw.kind === "buy") !== !!t.mkQ, px0 = Number(bu ? nw.price_to_in_usd : nw.price_from_in_usd); const sl = MKO.get(`${t.pool}:${tf}`); if (px0 > 0 && sl && sl.length) { const lr = sl[sl.length - 1]; if (lr && lr[4] > 0 && px0 / lr[4] < 3 && px0 / lr[4] > 0.33) { lr[4] = px0; if (px0 > lr[2]) lr[2] = px0; if (px0 < lr[3]) lr[3] = px0; } } } }
    renderTrades(); if (cur === t) drawChart(); } catch {}
}
setInterval(() => { const c = cur; if (gtOn(c) && !document.hidden && !$("coin").hidden) { loadMktTrades(c); loadMktOhlcv(); } }, 15000);
const mkLink = (t) => `https://www.geckoterminal.com/${t.mkNet}/pools/${t.pool}`;
/* every real Robinhood stock token runs the same contract code as the reference token, a copy with the same name and ticker does not: told apart on-chain, checked once per token and remembered */
async function verifyStocks(all) {
  if (!C.stockRef) return false;
  let c = {}; try { c = JSON.parse(localStorage.getItem("es-stk") || "{}"); } catch {}
  const ok = new Set(c.ok || []), no = new Set(c.no || []);
  const todo = all.filter((t) => /robinhood token$/i.test(t.name || "")).map((t) => t.address.toLowerCase()).filter((a) => !ok.has(a) && !no.has(a)).slice(0, 250);
  if (!todo.length) return false;
  const code = async (list) => { const r = await fetch(C.rpcs[0], { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(list.map((a, i) => ({ jsonrpc: "2.0", id: i, method: "eth_getCode", params: [a, "latest"] }))) }); const j = await r.json(); if (!Array.isArray(j)) throw new Error("rpc"); const o = []; for (const x of j) o[x.id] = x.result || null; return o; };
  let changed = false;
  for (let i = 0; i < todo.length; i += 40) {
    const chunk = todo.slice(i, i + 40);
    let res; try { res = await code([C.stockRef, ...chunk]); } catch { break; }
    const ref = res[0]; if (!ref || ref === "0x") break;
    chunk.forEach((a, k) => { const v = res[k + 1]; if (v == null) return; if (v === ref) { ok.add(a); STOCK.add(a); changed = true; const t = byAddr.get(a); if (t?.symbol) STOCKSYM.add(String(t.symbol).toUpperCase()); } else no.add(a); });
  }
  try { localStorage.setItem("es-stk", JSON.stringify({ ok: [...ok], no: [...no], sym: [...STOCKSYM] })); } catch {}
  return changed;
}
/* instant first paint: the last list this browser saw is shown at once, then replaced by fresh data */
const CK = "es_cache_v2_" + PFX;
function saveCache() { try { localStorage.setItem(CK, JSON.stringify({ at: Date.now(), hype: hypeUsd, tokens: [...tokens.slice(0, 1500), ...tokens.slice(1500).filter(pinned)], safe: [...SAFE.values()].slice(0, 4000) })); } catch {} }
function loadCache() {
  try {
    const c = JSON.parse(localStorage.getItem(CK) || "null"); if (!c || Date.now() - c.at > 6 * 3600e3 || !c.tokens?.length) return false;
    hypeUsd = (MK_NATQ[PFX] && MKNAT) || c.hype || MKNAT || 0; tokens = c.tokens; byAddr = new Map(tokens.map((t) => [t.address.toLowerCase(), t]));
    for (const r of c.safe || []) SAFE.set(r.token, r);
    const he = $("hype"); if (he && hypeUsd) he.textContent = `$${hypeUsd >= 1 ? hypeUsd.toFixed(2) : hypeUsd.toFixed(3)}`;
    return true;
  } catch { return false; }
}
const volUsd = (t) => (t.mkt ? t.vol_usd || 0 : (t.vol24_hype || 0) * hypeUsd);
/* Trending: real interest only. A coin needs a real market cap, real holders and a volume that makes sense for its size (a few-thousand-dollar coin with half a million in volume is wash trading). Ranked by volume, with the volume capped at 20x market cap and nudged by how many holders it has. Boosted coins keep their paid spot. */
/* coins from other DEXs on Base / BNB / Robinhood were not launched here, so their holders are not scanned (holders = 0): that means "unknown", not "nobody holds it" */
const UNS = (t) => PFX !== "ely_" && !((t.holders || 0) > 0);
const trendOk = (t) => { if (boostRank(t) > 0 || pinned(t)) return true; const mc = mcUsd(t) || 0, v = volUsd(t); return mc >= (PFX === "ely_" ? 10000 : 100000) && (EXT(t) || UNS(t) || (t.holders || 0) >= 100) && v <= 50 * mc; };
/* Trending list: the real-interest rules first; on the other chains, when that leaves fewer than 10 coins, the busiest remaining coins fill it up so the first screen is never empty */
const trendList = (arr, noMajor) => { let a = arr.filter((t) => (pinned(t) || !junk(t)) && trendOk(t)).sort((x, y) => boostRank(y) - boostRank(x) || (noMajor ? 0 : isMajor(y) - isMajor(x)) || trendScore(y) - trendScore(x)); if (PFX !== "ely_" && a.length < 10) { const have = new Set(a.map((t) => t.address)); a = a.concat(arr.filter((t) => !have.has(t.address) && !junk(t) && volUsd(t) > 0 && (mcUsd(t) || 0) >= 100000 && volUsd(t) <= 50 * (mcUsd(t) || 1)).sort((x, y) => cvol(y) - cvol(x))).slice(0, Math.max(10, a.length)); } return a; };
const trendScore = (t) => { const mc = mcUsd(t) || 0; return Math.min(volUsd(t), 20 * mc) * (EXT(t) || UNS(t) ? 1 : 0.5 + Math.min(t.holders || 0, 1000) / 2000); };
const mcUsd = (t) => t.mcap_usd ?? (t.mcap_hype != null ? t.mcap_hype * hypeUsd : null);
/* volume that counts toward launchpad and site totals: capped at 20x the coin's market cap, and ignored for coins under $1K. One bot-pumped coin can otherwise show billions and flatten every other pad. */
const cvol = (t) => { const mc = mcUsd(t) || 0; return mc >= 1000 ? Math.min(volUsd(t), 20 * mc) : 0; };
/* a market coin's created_at is its newest pool, not the coin: a coin worth over $50M is not new just because it got a fresh pool */
const isNew = (t) => t.created_at && Date.now() - Date.parse(t.created_at) < 86400e3 && !(t.mkt && (mcUsd(t) || 0) > 5e7);
/* safety grade: 0-100 from what we can see on-chain. x = { bots, devPct, devSold } when known (coin page). */
function safety(t, x = {}) {
  let sc = 100; const why = [];
  const top = t.top10_pct; if (top != null) { if (top > 60) { sc -= 30; why.push(`top 10 hold ${top.toFixed(0)}%`); } else if (top > 40) { sc -= 15; why.push(`top 10 hold ${top.toFixed(0)}%`); } }
  const h = t.holders || 0; if (EXT(t) || UNS(t)) {} else if (h < 15) { sc -= 20; why.push(`${h} holders`); } else if (h < 50) { sc -= 8; }
  const b = t.buys24 || 0, sl = t.sells24 || 0; if (sl > 20 && sl > b * 2) { sc -= 12; why.push("heavy selling"); }
  if (t.change24 != null && t.change24 < -70) { sc -= 10; why.push("down 70%+"); }
  if (t.venue === "cl") { sc -= 5; }
  if (x.bots != null) { if (x.bots >= 25) { sc -= 25; why.push(`${x.bots.toFixed(0)}% in bot clusters`); } else if (x.bots >= 10) { sc -= 10; why.push(`${x.bots.toFixed(0)}% in bot clusters`); } }
  if (x.devPct != null) { if (x.devPct > 20) { sc -= 20; why.push(`creator holds ${x.devPct.toFixed(0)}%`); } else if (x.devPct > 8) { sc -= 8; } }
  if (x.devSold) { sc -= 15; why.push("creator sold"); }
  if (x.serial) { sc -= 20; why.push("creator's earlier coins died"); }
  sc = Math.max(0, Math.min(100, sc)); const g = sc >= 80 ? "A" : sc >= 60 ? "B" : sc >= 40 ? "C" : "D";
  return { score: sc, grade: g, why };
}
const SAFE = new Map(); let safeAt = 0;
async function loadSafety() {
  if (Date.now() - safeAt < 300e3) return; safeAt = Date.now();
  try {
    const pages = await Promise.all([0, 1000, 2000, 3000, 4000].map((o) => rest(`rpc/es_safety?limit=1000&offset=${o}`).catch(() => [])));
    for (const page of pages) for (const r of page) SAFE.set(r.token, r);
  } catch {}
}
/* one label everywhere: the 5-minute server score when we have it, else the live estimate */
function safe(t, x) { const c = SAFE.get(t.address.toLowerCase()); if (c) return { score: c.score, why: c.why || [], c }; const g = safety(t, x); return { score: g.score, why: g.why }; }
const lab = (sc) => (sc >= 80 ? ["safe", "✓ Safe"] : sc >= 50 ? ["caution", "⚠ Caution"] : ["risky", "✕ Risky"]);
const safeChip = (t, x) => { const g = safe(t, x); const [k, txt] = lab(g.score); return `<span class="sf sf-${k}" data-why="${esc(`${txt.slice(2)} · ${g.score}/100${g.why.length ? " · " + g.why.join(", ") : " · nothing alarming on-chain"}`)}">${txt}</span>`; };
const ringAv = (t) => avatar(t);
const gradeChip = safeChip;
const sfOk = (t) => { const sc = safe(t).score; return (!fSafe || sc >= 80) && (!fNoRisky || sc >= 50); };
let fSafe = false, fNoRisky = false; let wantSide = null;
function pads() {
  const m = new Map();
  for (const t of tokens) {
    const n = padName(t); const p = m.get(n) || { name: n, coins: 0, vol: 0, tx: 0, holders: 0, today: 0, top: null };
    p.coins++; p.vol += cvol(t); p.tx += (t.buys24 || 0) + (t.sells24 || 0); p.holders += t.holders || 0; if (isNew(t)) p.today++;
    if (!p.top || volUsd(t) > volUsd(p.top)) p.top = t;
    m.set(n, p);
  }
  for (const p of m.values()) { p.active = p.coins; const x = TOT.get(p.name); if (x && x.total > p.coins) p.coins = x.total; }
  for (const [n, x] of TOT) if (!m.has(n)) m.set(n, { name: n, coins: x.total, active: 0, vol: 0, tx: 0, holders: 0, today: 0, top: null });
  // real launchpads first, by volume; coins that no listed pad launched go last
  return [...m.values()].sort((a, b) => (a.name === "Other") - (b.name === "Other") || padRank(b.name) - padRank(a.name) || b.vol - a.vol || b.coins - a.coins);
}

/* ---------- home ---------- */
let homeTab = "trend", homePad = "All", hShown = 40;
const chgPill = (ch) => (ch == null ? `<span class="pill z">—</span>` : `<span class="pill${ch < 0 ? " dn" : ""}">${ch >= 0 ? "+" : "−"}${Math.abs(ch) >= 1000 ? Math.round(Math.abs(ch)).toLocaleString("en-US") : Math.abs(ch).toFixed(1)}%</span>`);
const mtag = (t) => { if (typeof hSort === "undefined" || !hSort.k) return ""; if (hSort.k === "holders") { const d = hmove(t); return `<em class="mt">👥 ${num(t.holders)}${d ? ` <u class="${d > 0 ? "up" : "dn"}">${d > 0 ? "+" : ""}${d}</u>` : ""}</em>`; } if (hSort.k === "vol") return `<em class="mt">Vol ${usd(volUsd(t))}</em>`; return ""; };
const hrow = (t, i) => `<div class="hrow" style="--pc:${padInfo(padName(t)).color}" data-coin="${t.address}" role="button" tabindex="0"><span class="rk">${i + 1}</span><span class="cn">${avatar(t)}<span class="nm"><span class="t"><b>${esc(t.symbol)}</b>${vfB(t)}${stkB(t)}<i class="pt">${esc(padName(t))}</i>${mtag(t)}${boostB(t)}${bbB(t)}${isNew(t) ? `<em class="nw">NEW</em>` : ""}</span><span class="s">${safeChip(t)}${favBtn(t)}${bellBtn(t)}<span class="sx"> ${num(t.holders)} holders</span><span class="sv"> · ${usd(volUsd(t))} vol</span></span></span></span><span class="c-mc"><b>${usd(mcUsd(t))}</b><small>${price((t.price_hype || 0) * hypeUsd)}</small></span><span class="c-ch">${pct(t.change24)}</span><span class="c-v">${usd(volUsd(t))}</span><span class="c-h">${num(t.holders)}</span><span class="c-t">${t.top10_pct != null && t.top10_pct <= 100 ? t.top10_pct.toFixed(0) + "%" : "—"}</span><span class="c-px">${price((t.price_hype || 0) * hypeUsd)}</span>${chgPill(t.change24)}${qbHTML(t)}</div>`;
function homeBase() { return tokens.filter((t) => (homePad === "All" || padName(t) === homePad) && (sfOk(t) || pinned(t))); }
/* sort the home list by MC / 24h / Volume / Holders: tap once = high to low, again = low to high, again = off. ElyAI stays pinned first. */
let hSort = { k: null, dir: -1 };
const SORTKEY = { mc: (t) => mcUsd(t), ch: (t) => t.change24, vol: (t) => volUsd(t), holders: (t) => t.holders };
let hMoves = new Map(), hMovesAt = 0;
const hmove = (t) => hMoves.get((t.address || "").toLowerCase()) || 0;
const srt = (arr) => { if (!hSort.k) return arr; const hm = hSort.k === "holders" && hMoves.size; const f = hm ? hmove : SORTKEY[hSort.k], nul = hSort.dir === -1 ? -1e18 : 1e18; let r = arr; if (hSort.dir === 1 && (hSort.k === "vol" || hSort.k === "mc")) r = arr.filter((t) => volUsd(t) > 0); return [...r].sort((x, y) => pinned(y) - pinned(x) || hSort.dir * ((f(x) ?? nul) - (f(y) ?? nul))); };
async function loadHMoves() { if (hSort.k !== "holders" || Date.now() - hMovesAt < 10000) return; hMovesAt = Date.now(); try { const r = await rest("rpc/es_holder_moves?p_minutes=60"); if (Array.isArray(r)) { hMoves = new Map(r.map((x) => [(x.token || "").toLowerCase(), x.delta])); homeList(); } } catch {} }
setInterval(() => { if (!document.hidden) loadHMoves(); }, 15000);
function sortUI() { document.querySelectorAll("[data-sort]").forEach((b) => { const on = b.dataset.sort === hSort.k && (!b.dataset.dir || (b.dataset.dir === "up") === (hSort.dir === -1)); b.classList.toggle("on", on); const ar = b.querySelector(".ar"); if (ar) ar.textContent = b.dataset.sort === hSort.k ? (hSort.dir === -1 ? "↓" : "↑") : ""; }); document.querySelectorAll(".sg").forEach((g) => g.classList.toggle("on", !!g.querySelector("button.on"))); }
document.addEventListener("click", (e) => { const b = e.target.closest("[data-sort]"); if (!b) return; const k = b.dataset.sort;
  if (b.dataset.dir) { const d = b.dataset.dir === "up" ? -1 : 1; hSort = hSort.k === k && hSort.dir === d ? { k: null, dir: -1 } : { k, dir: d }; }
  else if (hSort.k !== k) hSort = { k, dir: -1 }; else if (hSort.dir === -1) hSort.dir = 1; else hSort = { k: null, dir: -1 };
  hShown = 40; hMovesAt = 0; sortUI(); homeList(); loadHMoves(); });
function homeList() {
  const base = homeBase(); let out = "";
  const list = (arr) => { arr = srt(arr); const a = arr.slice(0, hShown); $("hmore").hidden = arr.length <= hShown; return a.map(hrow).join("") || `<div class="empty">${homePad !== "All" ? `No coins to show for ${esc(homePad)} yet.` : "Nothing here yet."}</div>`; };
  if (homeTab === "fav") { const f = [...base].filter((t) => FAV.has(t.address.toLowerCase())).sort((a, b) => volUsd(b) - volUsd(a)); out = f.length ? list(f) : `<div class="empty">No favorites yet. Tap the ☆ next to any coin and it shows up here, on this phone.</div>`; if (!f.length) $("hmore").hidden = true; }
  else if (homeTab === "trend") out = list(trendList([...base]));
  else if (homeTab === "fresh") out = list([...base].filter((t) => t.created_at).sort(sorters.new));
  else if (homeTab === "gainers") out = list([...base].filter((t) => volUsd(t) > 50 && !junk(t)).sort(sorters.gain));
  else if (homeTab === "losers") out = list([...base].filter((t) => volUsd(t) > 50 && t.change24 != null && !junk(t)).sort((a, b) => a.change24 - b.change24));
  else { $("hmore").hidden = true; const f = (rows) => rows.filter((w) => { const t = w.token && byAddr.get(w.token.toLowerCase()); return t && (homePad === "All" || padName(t) === homePad) && sfOk(t); });
    if (homeTab === "smart") out = f(smartBuys).map(smRow).join("") || (smartErr ? `<div class="empty err">${esc(smartErr)}</div>` : `<div class="empty">No smart-money buys in the last 24h.</div>`);
    else if (homeTab === "whales") out = f(whales).map((w) => { const t = byAddr.get(w.token.toLowerCase()); return `<div class="wrow" data-coin="${t.address}">${avatar(t)}<span style="min-width:0"><span class="t">${esc(t.symbol)}<i>${esc(padName(t))}</i></span><span class="s"><a href="#wallet=${w.trader}">${short(w.trader)}</a></span></span><span class="a"><b>${usd(w.hype * hypeUsd)}</b><span>${w.hype.toFixed(2)} ${SYM}</span></span><span class="tm">${ago(w.at)}</span></div>`; }).join("") || `<div class="empty">No big buys in the last 24h.</div>`;
    else if (homeTab === "devs") out = f(devSells).map(devRow).join("") || `<div class="empty">No creator sells in the last 24h.</div>`;
    else if (homeTab === "buybacks") out = bbList(f); }
  $("hlist").innerHTML = out; $("thead").hidden = !["trend", "fav", "fresh", "gainers", "losers"].includes(homeTab); $("hlist").classList.toggle("feed2", $("thead").hidden);
}
const brow = (t, right, sub) => `<div class="br" data-coin="${t.address}">${avatar(t)}<b>${esc(t.symbol)}</b><small>${sub}</small><em>${right}</em></div>`;
function renderBoards() {
  const base = homeBase().filter((t) => !junk(t));
  const top = (PFX === "ely_" ? [...base].filter(trendOk).sort((a, b) => pinned(b) - pinned(a) || trendScore(b) - trendScore(a)) : trendList([...base], true)).slice(0, 5);
  const agg = new Map(); for (const w of smartBuys) { const t = w.token && byAddr.get(w.token.toLowerCase()); if (!t || !base.includes(t)) continue; const g = agg.get(t) || { t, ws: new Set(), h: 0 }; g.ws.add(w.trader); g.h += w.hype || 0; agg.set(t, g); }
  const sm = [...agg.values()].sort((a, b) => b.ws.size - a.ws.size || b.h - a.h).slice(0, 5);
  const hot = [...base].filter(isNew).sort((a, b) => volUsd(b) - volUsd(a)).slice(0, 5);
  const card = (title, tag, rows, empty) => `<div class="bd"><h3>${title}</h3><p class="bcap">${tag}</p>${rows || `<div class="bempty">${empty}</div>`}</div>`;
  $("boards").innerHTML = card("🔥 Most traded", "Ranked by 24h volume", top.map((t) => brow(t, `<small>Vol</small> ${usd(volUsd(t))}`, esc(padName(t)))).join(""), "No trades yet.")
    + card("🧠 Smart money buying", "Smart wallets bought, last 24h", sm.map((g) => brow(g.t, `<span class="up">+${usd(g.h * hypeUsd)}</span>`, `${g.ws.size} wallet${g.ws.size > 1 ? "s" : ""}`)).join(""), smartAt ? "No smart-money buys yet today." : "Loading…")
    + card("✨ Hot new coins", "Launched in the last 24h", hot.map((t) => brow(t, `<small>MC</small> ${usd(mcUsd(t))}`, `${num(t.holders)} holders`)).join(""), "No new coins today yet.");
}
/* boards on phones: swipe by hand only, dots follow */
$("boards").addEventListener("scroll", () => { const el = $("boards"); const i = Math.round(el.scrollLeft / Math.max(1, el.scrollWidth - el.clientWidth) * 2); $("bdots").querySelectorAll("i").forEach((d, j) => d.classList.toggle("on", j === i)); }, { passive: true });
$("bdots").addEventListener("click", (e) => { const d = e.target.closest("i"); if (!d) return; const j = [...$("bdots").children].indexOf(d); const el = $("boards"); el.scrollTo({ left: el.children[j].offsetLeft - el.offsetLeft, behavior: "smooth" }); });
function renderTicker() {
  const top = [...tokens].filter((t) => !junk(t)).sort((a, b) => volUsd(b) - volUsd(a)).slice(0, 14);
  marquee($("tick"), top.map((t) => `<a href="#coin=${t.address}">${avatar(t)}<b>${esc(t.symbol)}</b><span>${usd(mcUsd(t))}</span>${pct(t.change24)}</a>`).join(""), 0.35);
}
function renderHome() {
  renderBanner();
  const ps = pads(); const total = ps.reduce((s, p) => s + p.vol, 0);
  $("k-vol").textContent = usd(total); $("k-vol").dataset.v = total; const txN = tokens.reduce((s, t) => s + (t.buys24 || 0) + (t.sells24 || 0), 0); $("k-tx").textContent = num(txN); $("k-tx").dataset.v = txN; $("k-new").textContent = num(tokens.filter(isNew).length); $("k-coins").textContent = num(totAll || tokens.length);
  loadWhales().then(() => { if (homeTab === "whales") homeList(); }); if (BB.length) { const had = bbBy.size; loadBuybacks().then(() => { if (homeTab === "buybacks" || bbBy.size !== had) homeList(); }); } loadSmart().then(() => { renderBoards(); if (homeTab === "smart" || homeTab === "devs") homeList(); });
  const all = { name: "All", coins: totAll || tokens.length, active: tokens.length };
  $("padside").innerHTML = [all, ...ps].map((p) => `<button class="sp${homePad === p.name ? " on" : ""}" data-padchip="${esc(p.name)}"><span><i style="background:${p.name === "All" ? "var(--ink)" : padInfo(p.name).color}"></i>${esc(p.name)}${padTick(p.name, true)}</span><small>${num(p.coins)}<em>${num(p.active ?? p.coins)} live</em></small></button>`).join("");
  { const sel = homePad !== "All" ? ps.find((p) => p.name === homePad) : null;
    $("padchips").innerHTML = `<div class="chiprow"><button class="chip sfc${fSafe ? " on" : ""}" data-f="safe">✓ Safe</button><button class="chip${homePad === "All" ? " on" : ""}" data-padchip="All">All</button><button class="chip padsel${sel ? " on" : ""}" data-padmenu>${sel ? `<i style="background:${padInfo(sel.name).color}"></i>${esc(sel.name)}` : "Launchpads"}<span class="car">▾</span></button><button class="chip atb" data-autotrade>${boltSvg}Auto Trade</button></div>${homePad !== "All" ? `<div class="padnow"><span>Showing <b>${esc(homePad)}</b> · ${num(homeBase().length)} coins</span><button data-padchip="All">✕ Clear</button></div>` : ""}`; }
  document.querySelectorAll(".sw[data-f]").forEach((b) => b.classList.toggle("on", b.dataset.f === "safe" ? fSafe : fNoRisky));
  renderBoards(); homeList();
}
document.addEventListener("click", (e) => {
  if (e.target.closest(".toast .tx")) { $("toast").hidden = true; return; }
  const sw = e.target.closest("[data-f]"); if (sw && !$("home").hidden) { if (sw.dataset.f === "safe") fSafe = !fSafe; else fNoRisky = !fNoRisky; hShown = 40; renderHome(); return; }
  if (e.target.closest("[data-whclose]")) { closeWh(); return; }
  if (e.target.closest("[data-whales]")) { openWhales(); return; }
  if (e.target.closest("[data-autotrade]")) { location.hash = "auto"; return; }
  if (e.target.closest("[data-padmenu]")) { openPads(); return; }
  if (e.target.closest("[data-padclose]")) { closePads(); return; }
  const pk = e.target.closest("[data-padpick]"); if (pk) { homePad = pk.dataset.padpick; hShown = 40; closePads(); renderHome(); requestAnimationFrame(() => { const h = $("htabs"); if (h) scrollTo({ top: Math.max(0, h.getBoundingClientRect().top + scrollY - 70), behavior: "smooth" }); }); return; }
  const b = e.target.closest("[data-padchip]"); if (b) { homePad = b.dataset.padchip; hShown = 40; renderHome(); }
});
$("htabs").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; homeTab = b.dataset.t; hShown = 40; $("htabs").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); homeList(); if (homeTab === "buybacks" && BB.length) loadBuybacks(true).then(() => { if (homeTab === "buybacks") homeList(); }); });
$("hmore").addEventListener("click", () => { hShown += 40; homeList(); });

/* ---------- pad ---------- */
let curPad = null, sortBy = "vol", shown = 25;
/* pinned: these coins stay first in every list until the date below, ahead of paid boosts */
const ARK_ADDR = "0x17f46686ffc4b6e01d1ec530d07f3705b76bcf1e"; // $ARKHAM: no pin, no tick, no boost (it ranks like any other coin)
const PIN_FIRST = new Set(["3wjjyngqt6aspq38cwer3w1agkfircjpbzvhekvrxbyj"]);
const PIN_UNTIL = Date.parse("2027-12-31T23:59:59Z");
const pinned = (t) => Date.now() < PIN_UNTIL && PIN_FIRST.has((t.address || "").toLowerCase());
/* sponsored launchpad: shown first in the pad lists with a verified tick and an Ad label */
const SPONSOR_PAD = "-none-"; /* ArkhamPad is no longer a sponsored pad (no tick, no Ad label, no first place) */
const OWN_PAD = "ElyScreener";
const sponsored = (name) => name === SPONSOR_PAD || name === OWN_PAD;
const padRank = (name) => (name === OWN_PAD ? 2 : name === SPONSOR_PAD ? 1 : 0);
const sorters = { vol: (a, b) => volUsd(b) - volUsd(a), new: (a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0), mc: (a, b) => (mcUsd(b) || 0) - (mcUsd(a) || 0), holders: (a, b) => (b.holders || 0) - (a.holders || 0), gain: (a, b) => (b.change24 ?? -1e9) - (a.change24 ?? -1e9) };
for (const k of Object.keys(sorters)) { const f = sorters[k]; sorters[k] = (a, b) => pinned(b) - pinned(a) || f(a, b); }
const qbHTML = (t) => `<span class="bs2"><button class="tb buy" data-tr="buy" data-a="${t.address}" ${canTrade(t) ? "" : "disabled"}>Buy</button><button class="tb sell" data-tr="sell" data-a="${t.address}" ${canTrade(t) ? "" : "disabled"}>Sell</button></span>`;
const crow = (t, i, showPad) => `<div class="crow" data-coin="${t.address}" role="button" tabindex="0"><span class="rk">${i + 1}</span>${avatar(t)}
  <span style="min-width:0"><span class="t">${esc(t.symbol)}${isNew(t) ? "<em>NEW</em>" : ""}${showPad ? `<i>${esc(padName(t))}</i>` : ""}</span><span class="s">${gradeChip(t)} <b class="age">${t.created_at ? ago(t.created_at) : "—"}</b> · MC ${usd(mcUsd(t))} · ${num(t.holders)} holders · ${num((t.buys24 || 0) + (t.sells24 || 0))} txns</span></span>
  <span class="pr"><b>${price((t.price_hype || 0) * hypeUsd)}</b>${spark(t)}${pct(t.change24)}</span>${qbHTML(t)}</div>`;
function renderPad() {
  const p = pads().find((x) => x.name === curPad); if (!p) { location.hash = ""; return; }
  const pi = padInfo(p.name); const lg = $("p-lg"); lg.textContent = p.name.slice(0, 2).toUpperCase(); lg.style.background = pi.color;
  $("p-nm").innerHTML = esc(p.name) + padTick(p.name); $("p-sub").textContent = `${num(p.coins)} coins · ${num(p.active ?? p.coins)} active · ${p.today} launched today`;
  const L = []; if (pi.site) L.push([pi.site, "Website ↗"]); if (pi.x) L.push([pi.x, "X ↗"]); if (pi.tg) L.push([pi.tg, "Telegram ↗"]);
  $("p-links").innerHTML = L.map(([h, l]) => `<a href="${esc(h)}" target="_blank" rel="noopener">${l}</a>`).join("") || `<span class="dim" style="font-size:13px">Know this pad's website or X? <a href="${C.x}" target="_blank" rel="noopener" style="color:var(--pink)">Tell us</a>.</span>`;
  $("p-k1").textContent = usd(p.vol); $("p-k2").textContent = num(p.tx); $("p-k3").textContent = num(p.holders); $("p-k4").textContent = p.today;
  const list = tokens.filter((t) => padName(t) === curPad).sort(sorters[sortBy]);
  $("plist").innerHTML = list.slice(0, shown).map((t, i) => crow(t, i, false)).join("") || `<div class="empty">No coins yet.</div>`;
  $("more").hidden = list.length <= shown;
  quietUI("plist", "pqmore", curPad, p.coins - (p.active ?? p.coins), list.length <= shown);
}
$("sort").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; sortBy = b.dataset.s; shown = 25; $("sort").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); renderPad(); });
$("more").addEventListener("click", () => { shown += 25; renderPad(); });

/* ---------- quiet coins: every coin the launchpads made, loaded 100 at a time only when asked ---------- */
const QCOLS = "address,name,symbol,decimals,supply,uri,image,launchpad,venue,pool,manager,whype,token_is0,fee,tick_spacing,hooks,creator,created_at,price_hype,mcap_hype,mcap_usd,vol24_hype,buys24,sells24,change24,holders,top10_pct,last_trade_at";
const QS = new Map(); // key (pad or "*") -> { rows, off, done, busy }
async function quietMore(key, pad) {
  const st = QS.get(key) || { rows: [], off: 0, done: false, busy: false }; QS.set(key, st); if (st.busy || st.done) return st; st.busy = true;
  try {
    const f = pad == null ? "" : pad === "Other" ? "&launchpad=is.null" : `&launchpad=eq.${encodeURIComponent(pad)}`;
    const page = await rest(`ely_tokens?select=${QCOLS}${f}&symbol=not.is.null&order=created_at.desc,address.asc&limit=100&offset=${st.off}`);
    st.off += 100; if (page.length < 100) st.done = true;
    for (const t of page) { if (!t.symbol || t.symbol === "?" || hookDenied(t.hooks) || byAddr.has(t.address.toLowerCase()) && !byAddr.get(t.address.toLowerCase())._q) continue; t._q = 1; byAddr.set(t.address.toLowerCase(), t); st.rows.push(t); }
  } catch { st.done = st.done || false; }
  st.busy = false; return st;
}
function quietUI(listId, btnId, pad, n, activeDone) {
  const host = $(listId); if (!host) return; const key = pad == null ? "*" : pad;
  let box = $(listId + "-q"); if (!box) { box = document.createElement("div"); box.id = listId + "-q"; host.after(box); }
  const st = QS.get(key);
  if (!activeDone || n <= 0) { box.innerHTML = ""; return; }
  const rows = st ? st.rows : [];
  box.innerHTML = (rows.length ? `<div class="qhead">Quiet coins · no trades in 24h</div>` + rows.map((t, i) => crow(t, i, pad == null)).join("") : "") +
    (st && st.done ? "" : `<button class="more" id="${btnId}">${rows.length ? "Show more quiet coins" : `Show ${num(n)} quiet coins`}</button>`);
  const b = $(btnId); if (b) b.onclick = async () => { b.textContent = "Loading…"; await quietMore(key, pad); quietUI(listId, btnId, pad, n, true); };
}

/* ---------- all coins ---------- */
let cSort = "vol", cShown = 50;
function renderCoins() {
  const list = [...tokens].sort(sorters[cSort]);
  $("coins-sub").textContent = `${num(totAll || tokens.length)} coins (${num(tokens.length)} active) · ${pads().filter((p) => p.name !== "Other").length} launchpads · ${usd(tokens.reduce((s, t) => s + cvol(t), 0))} traded today`;
  $("clist").innerHTML = list.slice(0, cShown).map((t, i) => crow(t, i, true)).join("") || `<div class="empty">No coins yet.</div>`;
  $("cmore").hidden = list.length <= cShown;
  quietUI("clist", "cqmore", null, (totAll || tokens.length) - tokens.length, list.length <= cShown);
}
$("csort").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; cSort = b.dataset.s; cShown = 50; $("csort").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); renderCoins(); });
$("cmore").addEventListener("click", () => { cShown += 50; renderCoins(); });

/* ---------- new launches ---------- */
function renderNew() {
  const list = [...tokens].filter((t) => t.created_at).sort(sorters.new).slice(0, 60);
  $("new-sub").textContent = `${tokens.filter(isNew).length} coins launched in the last 24h across every pad`;
  $("newlist").innerHTML = list.map((t, i) => crow(t, i, true)).join("") || `<div class="empty">Nothing yet.</div>`;
}

/* ---------- new pairs ---------- */
let freshH = 1, freshO = "new";
// Every window starts with the same newest coins, so with "newest first" 1h / 6h / 24h looked identical.
// A longer window now sorts by trading (the coins that took off in it), and the order can be picked.
const FRESH_O = { new: "newest first", vol: "most traded first", holders: "most holders first" };
function renderFresh() {
  const since = Date.now() - freshH * 3600e3;
  const list = tokens.filter((t) => t.created_at && Date.parse(t.created_at) > since).sort(sorters[freshO] || sorters.new);
  $("fresh-sub").textContent = `${list.length} new coin${list.length === 1 ? "" : "s"} in the last ${freshH === 1 ? "hour" : freshH === 168 ? "7 days" : freshH + "h"}, every launchpad · ${FRESH_O[freshO]}`;
  $("fsort").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x.dataset.o === freshO));
  $("freshlist").innerHTML = list.slice(0, 120).map((t, i) => `<div class="crow" data-coin="${t.address}" role="button" tabindex="0"><span class="rk">${i + 1}</span>${avatar(t)}
  <span style="min-width:0"><span class="t">${esc(t.symbol)}<i>${esc(padName(t))}</i></span><span class="s">${gradeChip(t)} ${ago(t.created_at)} old · ${num(t.buys24 || 0)} buys · ${num(t.holders)} holders${t.top10_pct != null ? ` · top10 ${t.top10_pct.toFixed(0)}%` : ""}</span></span>
  <span class="pr"><b>${usd(mcUsd(t))}</b>${pct(t.change24)}</span>${qbHTML(t)}</div>`).join("") || `<div class="empty">No new coins in this window yet.</div>`;
}
$("fseg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; freshH = +b.dataset.h; freshO = freshH === 1 ? "new" : "vol"; $("fseg").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); renderFresh(); window.scrollTo({ top: 0, behavior: "smooth" }); });
$("fsort").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; freshO = b.dataset.o; renderFresh(); });

/* ---------- launchpads page + daily history ---------- */
let padDaily = null, padDailyAt = 0, padQ = null, padQAt = 0;
async function loadPadQ() { if (padQ && Date.now() - padQAt < 300e3) return padQ; try { padQ = await rest("rpc/es_pad_quality?p_days=7"); padQAt = Date.now(); } catch { padQ = padQ || []; } return padQ; }
const qOf = (n) => (padQ || []).find((q) => q.launchpad === n);
const qHTML = (q) => !q || !q.launched ? "" : `<span>7d launched <b>${q.launched}</b></span><span>alive after 24h <b>${q.alive_pct == null ? "—" : Math.round(q.alive_pct) + "%"}</b></span><span>creator sold <b>${Math.round(q.dev_sold_pct)}%</b></span><span>median holders <b>${Math.round(q.med_holders)}</b></span>`;
async function loadPadDaily() { if (padDaily && Date.now() - padDailyAt < 300e3) return padDaily; try { padDaily = await rest("rpc/es_pad_daily?p_days=14"); padDailyAt = Date.now(); } catch { padDaily = padDaily || []; } return padDaily; }
function series(pad, key) { const by = new Map(); for (const r of padDaily || []) if (r.launchpad === pad) by.set(r.day, r); const out = []; for (let i = 13; i >= 0; i--) { const d = new Date(Date.now() - i * 86400e3).toISOString().slice(0, 10); const r = by.get(d); out.push({ d, v: r ? (key === "vol_hype" ? r.vol_hype * hypeUsd : r[key]) : 0 }); } return out; }
function bars(cv, data, color) { if (!cv) return; const W = cv.clientWidth || 300, H = cv.clientHeight || 46, dpr = devicePixelRatio || 1; cv.width = W * dpr; cv.height = H * dpr; const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); const max = Math.max(1e-9, ...data.map((x) => x.v)); const n = data.length, gap = 3, bw = (W - gap * (n - 1)) / n; data.forEach((x, i) => { const h = Math.max(x.v > 0 ? 2 : 0, (x.v / max) * (H - 2)); ctx.fillStyle = i === n - 1 ? color : color + "99"; ctx.beginPath(); ctx.roundRect(i * (bw + gap), H - h, bw, h, 2); ctx.fill(); }); }
const ringSvg = (frac, color, txt) => `<svg class="rg" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--line2)" stroke-width="3.6"/><circle cx="18" cy="18" r="15.5" fill="none" stroke="${color}" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="${(Math.max(0.02, Math.min(1, frac)) * 97.4).toFixed(1)} 97.4" transform="rotate(-90 18 18)"/><text x="18" y="21.2" text-anchor="middle">${txt}</text></svg>`;
function renderPads() {
  const ps = pads().filter((p) => p.name !== "Other"); const sorted = [...ps].sort((x, y) => y.vol - x.vol); const raceRank = new Map(sorted.map((p, i) => [p.name, i + 1])); const other = pads().find((p) => p.name === "Other");
  const tot = ps.reduce((s, p) => s + p.vol, 0) || 1;
  $("pads-h1").textContent = `Launchpad race on ${C.name}`;
  $("pads-sub").textContent = `${ps.length} launchpads · ${num(tokens.length)} coins · ${usd(tot)} traded in the last 24h. Tap one for its coins.`;
  // one big donut: each pad's share of the last 24h volume
  let off = 0; const seg = sorted.filter((p) => p.vol > 0).map((p) => { const f = p.vol / tot, d = `<circle cx="18" cy="18" r="13" fill="none" stroke="${padInfo(p.name).color}" stroke-width="6" stroke-dasharray="${Math.max(0, f * 81.7 - 0.6).toFixed(2)} 81.7" stroke-dashoffset="${(-off * 81.7).toFixed(2)}" transform="rotate(-90 18 18)"/>`; off += f; return d; }).join("");
  const leg = sorted.slice(0, 5).map((p) => `<li><i style="background:${padInfo(p.name).color}"></i>${esc(p.name)}<b>${Math.round(p.vol / tot * 100)}%</b></li>`).join("");
  $("padhero").innerHTML = `<svg viewBox="0 0 36 36" class="bigring"><circle cx="18" cy="18" r="13" fill="none" stroke="var(--line2)" stroke-width="6"/>${seg}<text x="18" y="17.4" text-anchor="middle" class="t1">${usd(tot)}</text><text x="18" y="22.6" text-anchor="middle" class="t2">24H</text></svg><ul>${leg}</ul>`;
  $("padgrid").innerHTML = ps.concat(other ? [other] : []).map((p) => { const pi = padInfo(p.name), r = raceRank.get(p.name), share = p.vol / tot;
    return `<button class="padcard mini${sponsored(p.name) ? " spon" : ""}" data-pad="${esc(p.name)}">${ringSvg(p.name === "Other" ? 0.02 : share, pi.color, p.name === "Other" ? "?" : "#" + r)}<span class="nm"><b>${esc(p.name)}${padTick(p.name)}</b><em>${usd(p.vol)}<small> 24h</small></em><span class="sub">${num(p.coins)} coins · ${p.today} new</span></span>${p.name === "Other" ? "" : `<span class="pshare" role="button" tabindex="0" data-padshare="${esc(p.name)}" aria-label="Share">↗</span>`}</button>`; }).join("");
}
async function padChart(name) { loadPadQ().then(() => { if (curPad !== name) return; const h = qHTML(qOf(name)); $("p-q").innerHTML = h; $("p-q").hidden = !h; }); await loadPadDaily(); if (curPad !== name) return; const d = series(name, "vol_hype"); bars($("p-chart"), d, padInfo(name).color); $("p-chart-l").innerHTML = `<span>${d[0].d.slice(5)}</span><span>14-day volume · best day ${usd(Math.max(...d.map((x) => x.v)))}</span><span>today</span>`; }

/* ---------- bot clusters page ---------- */
async function renderBots() {
  let rows = []; try { rows = await rest("rpc/es_bot_clusters?p_hours=24"); } catch {}
  const items = rows.map((r) => { const t = byAddr.get(r.token); if (!t) return ""; return `<div class="wrow" data-coin="${t.address}">${avatar(t)}<span style="min-width:0"><span class="t">${esc(t.symbol)}<i>${esc(padName(t))}</i></span><span class="s">${r.clusters} bundle${r.clusters > 1 ? "s" : ""} · ${r.wallets} wallets · biggest ${r.biggest} in one block</span></span><span class="a"><b>${usd(r.hype * hypeUsd)}</b><span>bundled buys</span></span><span class="tm">${ago(r.last_at)}</span></div>`; }).join("");
  $("botlist").innerHTML = items || `<div class="empty">No same-block bundles in the last 24h.</div>`;
  $("bots-sub").textContent = `${rows.length} coins with same-block bundle buys (3+ wallets in one block) in the last 24h — snipers, bundlers and farm wallets. Biggest first.`;
}

/* ---------- wallet page ---------- */
let wAddr = "", wPos = [], wTr = [], wCr = [], wView = "pos";
async function renderWallet(a) {
  const ok = /^0x[0-9a-f]{40}$/i.test(a || ""); wAddr = ok ? a.toLowerCase() : "";
  $("w-kp").hidden = $("wseg").hidden = !ok; $("w-av").style.background = ok ? hue(wAddr) : "var(--bg3)"; $("w-av").textContent = ok ? wAddr.slice(2, 4).toUpperCase() : "?";
  $("w-title").textContent = ok ? short(wAddr) : "Wallet"; $("w-in").value = "";
  $("w-follow").hidden = !ok; if (ok) followBtnState();
  if (!ok) { $("w-sub").textContent = "Paste any Elysium address to see its coins, trades and profit."; $("wlist").innerHTML = ""; return; }
  $("w-sub").innerHTML = `<span class="m" style="word-break:break-all">${wAddr}</span> · <a href="#" id="w-copy" style="color:var(--pink)">copy</a>${C.explorer ? ` · <a href="${C.explorer}/address/${wAddr}" target="_blank" rel="noopener" style="color:var(--pink)">explorer ↗</a>` : ""}`;
  $("w-copy").addEventListener("click", (e) => { e.preventDefault(); navigator.clipboard?.writeText(wAddr).then(() => toast("Copied", 1500)).catch(() => {}); });
  $("wlist").innerHTML = `<div class="empty">Loading…</div>`;
  const rr = await Promise.allSettled([rest(`rpc/es_wallet?p_wallet=${wAddr}`), rest(`rpc/es_wallet_trades?p_wallet=${wAddr}&p_limit=100`), rest(`rpc/es_dev_history?p_creator=${wAddr}`)]); wPos = rr[0].status === "fulfilled" ? rr[0].value : []; wTr = rr[1].status === "fulfilled" ? rr[1].value : []; wCr = rr[2].status === "fulfilled" ? rr[2].value : [];
  if (wAddr !== (a || "").toLowerCase()) return;
  let bought = 0, sold = 0, held = 0, wins = 0, n = 0;
  for (const r of wPos) { const t = byAddr.get(r.token); const hv = (r.held || 0) * (t?.price_hype || 0); r.pnl = (r.sold_hype || 0) + hv - (r.bought_hype || 0); r.hv = hv; bought += r.bought_hype || 0; sold += r.sold_hype || 0; held += hv; if (t) { n++; if (r.pnl > 0) wins++; } }
  const pnl = sold + held - bought;
  $("w-k1").innerHTML = `<span style="color:${pnl >= 0 ? "var(--up)" : "var(--dn)"}">${pnl >= 0 ? "+" : "−"}${usd(Math.abs(pnl) * hypeUsd)}</span>`; $("w-k2").textContent = usd(bought * hypeUsd); $("w-k3").textContent = usd(sold * hypeUsd); $("w-k4").textContent = n ? `${n} · ${Math.round((wins / n) * 100)}%` : "—";
  let meta = $("w-meta"); if (!meta) { meta = document.createElement("div"); meta.id = "w-meta"; $("w-sub").after(meta); }
  const trN = wPos.reduce((q, r) => q + (r.buys || 0) + (r.sells || 0), 0), lastAt = wPos.reduce((m, r) => (r.last_at && (!m || r.last_at > m) ? r.last_at : m), ""), holdN = wPos.filter((r) => r.held > 0 && byAddr.has(r.token)).length;
  meta.className = "wmeta"; meta.innerHTML = `<span><small>Trades</small><b>${num(trN)}</b></span><span><small>Volume</small><b>${usd((bought + sold) * hypeUsd)}</b></span><span><small>Holding</small><b>${holdN} coins · ${usd(held * hypeUsd)}</b></span><span><small>Last activity</small><b>${lastAt ? ago(lastAt) + " ago" : "—"}</b></span>`;
  renderWalletList();
}
function renderWalletList() {
  if (wView === "pos") {
    const rows = [...wPos].sort((a, b) => ((b.held > 0) - (a.held > 0)) || (a.held > 0 ? b.hv - a.hv : b.pnl - a.pnl)).map((r) => { const t = byAddr.get(r.token); if (!t) return ""; const pc = r.bought_hype > 0 ? (r.pnl / r.bought_hype) * 100 : null; return `<div class="wrow" data-coin="${t.address}">${avatar(t)}<span style="min-width:0"><span class="t">${esc(t.symbol)}<i>${esc(padName(t))}</i></span><span class="s">${r.buys}B / ${r.sells}S${r.held > 0 ? ` · holds ${usd(r.hv * hypeUsd)}` : " · exited"} · in ${usd((r.bought_hype || 0) * hypeUsd)}${r.sold_hype > 0 ? ` · out ${usd(r.sold_hype * hypeUsd)}` : ""} · bought ${ago(r.first_at)} ago · last ${ago(r.last_at)} ago</span></span><span class="a"><b style="color:${r.pnl >= 0 ? "var(--up)" : "var(--dn)"}">${r.pnl >= 0 ? "+" : "−"}${usd(Math.abs(r.pnl) * hypeUsd)}</b><span>${pc == null ? "" : `${pc >= 0 ? "+" : "−"}${Math.abs(pc) >= 1000 ? Math.round(Math.abs(pc)) : Math.abs(pc).toFixed(0)}%`}</span></span><span class="tm"></span></div>`; }).join("");
    $("wlist").innerHTML = rows || `<div class="empty">No trades from this wallet on any tracked coin.</div>`;
  } else if (wView === "cr") {
    $("wlist").innerHTML = wCr.map((r) => { const t = byAddr.get(r.token); const dead = !r.last_trade_at || Date.now() - Date.parse(r.last_trade_at) > 86400e3; return `<div class="wrow" ${t ? `data-coin="${t.address}"` : ""}>${t ? avatar(t) : `<span class="av">?</span>`}<span style="min-width:0"><span class="t">${esc(r.symbol || short(r.token))}<i>${esc(r.launchpad)}</i></span><span class="s">${r.created_at ? ago(r.created_at) + " old" : ""} · ${num(r.holders)} holders · ${dead ? "no trades 24h" : "active"}${r.dev_sold ? " · creator sold" : ""}</span></span><span class="a"><b style="color:var(--fg)">${usd((t ? mcUsd(t) : null) ?? (r.mcap_hype || 0) * hypeUsd)}</b><span>mcap</span></span><span class="tm"></span></div>`; }).join("") || `<div class="empty">This wallet hasn't launched any coins.</div>`;
  } else {
    $("wlist").innerHTML = wTr.map((x) => { const t = byAddr.get(x.token); if (!t) return ""; return `<div class="wrow" data-coin="${t.address}">${avatar(t)}<span style="min-width:0"><span class="t">${esc(t.symbol)}<i>${esc(padName(t))}</i></span><span class="s">${x.side === "buy" ? "Bought" : "Sold"} ${num(x.amount)} ${esc(t.symbol)}</span></span><span class="a"><b style="color:${x.side === "buy" ? "var(--up)" : "var(--dn)"}">${x.side === "buy" ? "+" : "−"}${usd((x.hype || 0) * hypeUsd)}</b><span>${(x.hype || 0).toFixed(3)} ${SYM}</span></span><span class="tm">${ago(x.at)}</span></div>`; }).join("") || `<div class="empty">No trades.</div>`;
  }
}
$("wseg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; wView = b.dataset.s; $("wseg").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); renderWalletList(); });
const goWallet = (v) => { v = v.trim(); if (!v) { toast("Paste a wallet address (0x…) to look it up."); return; } if (!/^0x[0-9a-f]{40}$/i.test(v)) { toast("That doesn't look like a wallet address (0x + 40 characters)."); return; } const h = `wallet=${v.toLowerCase()}`; if (location.hash.slice(1) === h) { renderWallet(v.toLowerCase()); toast("Updated", 1200); } else location.hash = h; };
$("wform").addEventListener("submit", (e) => { e.preventDefault(); goWallet($("w-in").value); });

/* ---------- wallets hub ---------- */
let wTab = "board";
let trSort = "worth", trRows = [], trTotal = 0, trBusy = false;
async function renderTraders(more) {
  const ws = $("wsort"); if (ws) ws.hidden = true;
  let ts = $("tsort"); if (!ts) { ts = document.createElement("div"); ts.id = "tsort"; ts.className = "pnlsort"; $("wlist2").before(ts); ts.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; trSort = b.dataset.s; trRows = []; renderTraders(); }; }
  ts.hidden = false; ts.innerHTML = [["worth", "Total worth"], ["pnl", "PnL"], ["volume", "Volume"], ["trades", "Trades"]].map(([k, l]) => `<button data-s="${k}" class="${trSort === k ? "on" : ""}">${l}</button>`).join("");
  $("wtabs-sub").textContent = trTotal ? `${num(trTotal)} wallets holding or trading Elysium launchpad coins (all-time, refreshed every 10 minutes).` : "Every wallet that traded an Elysium launchpad coin.";
  if (trBusy) return;
  if (!trRows.length || more) { trBusy = true; if (!trRows.length) $("wlist2").innerHTML = `<div class="empty">Loading…</div>`;
    try { const r = await rest(`rpc/es_traders?p_sort=${trSort}&p_limit=50&p_offset=${trRows.length}`); trRows = trRows.concat(r); if (r[0]) trTotal = Number(r[0].total) || trTotal; }
    catch { if (!trRows.length) $("wlist2").innerHTML = `<div class="empty err">Couldn't load traders. Try again in a moment.</div>`; }
    trBusy = false; if (wTab !== "traders") return; $("wtabs-sub").textContent = `${num(trTotal)} wallets holding or trading Elysium launchpad coins (all-time, refreshed every 10 minutes).`; }
  $("wkpi").innerHTML = trTotal ? `<div><span>Wallets tracked</span><b>${num(trTotal)}</b></div>` : "";
  const row = (w, i) => { const ic = (w.top || []).slice(0, 5).map((x) => { const t = byAddr.get(x.t); return t ? avatar(t) : ""; }).join(""); const up = w.pnl >= 0;
    return `<div class="wl" data-wallet="${w.wallet}"><span class="rk${i < 3 ? " r" + (i + 1) : ""}">${i + 1}</span><span class="id" style="background:conic-gradient(from ${parseInt(w.wallet.slice(2, 6), 16) % 360}deg,${hue(w.wallet)},${hue(w.wallet.slice(-6))},${hue(w.wallet)})"></span><span style="min-width:0"><span class="a">${short(w.wallet)}</span><span class="s">${w.tokens} coin${w.tokens === 1 ? "" : "s"} · ${w.buys}B / ${w.sells}S · vol ${usd(w.volume * hypeUsd)}${w.last_at ? " · " + ago(w.last_at) + " ago" : ""}</span>${ic ? `<span class="hold"><span class="hic">${ic}</span></span>` : ""}</span><span class="v"><b>${usd(w.worth * hypeUsd)}</b><small style="color:var(--${up ? "up" : "dn"})">${up ? "+" : "−"}${usd(Math.abs(w.pnl) * hypeUsd)} PnL</small></span></div>`; };
  $("wlist2").innerHTML = trRows.map(row).join("") + (trRows.length < trTotal && trRows.length < 500 ? `<button class="more" id="tr-more">Show more</button>` : "");
  const m = $("tr-more"); if (m) m.onclick = () => renderTraders(true);
}
async function renderWalletsHub() {
  { const ts = $("tsort"); if (ts) ts.hidden = wTab !== "traders"; }
  if (wTab === "traders") { renderTraders(); return; }
  if (wTab === "follow") { renderFollowing(); return; }
  await Promise.all([loadSmart(), loadWhales()]);
  const sub = { board: `The 50 most profitable wallets on Elysium this week (realised + unrealised), every launchpad.`, buys: `What those wallets bought in the last 24h.`, whales: `${whales.length} buys over ${usd(C.whaleUsd || 1000)} in the last 24h.`, devs: `Creators selling their own coin, last 24h.` };
  $("wtabs-sub").textContent = sub[wTab];
  const errBox = smartErr ? `<div class="empty err">${esc(smartErr)}</div>` : "";
  $("wkpi").innerHTML = smartBoard.length ? `<div><span>Top wallet 7d</span><b class="up" style="color:var(--up)">+${usd((smartBoard[0]?.pnl || 0) * hypeUsd)}</b></div><div><span>Smart buys 24h</span><b>${num(smartBuys.length)}</b></div><div><span>Whale buys 24h</span><b>${num(whales.length)}</b></div>` : "";
  if (wTab === "board") await loadHoldings();
  let sb = $("wsort"); if (!sb) { sb = document.createElement("div"); sb.id = "wsort"; sb.className = "pnlsort"; $("wlist2").before(sb); sb.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; bSort = b.dataset.s; renderWalletsHub(); }; }
  sb.hidden = wTab !== "board"; sb.innerHTML = [["pnl", "Profit 7d"], ["worth", "Total worth"], ["vol", "Volume"], ["win", "Win rate"], ["new", "Latest"]].map(([k, l]) => `<button data-s="${k}" class="${bSort === k ? "on" : ""}">${l}</button>`).join("");
  const boardList = [...smartBoard].sort((a, b) => bSort === "worth" ? (WH.get(b.wallet)?.total || 0) - (WH.get(a.wallet)?.total || 0) : bSort === "vol" ? (b.bought || 0) - (a.bought || 0) : bSort === "win" ? (b.winrate || 0) - (a.winrate || 0) : bSort === "new" ? String(b.last_at || "").localeCompare(String(a.last_at || "")) : b.pnl - a.pnl);
  $("wlist2").innerHTML = wTab === "board" ? (boardList.filter((w) => !/^0x0{36}dead$|^0x0{40}$/.test(w.wallet)).map(wl).join("") || errBox || `<div class="empty">Not enough data yet.</div>`)
    : wTab === "buys" ? (smartBuys.map(smRow).join("") || errBox || `<div class="empty">No smart-money buys in the last 24h.</div>`)
    : wTab === "whales" ? (whales.map((w) => { const t = w.token && byAddr.get(w.token.toLowerCase()); if (!t) return ""; return `<div class="wrow" data-coin="${t.address}">${avatar(t)}<span style="min-width:0"><span class="t">${esc(t.symbol)}<i>${esc(padName(t))}</i></span><span class="s"><a href="#wallet=${w.trader}">${short(w.trader)}</a></span></span><span class="a"><b>${usd(w.hype * hypeUsd)}</b><span>${w.hype.toFixed(2)} ${SYM}</span></span><span class="tm">${ago(w.at)}</span></div>`; }).join("") || `<div class="empty">No big buys in the last 24h.</div>`)
    : (devSells.map(devRow).join("") || `<div class="empty">No creator sells in the last 24h.</div>`);
}
$("wtabs").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; wTab = b.dataset.w; $("wtabs").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); renderWalletsHub(); });
$("wform2").addEventListener("submit", (e) => { e.preventDefault(); goWallet($("w-in2").value); });

/* ---------- search ---------- */
$("q").addEventListener("input", () => {
  const q = $("q").value.trim().toLowerCase(); const box = $("hits");
  if (/^0x[0-9a-f]{40}$/.test(q) && !byAddr.has(q)) { box.innerHTML = `<button data-wallet="${q}"><span class="av" style="background:${hue(q)};font-size:10px">${q.slice(2, 4).toUpperCase()}</span><span>Wallet ${short(q)}<small>trades, positions, PnL</small></span></button>`; box.hidden = false; return; }
  if (!q) { box.hidden = true; return; }
  const hits = tokens.filter((t) => t.symbol.toLowerCase().includes(q) || (t.name || "").toLowerCase().includes(q) || t.address.toLowerCase() === q).slice(0, 8);
  box.innerHTML = hits.map((t) => `<button data-coin="${t.address}">${avatar(t)}<span><b>${esc(t.symbol)}</b> <span style="color:var(--dim)">${esc(t.name)}</span></span><small>${esc(padName(t))} · ${usd(volUsd(t))}</small></button>`).join("") || `<button disabled style="color:var(--dim)">Nothing found</button>`;
  box.hidden = false;
});
document.addEventListener("click", (e) => { if (!e.target.closest(".search")) $("hits").hidden = true; });

/* ---------- coin ---------- */
let cur = null, tf = 15, trades = [], side = "buy", tfManual = false;
/* pick the candle size from how much history the coin has, so a new or very busy coin never collapses into one fat candle and a flat line */
function autoTf() { try { if (tfManual || !trades.length) return; const ts = trades.map((x) => Date.parse(x.at)).filter((n) => n > 0); if (!ts.length) return; const span = (Date.now() - Math.min(...ts)) / 60000; const want = [240, 60, 15, 5, 1].find((o) => span / o >= 30) || 1; if (want !== tf) { tf = want; const el = document.getElementById("tf"); if (el) el.querySelectorAll("button").forEach((x) => x.classList.toggle("on", +x.dataset.tf === tf)); chartKey = ""; } } catch {} }
async function renderCoin() {
  const t = cur; if (!t) return; liveFrom = 0n; document.body.classList.toggle("mkc", !!t.mkt); document.body.classList.toggle("agg", !!t.mkt && (!!C.agg || SOLN || v4On(t) || v3On(t)));
  $("c-back").textContent = `← ${padName(t)}`; $("c-back").href = `#pad=${encodeURIComponent(padName(t))}`;
  $("c-av").outerHTML = `<span id="c-av">${avatar(t)}</span>`;
  $("c-sym").innerHTML = `${esc(t.symbol)}${vfB(t)}${stkB(t)} <span id="c-safe"></span>${favBtn(t)}${bellBtn(t)}`; $("cbar").querySelector(".b").textContent = `Buy ${t.symbol}`; $("c-sub").innerHTML = `<span class="m ca-s">${short(t.address)}</span><button type="button" class="cpbtn" data-copy="${t.address}" title="Copy contract address" aria-label="Copy contract address">Copy</button>`;
  $("c-price").textContent = usd(mcUsd(t)); $("c-chg").innerHTML = pct(t.change24) + ` <span style="color:var(--dim)">Price · ${price((t.price_hype || 0) * hypeUsd)}</span>`;
  $("s-mc").textContent = usd(mcUsd(t)); $("s-vol").textContent = usd(volUsd(t)); $("s-tx").textContent = num((t.buys24 || 0) + (t.sells24 || 0));
  $("s-h").textContent = num(t.holders); $("s-bots").textContent = "…"; $("s-sm").textContent = "…"; $("dev-alert").hidden = true; coinX = {}; drawGrade();
  loadSmart().then(() => { if (cur !== t) return; const n = new Set(smartBuys.filter((w) => w.token === t.address.toLowerCase()).map((w) => w.trader)).size; $("s-sm").textContent = n ? `${n} wallet${n > 1 ? "s" : ""}` : "—"; $("s-sm").className = n ? "up" : ""; });
  PFX !== "ely_" ? chainDev(t) : rest(`rpc/es_dev_of?p_coin=${t.address}`).then((r) => { const d = Array.isArray(r) ? r[0] : r; if (!d || cur !== t) return; const al = $("dev-alert"); al.hidden = false; const hp = d.holding_pct ?? 0; const bad = d.sells > 0 && (d.sold_hype > d.bought_hype * 1.5 || hp < 0.5); al.className = "alert" + (bad ? "" : " ok"); coinX.devPct = hp; coinX.devSold = bad; drawGrade(); devHistory(d.creator, t);
    al.innerHTML = `<span>${bad ? "⚠" : "✓"}</span><div><b>Creator holds ${hp.toFixed(2)}%</b> · ${d.sells ? `sold ${d.sold_hype.toFixed(2)} ${SYM} in ${d.sells} sell${d.sells > 1 ? "s" : ""}${d.last_sell ? ", last " + ago(d.last_sell) + " ago" : ""}` : "has not sold"}${d.bought_hype ? ` · bought ${d.bought_hype.toFixed(2)} ${SYM}` : ""} · <span class="m">${short(d.creator)}</span></div>`; }).catch(() => {});
  const links = C.explorer ? [[`${C.explorer}/token/${t.address}`, "Explorer"]] : []; $("c-links").innerHTML = links.map(([h, l]) => `<a href="${h}" target="_blank" rel="noopener">${l}</a>`).join("");
  const pf = PROFILE.get(t.address.toLowerCase()); $("c-about").hidden = !pf?.about; $("c-about").textContent = pf?.about || "";
  if (pf) $("c-links").insertAdjacentHTML("afterbegin", [[pf.website, "Website"], [pf.x, "X"], [pf.telegram, "Telegram"]].filter(([h]) => h).map(([h, l]) => `<a class="mlink" href="${esc(h)}" target="_blank" rel="noopener nofollow">${l} ↗</a>`).join(""));
  const showBB = () => { const g = bbBy.get(t.address.toLowerCase()); if (g && cur === t && !$("c-links").querySelector(".bblink")) $("c-links").insertAdjacentHTML("afterbegin", `<span class="bblink" title="${g.n} buyback${g.n > 1 ? "s" : ""}, last ${ago(g.last)} ago">🔁 ${esc(BBN)} bought back ${usd(g.hype * hypeUsd)}</span>`); };
  if (BB.length) loadBuybacks().then(showBB);
  const rk = trendRank(t);
  $("c-links").insertAdjacentHTML("afterbegin", `<a class="sharelink" href="#" data-share-trend title="Share this coin on X">📣 ${rk <= 50 ? `Share · #${rk} Trending` : "Share on X"}</a>`);
  $("c-links").insertAdjacentHTML("beforeend", `<a class="boostlink" href="#promote=boost:${t.address}">🚀 ${isBoosted(t) ? "Boosted · extend" : "Boost this coin"}</a>${pf ? "" : `<a class="boostlink" href="#promote=profile:${t.address}">✓ Get verified</a>`}`);
  if (!pf) metaLinks(t);
  const tradable = canTrade(t); $("swap").classList.toggle("off", !tradable);
  $("note").textContent = aggOn(t) ? (SOLN ? `Best price across every ${C.name} exchange. One transaction; you pay only network fees.` : `Best price across every ${C.name} exchange. One transaction. ${AGG && C.feeBps ? `Includes a ${C.feeBps / 100}% ElyScreener fee; you` : "You"} also pay network gas.`) : isStock(t) ? "Stock tokens are view-only for now: follow the price, chart and holders here. Trading is coming soon." : !routerOf(t) && t.venue !== "curve" ? `Trading on ${C.name} is coming soon. You can follow every coin, chart and wallet here already.` : tradable ? `Pay with ${paySym(t)} on ${C.name}. ${isDol(t) ? "You also need a little " + SYM + " for network fees." : "One transaction; you pay only network gas."}` : (t.venue === "curve" ? "This coin is still on its Pons bonding curve. Trading it here is coming soon." : t.venue !== "cl" && t.whype && !quoteOk(t.whype) ? `This coin is paired with another token, not ${SYM}. Trade it on its launchpad.` : "This pool type can't be traded here yet.");
  bal.ok = false; $("amt").value = ""; $("out").textContent = "—"; setSide("buy"); refreshBal(); if (aggOn(t)) aggDecimals(t).then(() => { if (cur === t) { showBal(); updateGo(); } });
  // trades + chart + holders + clusters in parallel
  const TQ = (n) => `ely_trades?select=token,at,side,hype,amount,price_hype,trader,tx,block&token=eq.${t.address}&order=at.desc&limit=${n}`; let gotTr = false;
  if (gtOn(t)) { loadMktTrades(t); loadMktOhlcv(); drawChart(); }
  if (!gtOn(t)) rest(TQ(80)).then((r) => { if (cur !== t || gotTr || !Array.isArray(r)) return; gotTr = true; trades = ownTr(r, t); autoTf(); renderTrades(); drawChart(); bmBuild(); }).catch(() => {});
  if (!gtOn(t)) rest(TQ(400)).then((r) => { if (cur !== t) return; gotTr = true; trades = ownTr(r, t); autoTf(); renderTrades(); drawChart(); bmBuild(); }).catch(() => { if (cur === t && !gotTr) { trades = []; renderTrades(); drawChart(); } });
  bmRows = [];
  rest(`ely_balances?select=holder,amount&token=eq.${t.address}&order=amount.desc&limit=80`).then((rows) => { if (cur !== t) return; bmRows = rows; renderHolders(rows); bmBuild(); loadPnl(t); }).catch(() => ($("holders-list").innerHTML = ""));
  PFX !== "ely_" ? chainBots(t) : rest(`rpc/ely_clusters?p_coin=${t.address}`).then((r) => { const c = Array.isArray(r) ? r[0] : r; if (!c) return; const p = Number(c.cluster_supply_pct || 0); $("s-bots").textContent = `${p.toFixed(1)}%`; coinX.bots = p; drawGrade(); $("s-bots").className = p >= 20 ? "dn" : p >= 10 ? "" : "up";
    const al = $("bots-alert"); al.hidden = false; $("ctabs").children[1].textContent = `Bots · ${c.clusters || 0}`; al.className = "alert" + (p < 10 ? " ok" : ""); al.innerHTML = p > 0 ? `<span>${p >= 10 ? "⚠" : "✓"}</span><div><b>${p.toFixed(1)}% of supply in ${c.clusters} bot cluster${c.clusters === 1 ? "" : "s"}</b> · ${c.cluster_wallets} wallets bought in the same block. Biggest cluster ${Number(c.biggest_cluster_pct || 0).toFixed(1)}%.</div>` : `<span>✓</span><div><b>No bot clusters found</b> · no same-block bundle buys.</div>`; }).catch(() => ($("s-bots").textContent = "—"));
}
let coinX = {};
/* other chains have no database functions for creator / bot clusters: work them out from the chain's own trades and balances */
async function chainDev(t) {
  const al = $("dev-alert"), a = t.address.toLowerCase(), cr = (t.creator || "").toLowerCase();
  const na = (why) => { if (cur !== t) return; coinX.devNA = true; al.hidden = false; al.className = "alert"; al.innerHTML = `<span>–</span><div><b>Creator unknown</b> · ${why}</div>`; drawGrade(); };
  if (!cr) return na("this coin was made outside ElyScreener, so its creator is not on record.");
  try {
    const [tr, bal] = await Promise.all([rest(`ely_trades?select=side,hype,at&token=eq.${a}&trader=ilike.${cr}&order=at.desc&limit=500`), rest(`ely_balances?select=amount&token=eq.${a}&holder=ilike.${cr}&limit=1`)]);
    if (cur !== t) return;
    const sells = tr.filter((x) => x.side === "sell"), buys = tr.filter((x) => x.side === "buy");
    const sum = (l) => l.reduce((m, x) => m + Number(x.hype || 0), 0);
    const supply = Number(t.supply) || 0, hp = supply > 0 && bal[0] ? Number(bal[0].amount) / supply * 100 : 0;
    const d = { holding_pct: hp, sells: sells.length, sold_hype: sum(sells), bought_hype: sum(buys), last_sell: sells[0]?.at, creator: cr };
    const bad = d.sells > 0 && (d.sold_hype > d.bought_hype * 1.5 || hp < 0.5);
    al.hidden = false; al.className = "alert" + (bad ? "" : " ok"); coinX.devPct = hp; coinX.devSold = bad; drawGrade();
    al.innerHTML = `<span>${bad ? "⚠" : "✓"}</span><div><b>Creator holds ${hp.toFixed(2)}%</b> · ${d.sells ? `sold ${d.sold_hype.toFixed(2)} ${SYM} in ${d.sells} sell${d.sells > 1 ? "s" : ""}${d.last_sell ? ", last " + ago(d.last_sell) + " ago" : ""}` : "has not sold"}${d.bought_hype ? ` · bought ${d.bought_hype.toFixed(2)} ${SYM}` : ""} · <span class="m">${short(cr)}</span></div>`;
  } catch { na("could not read this coin's trades right now."); }
}
async function chainBots(t) {
  const al = $("bots-alert"), a = t.address.toLowerCase();
  const na = () => { if (cur !== t) return; coinX.botsNA = true; $("s-bots").textContent = "—"; al.hidden = false; al.className = "alert"; al.innerHTML = `<span>–</span><div><b>Not available</b> · we do not track every holder of this coin.</div>`; drawGrade(); };
  if (EXT(t) || !(t.holders > 0)) return na();
  try {
    const [buys, bal] = await Promise.all([rest(`ely_trades?select=block,trader&token=eq.${a}&side=eq.buy&order=at.desc&limit=600`), rest(`ely_balances?select=holder,amount&token=eq.${a}&amount=gt.0&order=amount.desc&limit=1000`)]);
    if (cur !== t) return;
    const pool = (t.pool || "").toLowerCase(), skip = new Set([pool, "0x000000000000000000000000000000000000dead", "0x0000000000000000000000000000000000000000"]);
    const bm = new Map(); let circ = 0; for (const r of bal) { const w = String(r.holder).toLowerCase(); if (skip.has(w)) continue; const v = Number(r.amount); bm.set(w, v); circ += v; }
    if (!circ) return na();
    const byBlock = new Map(); for (const x of buys) { const w = String(x.trader || "").toLowerCase(); if (!w || skip.has(w)) continue; const k = String(x.block); if (!byBlock.has(k)) byBlock.set(k, new Set()); byBlock.get(k).add(w); }
    const groups = [...byBlock.values()].filter((g) => g.size >= 2), wallets = new Set(); let big = 0;
    for (const g of groups) { let gb = 0; for (const w of g) { wallets.add(w); gb += bm.get(w) || 0; } big = Math.max(big, gb); }
    let cl = 0; for (const w of wallets) cl += bm.get(w) || 0;
    const p = cl / circ * 100;
    $("s-bots").textContent = `${p.toFixed(1)}%`; coinX.bots = p; drawGrade(); $("s-bots").className = p >= 20 ? "dn" : p >= 10 ? "" : "up";
    $("ctabs").children[1].textContent = `Bots · ${groups.length}`; al.hidden = false; al.className = "alert" + (p < 10 ? " ok" : "");
    al.innerHTML = p > 0 ? `<span>${p >= 10 ? "⚠" : "✓"}</span><div><b>${p.toFixed(1)}% of supply in ${groups.length} bot cluster${groups.length === 1 ? "" : "s"}</b> · ${wallets.size} wallets bought in the same block. Biggest cluster ${(big / circ * 100).toFixed(1)}%.</div>` : `<span>✓</span><div><b>No bot clusters found</b> · no same-block bundle buys.</div>`;
  } catch { na(); }
}
// where a coin sits on the home Trending list (boosted first, then 24h volume)
function trendRank(t) {
  const arr = [...tokens].filter(trendOk).sort((a, b) => boostRank(b) - boostRank(a) || trendScore(b) - trendScore(a));
  const i = arr.findIndex((x) => x.address === t.address); return i < 0 ? 999 : i + 1;
}
document.addEventListener("click", (e) => {
  const a = e.target.closest("[data-share-trend]"); if (!a || !cur) return; e.preventDefault();
  const t = cur, sc = safe(t, coinX).score;
  shareTrending({ symbol: t.symbol, name: t.name, pad: padName(t), rank: trendRank(t), mc: usd(mcUsd(t)), change: t.change24, holders: num(t.holders), vol: usd(volUsd(t)), safety: sc >= 80 ? "Safe" : sc >= 50 ? "Caution" : null, image: imgUrl(t.image) }, `https://elyscreener.com/coin/${t.address}`, (m) => toast(m, 4000));
});
async function devHistory(creator, t) {
  if (!creator) return; let rows = []; try { rows = await rest(`rpc/es_dev_history?p_creator=${creator}`); } catch { return; }
  if (cur !== t) return; const others = rows.filter((r) => r.token !== t.address.toLowerCase()); if (!others.length) { $("dev-alert").insertAdjacentHTML("beforeend", `<div class="devh" style="flex-basis:100%">First coin from this creator · <a href="#wallet=${creator}">wallet</a></div>`); return; }
  const dead = others.filter((r) => !r.last_trade_at || Date.now() - Date.parse(r.last_trade_at) > 86400e3 || (r.holders || 0) < 10).length; const sold = others.filter((r) => r.dev_sold).length;
  $("dev-alert").insertAdjacentHTML("beforeend", `<div class="devh" style="flex-basis:100%">Creator launched <b>${others.length}</b> other coin${others.length > 1 ? "s" : ""}: ${dead} dead, ${sold} where they sold · ${others.slice(0, 4).map((r) => `<a href="#coin=${r.token}">${esc(r.symbol || short(r.token))}</a>`).join(", ")}${others.length > 4 ? ` · <a href="#wallet=${creator}">all</a>` : ""}</div>`);
  if (dead / others.length >= 0.6 && others.length >= 2) { coinX.serial = true; drawGrade(); }
}
function drawGrade() {
  const t = cur; if (!t) return; const g = safe(t, coinX); const c = g.c || {}; const [k, txt] = lab(g.score);
  $("c-safe").outerHTML = `<span id="c-safe">${safeChip(t, coinX)}</span>`;
  const dev = coinX.devPct ?? c.dev_pct, sold = coinX.devSold ?? c.dev_sold, bots = coinX.bots ?? c.bots_pct, top = t.top10_pct, sells = t.sells24 || 0;
  const cell = (lvl, b, s) => `<div class="tk tk-${lvl}"><i>${lvl === "ok" ? "✓" : lvl === "wait" ? "…" : "!"}</i><span><b>${b}</b>${s}</span></div>`;
  $("c-grade").innerHTML = `<div class="tlab sf-${k}"><b>${txt}</b><span>${g.score}/100 · ${g.why.length ? esc(g.why.join(" · ")) : "nothing alarming on-chain"}</span></div>`
    + cell(sells > 0 ? "ok" : (t.buys24 || 0) > 0 ? "warn" : "wait", sells > 0 ? "Sellable" : "No sells yet", sells > 0 ? `${num(sells)} sells today` : "today")
    + cell(dev == null ? "wait" : sold || dev > 20 ? "bad" : dev > 8 ? "warn" : "ok", dev == null ? "Creator" : `Creator ${dev.toFixed(dev < 1 ? 1 : 0)}%`, sold ? "has sold" : dev == null ? (coinX.devNA ? "n/a" : "checking") : "holds")
    + cell(top == null ? "wait" : top > 60 ? "bad" : top > 40 ? "warn" : "ok", top == null ? "Top 10" : `Top 10 ${top.toFixed(0)}%`, "of supply")
    + cell(bots == null ? "wait" : bots >= 25 ? "bad" : bots >= 10 ? "warn" : "ok", bots == null ? "Bots" : bots >= 1 ? `Bots ${bots.toFixed(0)}%` : "No bot", bots == null ? (coinX.botsNA ? "n/a" : "checking") : "bundles");
}
const GATES = ["https://ipfs.io/ipfs/", "https://dweb.link/ipfs/", "https://gateway.pinata.cloud/ipfs/", "https://w3s.link/ipfs/"];
async function readMeta(uri) {
  if (uri.startsWith("data:")) { const r = await fetch(uri); return r.json(); }
  if (uri.startsWith("ipfs://") || /\/ipfs\//.test(uri)) {
    const path = uri.startsWith("ipfs://") ? uri.slice(7) : uri.split("/ipfs/")[1];
    return Promise.any(GATES.map((g) => fetch(g + path, { signal: AbortSignal.timeout(9000) }).then((r) => { if (!r.ok) throw 0; return r.json(); })));
  }
  const r = await fetch(uri, { signal: AbortSignal.timeout(9000) }); return r.json();
}
// pulls website / X / Telegram out of whatever shape a launchpad stored them in
function findLinks(j) {
  const out = { w: "", x: "", tg: "" }; const seen = new Set();
  const put = (k, v) => { if (typeof v !== "string") return; v = v.trim(); if (!v || v.length > 300) return; if (/t\.me\/|telegram/i.test(v) && !out.tg) out.tg = v; else if (/(^|\/\/|www\.)(x|twitter)\.com\//i.test(v) && !out.x) out.x = v; else if (/^https?:\/\//i.test(v) && !/ipfs|\.(png|jpe?g|gif|webp|svg|mp4)(\?|$)/i.test(v) && !out.w && /web|site|home|external|^url$|link/i.test(k)) out.w = v; };
  const walk = (o, key) => { if (!o || typeof o !== "object" || seen.has(o)) return; seen.add(o);
    if (Array.isArray(o)) { o.forEach((e) => { if (e && typeof e === "object") { const n = String(e.type || e.name || e.platform || e.label || e.title || ""); const u = e.url || e.link || e.href || e.value; if (u) { if (/tele|^tg$/i.test(n)) out.tg ||= u; else if (/^(x|twitter)/i.test(n)) out.x ||= u; else if (/web|site|home/i.test(n)) out.w ||= u; } } walk(e, key); }); return; }
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === "string") { const val = v.trim(); if (!val || val.length > 300) continue;
        if (/t\.me\/|telegram\.(me|org)\//i.test(val) || /^(telegram|tg|telegram_url|tg_url)$/i.test(k)) out.tg ||= val;
        else if (/(^|\/\/|www\.)(x|twitter)\.com\//i.test(val) || /^(twitter|x|twitter_url|x_url|twitterurl)$/i.test(k)) out.x ||= val;
        else if (/^(website|web|homepage|site|website_url|external_url|url)$/i.test(k) && !/ipfs|\.(png|jpe?g|gif|webp|svg|mp4)(\?|$)/i.test(val)) out.w ||= val; }
      else walk(v, k); } };
  walk(j, "");
  return out;
}
const fixX = (x) => (/^https?:/i.test(x) ? x : `https://x.com/${x.replace(/^@/, "")}`);
const fixTg = (x) => (/^https?:/i.test(x) ? x : `https://t.me/${x.replace(/^@/, "").replace(/^t\.me\//, "")}`);
const fixW = (x) => (/^https?:/i.test(x) ? x : `https://${x}`);
async function metaLinks(t) {
  const note = (txt) => { if (cur === t && !$("c-links").querySelector(".mlink,.nolinks")) $("c-links").insertAdjacentHTML("afterbegin", `<span class="nolinks">${txt}</span>`); };
  if (!t.uri) { note("No links added by the creator"); return; }
  const ck = "es-ml-" + t.address.toLowerCase(); let f = null;
  try { const c = JSON.parse(localStorage.getItem(ck) || "null"); if (c && (c.f.w || c.f.x || c.f.tg || Date.now() - c.at < 6e5)) f = c.f; } catch {}
  try {
    if (!f) {
      /* the indexer already read this coin's links into the database: instant. The slow on-chain read stays as a backup. */
      const db = rest(`ely_meta?select=v&k=eq.links:${t.address.toLowerCase()}`).then((r) => { const v = r?.[0]?.v; if (!v || v.fail) throw 0; return { w: v.w || "", x: v.x || "", tg: v.tg || "" }; });
      const live = readMeta(imgUrl(t.uri)).then(findLinks);
      f = await Promise.any([db, live]);
      try { localStorage.setItem(ck, JSON.stringify({ at: Date.now(), f })); } catch {}
    }
    if (cur !== t) return; const add = [];
    if (f.w) add.push([fixW(f.w), "Website"]); if (f.x) add.push([fixX(f.x), "X"]); if (f.tg) add.push([fixTg(f.tg), "Telegram"]);
    if (!add.length) { note("No links added by the creator"); return; }
    $("c-links").insertAdjacentHTML("afterbegin", add.map(([h, l]) => `<a class="mlink" href="${esc(h)}" target="_blank" rel="noopener nofollow">${l} ↗</a>`).join(""));
  } catch { note("Links could not be loaded"); }
}
function pctsFrom() {
  const now = Date.now(); const cur0 = trades[0]?.price_hype; const cells = $("pcts").children;
  [[5, 0, "m5"], [60, 1, "h1"], [360, 2, "h6"]].forEach(([m, i, pk]) => { if (cur?.mkt) { const bb = cells[i].querySelector("b"), pv = cur.pc?.[pk]; if (pv == null || !isFinite(pv)) { bb.textContent = "—"; bb.className = "z"; } else { bb.textContent = `${pv >= 0 ? "+" : ""}${Math.abs(pv) >= 1000 ? Math.round(pv) : pv.toFixed(1)}%`; bb.className = pv < 0 ? "d" : ""; } return; } const cut = now - m * 60e3; const ref = trades.find((x) => Date.parse(x.at) <= cut && x.price_hype > 0); const b = cells[i].querySelector("b");
    if (!cur0 || !ref) { b.textContent = "—"; b.className = "z"; return; } const v = (cur0 / ref.price_hype - 1) * 100; b.textContent = `${v >= 0 ? "+" : ""}${Math.abs(v) >= 1000 ? Math.round(v) : v.toFixed(1)}%`; b.className = v < 0 ? "d" : ""; });
  const b = cells[3].querySelector("b"); const c = cur?.change24; b.textContent = c == null ? "—" : `${c >= 0 ? "+" : ""}${Math.abs(c) >= 1000 ? Math.round(c).toLocaleString("en-US") : c.toFixed(1)}%`; b.className = c == null ? "z" : c < 0 ? "d" : "";
  const last = trades.slice(0, 50); const buys = last.filter((x) => x.side === "buy").length; const bb = $("bsbar"); bb.hidden = !last.length; if (last.length) { const p = Math.round((buys / last.length) * 100); bb.querySelector(".bar i").style.width = p + "%"; const sp = bb.querySelectorAll(".bl span"); sp[0].textContent = `buys ${p}%`; sp[1].textContent = `${100 - p}% sells`; }
}
function renderTrades() { pctsFrom();
  $("trades").innerHTML = trades.slice(0, 4).map((x) => `<div class="tr"><span class="k ${x.side === "buy" ? "up" : "dn"}">${x.side === "buy" ? "BUY" : "SELL"}</span><a class="w" href="#wallet=${x.trader}">${short(x.trader)}</a><span class="a">${(x.hype || 0).toFixed(x.hype >= 10 ? 1 : 2)}</span></div>`).join("") || `<div class="empty">No trades yet</div>`;
}
function renderHolders(rows) {
  const t = cur; const sup = Number(t.supply || 0); const pool = (t.pool || "").toLowerCase();
  const ok = rows.filter((r) => Number(r.amount) > 0 && r.holder.toLowerCase() !== pool);
  $("h-sub").textContent = `${t.holders ? num(t.holders) + " holders" : ""}${t.top10_pct != null ? ` · top 10 = ${t.top10_pct.toFixed(1)}%` : ""}`;
  $("holders-list").innerHTML = ok.slice(0, 6).map((r) => { const p = sup > 0 ? (Number(r.amount) / sup) * 100 : 0; const isPool = r.holder.toLowerCase() === pool; return `<div class="hr"><a class="w" href="#wallet=${r.holder}">${short(r.holder)}</a><span class="b"><i style="--p:${Math.min(100, p * 2)}%"></i></span><span class="p">${p.toFixed(1)}%</span>${isPool ? `<span class="tag pool">POOL</span>` : `<span></span>`}</div>`; }).join("") || `<div class="empty">No holders yet</div>`;
}
/* wallet PNL on the coin page: bought / sold / still held per trader, in USD, with the live price */
let pnlRows = [], pnlShown = 4, pnlSort = "pnl";
async function loadPnl(t) {
  let host = $("pnl-sec"); if (!host) { host = document.createElement("div"); host.id = "pnl-sec"; $("holders-sec").after(host); }
  host.innerHTML = `<h3 class="h3">Wallet PNL <span id="pnl-sub">loading…</span></h3>`;
  let r; try { r = await rest(`rpc/es_coin_pnl?p_coin=${t.address}`); } catch { host.innerHTML = ""; return; }
  if (cur !== t) return; const dec = t.decimals ?? 18, pool = (t.pool || "").toLowerCase(), cr = (t.creator || "").toLowerCase();
  pnlRows = (r || []).filter((x) => x.wallet !== pool).map((x) => { const heldH = (Number(x.held) / 10 ** dec) * (t.price_hype || 0); const b = Number(x.bought) || 0, sd = Number(x.sold) || 0; const pnl = sd + heldH - b; return { ...x, b, sd, heldH, pnl, pct: b > 0 ? (pnl / b) * 100 : null, dev: x.wallet === cr }; });
  pnlShown = 4; pnlSort = "pnl"; drawPnl();
}
function drawPnl() {
  const host = $("pnl-sec"); if (!host || !cur) return; const k = hypeUsd;
  const rows = [...pnlRows].sort((a, b) => (pnlSort === "pnl" ? b.pnl - a.pnl : pnlSort === "loss" ? a.pnl - b.pnl : Math.max(b.b, b.sd) - Math.max(a.b, a.sd)));
  const win = pnlRows.filter((x) => x.pnl > 0).length;
  const row = (x) => `<a class="pr2" href="#wallet=${x.wallet}"><span class="w">${short(x.wallet)}${x.dev ? ` <em class="devtag">DEV</em>` : ""}<small>${x.buys}B / ${x.sells}S · ${ago(x.last_at)} ago</small></span><span class="bs"><span><small>bought</small>${usd(x.b * k)}</span><span><small>sold</small>${usd(x.sd * k)}</span></span><span class="hd"><small>holding</small>${usd(x.heldH * k)}</span><span class="pl ${x.pnl >= 0 ? "up" : "dn"}">${x.pnl >= 0 ? "+" : "−"}${usd(Math.abs(x.pnl) * k)}<small>${x.pct == null ? "" : `${x.pct >= 0 ? "+" : ""}${Math.abs(x.pct) >= 1000 ? Math.round(x.pct) : x.pct.toFixed(0)}%`}</small></span></a>`;
  host.innerHTML = `<h3 class="h3">Wallet PNL <span id="pnl-sub">${pnlRows.length} wallets · ${win} in profit</span></h3><div class="pnlsort" id="pnl-sort"><button data-s="pnl" class="${pnlSort === "pnl" ? "on" : ""}">Top profit</button><button data-s="loss" class="${pnlSort === "loss" ? "on" : ""}">Top loss</button><button data-s="size" class="${pnlSort === "size" ? "on" : ""}">Biggest</button></div>` +
    (rows.slice(0, pnlShown).map(row).join("") || `<div class="empty">No trades yet</div>`) + (rows.length > pnlShown ? `<button class="more" id="pnl-more">Load more</button>` : "");
  const m = $("pnl-more"); if (m) m.onclick = () => { pnlShown += 25; drawPnl(); };
  $("pnl-sort").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; pnlSort = b.dataset.s; pnlShown = 4; drawPnl(); };
}
let chart = null, candles = null, area = null, vols = null, chartKey = ""; let cstyle = "line"; try { if (localStorage.getItem("es-cs") === "candle") cstyle = "candle"; } catch {}
let cmode = "mc"; const cmul = () => (cmode === "mc" && cur?.supply && cur?.decimals != null ? Number(cur.supply) / 10 ** (cur.mkt ? 18 : cur.decimals) : 1); /* market coins carry a supply built with 18 decimals, whatever the token really uses */
function fmtPrice(v) { if (!(v > 0) || v < 1e-15) return "0"; if (cmode === "mc") return usd(v).slice(1); if (v >= 1) return v.toFixed(v >= 100 ? 2 : 4); return price(v).slice(1); }
function ensureChart() {
  if (chart) return;
  const host = document.createElement("div"); $("chart").prepend(host);
  const css = getComputedStyle(document.documentElement); const c = (n) => css.getPropertyValue(n).trim();
  chart = createChart(host, { autoSize: true, layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: c("--mut"), fontFamily: "JetBrains Mono, monospace", fontSize: 11 },
    grid: { vertLines: { color: "rgba(255,255,255,.04)" }, horzLines: { color: "rgba(255,255,255,.05)" } }, crosshair: { mode: CrosshairMode.Normal },
    rightPriceScale: { borderColor: "rgba(255,255,255,.1)", scaleMargins: { top: 0.08, bottom: 0.22 } }, timeScale: { borderColor: "rgba(255,255,255,.1)", timeVisible: true, secondsVisible: false, rightOffset: 4, tickMarkFormatter: (t, type) => { const d = new Date((typeof t === "number" ? t : 0) * 1000); return type <= 2 ? d.toLocaleDateString([], { day: "numeric", month: "short" }) : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }); } },
    handleScroll: true, handleScale: true, localization: { locale: "en-US", timeFormatter: (t) => { const d = new Date((typeof t === "number" ? t : 0) * 1000); return d.toLocaleDateString([], { day: "numeric", month: "short" }) + " " + d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }); }, priceFormatter: (v) => (v > 0 ? "$" + fmtPrice(v) : "") } });
  candles = chart.addCandlestickSeries({ upColor: c("--up"), downColor: c("--dn"), borderVisible: false, wickUpColor: c("--up"), wickDownColor: c("--dn"), priceFormat: { type: "custom", minMove: 1e-12, formatter: (v) => (v > 0 ? "$" + fmtPrice(v) : "") },
    autoscaleInfoProvider: (orig) => { const r = orig(); if (r && r.priceRange) r.priceRange.minValue = Math.max(0, r.priceRange.minValue); return r; } });
  area = chart.addAreaSeries({ lineColor: c("--up"), topColor: "rgba(61,220,151,.28)", bottomColor: "rgba(61,220,151,0)", lineWidth: 2, crosshairMarkerRadius: 4, priceFormat: { type: "custom", minMove: 1e-12, formatter: (v) => (v > 0 ? "$" + fmtPrice(v) : "") },
    autoscaleInfoProvider: (orig) => { const r = orig(); if (r && r.priceRange) r.priceRange.minValue = Math.max(0, r.priceRange.minValue); return r; } });
  candles.applyOptions({ visible: cstyle === "candle" }); area.applyOptions({ visible: cstyle === "line" });
  vols = chart.addHistogramSeries({ priceFormat: { type: "volume" }, priceScaleId: "vol", color: "rgba(155,92,255,.35)", lastValueVisible: false, priceLineVisible: false });
  chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
}
function buildCandles() {
  let raw = trades.filter((x) => x.price_hype > 0);
  // drop broken prices (dust trades 50x away from the median)
  if (raw.length >= 5) { const med = [...raw].map((x) => x.price_hype).sort((a, b) => a - b)[Math.floor(raw.length / 2)]; raw = raw.filter((x) => x.price_hype > med / 50 && x.price_hype < med * 50); }
  const k = hypeUsd * cmul();
  const pts = raw.map((x) => ({ t: Date.parse(x.at), p: x.price_hype * k, v: x.hype || 0 })).sort((a, b) => a.t - b.t);
  const bucket = tf * 60e3; const m = new Map();
  let prevClose = null;
  for (const x of pts) { const k = Math.floor(x.t / bucket) * bucket; const c = m.get(k); if (!c) { const o = prevClose == null ? x.p : prevClose; m.set(k, { time: k / 1000, open: o, close: x.p, high: Math.max(o, x.p), low: Math.min(o, x.p), v: x.v }); } else { c.close = x.p; c.high = Math.max(c.high, x.p); c.low = Math.min(c.low, x.p); c.v += x.v; } prevClose = x.p; }
  // fill gaps so the chart doesn't jump: carry the close forward
  const ks = [...m.keys()].sort((a, b) => a - b); const out = [];
  for (let i = 0; i < ks.length; i++) { out.push(m.get(ks[i])); const next = ks[i + 1]; if (next) for (let k = ks[i] + bucket; k < next && out.length < 2000; k += bucket) { const p = m.get(ks[i]).close; out.push({ time: k / 1000, open: p, close: p, high: p, low: p, v: 0 }); } }
  return out;
}
function drawChart() {
  if ($("coin").hidden) return;
  const key = `${cur?.address}:${tf}`; const fresh = key !== chartKey; chartKey = key;
  /* a new coin (or timeframe) always starts on a clean chart, so it opens right at the coin's current value instead of the last coin's price range */
  if (fresh && chart) { try { chart.remove(); } catch {} chart = null; $("chart").querySelectorAll(":scope > div:empty").forEach((d) => d.remove()); }
  ensureChart();
  if (gtOn(cur)) loadMktOhlcv();
  const cs = gtOn(cur) ? (() => { const m = mktCs(); return m.length ? m : fillNow(buildCandles()); })() : fillNow(buildCandles());
  $("cempty").hidden = cs.length > 0; if (gtOn(cur)) $("cempty").textContent = MKO.get(`${cur.pool}:${tf}`)?.busy || !MKO.has(`${cur.pool}:${tf}`) ? "Loading chart…" : "No chart data yet";
  candles.setData(cs.map(({ v, ...c }) => c));
  vols.setData(cs.map((c) => ({ time: c.time, value: c.v, color: c.close >= c.open ? "rgba(61,220,151,.35)" : "rgba(255,92,92,.35)" })));
  area.setData(cs.map((c) => ({ time: c.time, value: c.close })));
  { const up = cs.length < 2 || cs[cs.length - 1].close >= cs[0].open, css = getComputedStyle(document.documentElement), col = css.getPropertyValue(up ? "--up" : "--dn").trim() || (up ? "#3DDC97" : "#FF5C5C"); area.applyOptions({ lineColor: col, topColor: up ? "rgba(61,220,151,.28)" : "rgba(255,92,92,.28)", bottomColor: up ? "rgba(61,220,151,0)" : "rgba(255,92,92,0)" }); }
  candles.applyOptions({ visible: cstyle === "candle" }); area.applyOptions({ visible: cstyle === "line" });
  try { const mk = gtOn(cur) ? [] : chartMarkers(cs); (cstyle === "candle" ? candles : area).setMarkers(mk); (cstyle === "candle" ? area : candles).setMarkers([]); } catch {}
  if (fresh) { const fit = () => { try { chart.priceScale("right").applyOptions({ autoScale: true }); chart.timeScale().fitContent(); } catch {} }; fit(); requestAnimationFrame(fit); setTimeout(fit, 250); }
}
/* chart markers: the creator's buys (DEV, purple) and sells (DEV, red), plus every whale buy of 30 HYPE or more (🐋, green). At most 40, newest kept. */
const WHALE_HYPE = 30;
function chartMarkers(cs) {
  if (!cur || !cs.length) return []; const cr = (cur.creator || "").toLowerCase(), bucket = tf * 60e3, have = new Set(cs.map((c) => c.time)), out = [];
  for (const x of trades) {
    const dev = cr && (x.trader || "").toLowerCase() === cr, buy = x.side === "buy"; if (!dev && !(buy && x.hype >= WHALE_HYPE)) continue;
    const time = Math.floor(Date.parse(x.at) / bucket) * bucket / 1000; if (!have.has(time)) continue;
    out.push(dev ? { time, position: buy ? "belowBar" : "aboveBar", shape: buy ? "arrowUp" : "arrowDown", color: buy ? "#B77CFF" : "#FF4D5E", text: `DEV ${usd((x.hype || 0) * hypeUsd)}` } : { time, position: "belowBar", shape: "circle", color: "#3DDC97", text: `🐋 ${usd((x.hype || 0) * hypeUsd)}` });
  }
  out.sort((p, q) => p.time - q.time); return out.slice(-40);
}
$("cm").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; cmode = b.dataset.cm; try { localStorage.setItem("es-cm", cmode); } catch {} $("cm").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); try { if (chart) chart.remove(); } catch {} chart = null; $("chart").querySelectorAll(":scope > div:empty").forEach((d) => d.remove()); chartKey = ""; drawChart(); });
try { const m = localStorage.getItem("es-cm"); if (m === "px" || m === "mc") { cmode = m; $("cm").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x.dataset.cm === m)); } } catch {}
$("cs").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; cstyle = b.dataset.cs; try { localStorage.setItem("es-cs", cstyle); } catch {} $("cs").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); drawChart(); });
$("cs").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x.dataset.cs === cstyle));
$("tf").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; tfManual = true; tf = +b.dataset.tf; $("tf").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); chartKey = ""; drawChart(); });

$("ctabs").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; $("ctabs").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); ["holders", "bots", "creator", "trades"].forEach((v) => ($("cv-" + v).hidden = v !== b.dataset.c)); if (b.dataset.c === "holders") bmDraw(); if (b.dataset.c === "trades") drawFull(); });
/* ---------- full trades table on the coin page (filter, sort, 24h / 7d window, load older) ---------- */
let tFilt = "all", tSort = "new", tWin = "all", tBusy = false, tShown = 40;
const tKey = (x) => `${x.tx || ""}|${x.at}|${x.side}|${x.hype}`;
async function olderTrades(until) {
  if (tBusy || !cur) return; tBusy = true; const t = cur; const seen = new Set(trades.map(tKey));
  try { for (let i = 0; i < 5 && trades.length < 2400; i++) {
      const page = ownTr(await rest(`ely_trades?select=token,at,side,hype,amount,price_hype,trader,tx,block&token=eq.${t.address}&order=at.desc&limit=400&offset=${trades.length}`), t);
      if (cur !== t) break; let add = 0; for (const x of page) { if (!seen.has(tKey(x))) { seen.add(tKey(x)); trades.push(x); add++; } }
      if (page.length < 400 || !add) break; if (until && Date.parse(trades[trades.length - 1].at) < until) break; }
  } catch {}
  tBusy = false; drawFull();
}
function drawFull() {
  const host = $("tfull"); if (!host || !cur) return; const now = Date.now(), k = hypeUsd;
  const cut = tWin === "24h" ? now - 86400e3 : tWin === "7d" ? now - 7 * 86400e3 : 0;
  let rows = trades.filter((x) => (tFilt === "all" || x.side === tFilt || (tFilt === "big" && (x.hype || 0) * k >= 200)) && Date.parse(x.at) >= cut);
  if (tSort === "big") rows = [...rows].sort((a, b) => (b.hype || 0) - (a.hype || 0));
  const oldest = trades.length ? Date.parse(trades[trades.length - 1].at) : now; const span = (now - oldest) / 86400e3;
  const chip = (g, v, l, cur2) => `<button data-${g}="${v}" class="${cur2 === v ? "on" : ""}">${l}</button>`;
  const row = (x) => `<div class="tr2 ${x.side}"><span class="tt">${ago(x.at)}</span><span class="k ${x.side === "buy" ? "up" : "dn"}">${x.side === "buy" ? "BUY" : "SELL"}</span><span class="tv"><b>${usd((x.hype || 0) * k)}</b><small>${(x.hype || 0).toFixed(2)} ${SYM}</small></span><span class="tp">${price((x.price_hype || 0) * k)}</span><a class="w" href="#wallet=${x.trader}">${short(x.trader)}</a>${x.tx && C.explorer ? `<a class="tx" href="${C.explorer}/tx/${x.tx}" target="_blank" rel="noopener">↗</a>` : "<span></span>"}</div>`;
  host.innerHTML = `<div class="pnlsort" id="tf-f">${chip("f", "all", "All", tFilt)}${chip("f", "buy", "Buys", tFilt)}${chip("f", "sell", "Sells", tFilt)}${chip("f", "big", "Big $200+", tFilt)}</div>
    <div class="pnlsort" id="tf-s">${chip("s", "new", "Latest", tSort)}${chip("s", "big", "Biggest", tSort)}<span class="tsp"></span>${chip("w", "24h", "24h", tWin)}${chip("w", "7d", "7d", tWin)}${chip("w", "all", "All loaded", tWin)}</div>
    <div class="tr2 th"><span>Age</span><span>Type</span><span>Value</span><span>Price</span><span>Trader</span><span></span></div>` +
    (rows.slice(0, tShown).map(row).join("") || `<div class="empty">${tBusy ? "Loading…" : "No trades in this view"}</div>`) +
    (rows.length > tShown ? `<button class="more" id="tf-more">Show more</button>` : "") +
    `<button class="more" id="tf-old"${tBusy || trades.length >= 2400 ? " disabled" : ""}>${tBusy ? "Loading…" : trades.length >= 2400 ? "Showing the last 2,400 trades" : `Load older trades · ${trades.length} loaded, back ${span < 1 ? Math.max(1, Math.round(span * 24)) + "h" : span.toFixed(1) + "d"}`}</button>`;
  const bind = (id, fn) => { const e = $(id); if (e) e.onclick = (ev) => { const b = ev.target.closest("button"); if (b) fn(b); }; };
  bind("tf-f", (b) => { tFilt = b.dataset.f; tShown = 40; drawFull(); });
  bind("tf-s", (b) => { if (b.dataset.s) { tSort = b.dataset.s; } else { tWin = b.dataset.w; if (tWin === "7d") olderTrades(now - 7 * 86400e3); } tShown = 40; drawFull(); });
  const m = $("tf-more"); if (m) m.onclick = () => { tShown += 60; drawFull(); }; const o = $("tf-old"); if (o) o.onclick = () => olderTrades(0);
}
/* ---------- bubble map (reusable) ---------- */
const PAL = ["#F06EAA", "#8F7BEF", "#F5B53F", "#3DDC97", "#FF7A59", "#4CC9FF", "#FF5C5C", "#7CF2E6"];
class BubbleMap {
  constructor(hostId, cvId, tipId) {
    this.host = $(hostId); this.cv = $(cvId); this.tip = $(tipId); this.onTap = null; this.nodes = null; this.links = []; this.sim = null; this.view = { x: 0, y: 0, k: 1 }; this.hover = null;
    if (!this.host) return;
    const cv = this.cv; let drag = null, pinch = null, down = null; const pts = new Map();
    const pt = (e) => { const r = this.host.getBoundingClientRect(); return { x: (e.clientX - r.left - this.view.x) / this.view.k, y: (e.clientY - r.top - this.view.y) / this.view.k, sx: e.clientX - r.left, sy: e.clientY - r.top }; };
    const hit = (p) => this.nodes?.find((n) => (n.x - p.x) ** 2 + (n.y - p.y) ** 2 <= n.r * n.r);
    cv.addEventListener("pointerdown", (e) => { pts.set(e.pointerId, e); cv.setPointerCapture?.(e.pointerId); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), k: this.view.k, cx: (a.clientX + b.clientX) / 2, cy: (a.clientY + b.clientY) / 2, vx: this.view.x, vy: this.view.y }; drag = null; down = null; } else { drag = { x: e.clientX, y: e.clientY, vx: this.view.x, vy: this.view.y }; down = { x: e.clientX, y: e.clientY, t: Date.now(), n: hit(pt(e)) }; if (down.n) drag = { node: down.n }; } });
    cv.addEventListener("pointermove", (e) => { if (pts.has(e.pointerId)) pts.set(e.pointerId, e);
      if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); const k = Math.min(5, Math.max(0.3, pinch.k * d / pinch.d)); const r = this.host.getBoundingClientRect(); const cx = pinch.cx - r.left, cy = pinch.cy - r.top; this.view.x = cx - (cx - pinch.vx) * (k / pinch.k); this.view.y = cy - (cy - pinch.vy) * (k / pinch.k); this.view.k = k; this.draw(); return; }
      if (drag?.node) { const p = pt(e); drag.node.fx = p.x; drag.node.fy = p.y; this.sim?.alphaTarget(0.25).restart(); this.draw(); return; }
      if (drag) { this.view.x = drag.vx + e.clientX - drag.x; this.view.y = drag.vy + e.clientY - drag.y; this.draw(); return; }
      const p = pt(e); const n = hit(p); if (n !== this.hover) { this.hover = n; this.draw(); }
      if (n) { this.tip.hidden = false; this.tip.style.left = `${Math.min(p.sx + 12, this.host.clientWidth - 230)}px`; this.tip.style.top = `${p.sy + 12}px`; this.tip.innerHTML = `<b>${short(n.id)}</b>${(n.p * 100).toFixed(2)}% of supply${n.pool ? " · liquidity pool" : n.dev ? " · creator" : n.c >= 0 ? ` · bot cluster #${n.c + 1}` : ""}`; } else this.tip.hidden = true; });
    const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (pts.size === 0) { if (drag?.node) { drag.node.fx = drag.node.fy = null; this.sim?.alphaTarget(0); } drag = null; if (down && e.type === "pointerup" && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && Date.now() - down.t < 500) { const n = down.n || hit(pt(e)); this.onTap?.(n, e); } down = null; } };
    cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up); cv.addEventListener("pointerleave", (e) => { up(e); this.hover = null; this.tip.hidden = true; this.draw(); });
    cv.addEventListener("wheel", (e) => { e.preventDefault(); const p = pt(e); this.zoomAt(p.sx, p.sy, e.deltaY < 0 ? 1.12 : 0.89); }, { passive: false });
    this.host.querySelector(".bm-ctl")?.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; const W = this.host.clientWidth, H = this.host.clientHeight; if (b.dataset.z === "fit") { this.view = { x: 0, y: 0, k: 1 }; this.draw(); } else this.zoomAt(W / 2, H / 2, b.dataset.z === "in" ? 1.25 : 0.8); });
    addEventListener("resize", () => this.draw());
  }
  zoomAt(sx, sy, f) { const k = Math.min(5, Math.max(0.3, this.view.k * f)); this.view.x = sx - (sx - this.view.x) * (k / this.view.k); this.view.y = sy - (sy - this.view.y) * (k / this.view.k); this.view.k = k; this.draw(); }
  /** rows: ely_balances rows; trades: with block+trader+side; t: token */
  build(t, rows, trades, labels = false) {
    if (!this.host || !t || !rows?.length) return;
    const pool = (t.pool || "").toLowerCase(); const sup = Number(t.supply || 0) || 1;
    const byBlock = new Map(); for (const x of trades || []) if (x.side === "buy" && x.trader && x.block != null) { const k = x.block; (byBlock.get(k) || byBlock.set(k, new Set()).get(k)).add(x.trader.toLowerCase()); }
    const clusterOf = new Map(); let cid = 0; for (const ws of byBlock.values()) if (ws.size >= 2) { for (const w of ws) if (!clusterOf.has(w)) clusterOf.set(w, cid); cid++; }
    const creator = (t.creator || "").toLowerCase();
    const list = rows.filter((r) => Number(r.amount) > 0 && !/^0x0{39}[01]$|dead$/.test(r.holder.toLowerCase())).slice(0, 70);
    const maxP = Math.max(...list.map((r) => Number(r.amount) / sup), 1e-9);
    const W = this.host.clientWidth || 600, H = this.host.clientHeight || 360; const base = Math.min(W, H) / 7.5;
    this.nodes = list.map((r) => { const w = r.holder.toLowerCase(); const p = Number(r.amount) / sup; const isPool = w === pool; const c = clusterOf.has(w) ? clusterOf.get(w) : -1;
      return { id: w, p, r: Math.max(4, Math.sqrt(p / maxP) * base), pool: isPool, dev: w === creator, c, color: isPool ? "#2AA8D8" : c >= 0 ? PAL[c % PAL.length] : w === creator ? "#FFFFFF" : (typeof smartBoard !== "undefined" && smartBoard.some((s) => (s.wallet || "").toLowerCase() === w)) ? "#F5B53F" : "#7E8CA3" }; });
    this.links = []; const grp = new Map(); for (const n of this.nodes) if (n.c >= 0) (grp.get(n.c) || grp.set(n.c, []).get(n.c)).push(n); for (const g of grp.values()) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < Math.min(g.length, i + 4); j++) this.links.push({ source: g[i], target: g[j] });
    const sm = new Set((smartBoard || []).map((w) => (w.wallet || "").toLowerCase())); for (const n of this.nodes) n.smart = sm.has(n.id); this.groups = grp;
    this.labels = labels; this.view = { x: 0, y: 0, k: 1 };
    if (this.sim) this.sim.stop();
    this.sim = forceSimulation(this.nodes).force("charge", forceManyBody().strength(-5)).force("collide", forceCollide((d) => d.r + 2.5).iterations(2)).force("center", forceCenter(W / 2, H / 2)).force("link", forceLink(this.links).distance((l) => l.source.r + l.target.r + 6).strength(0.6)).alpha(1).on("tick", () => this.draw());
    return { holders: list.length, clustered: this.nodes.filter((n) => n.c >= 0).length, clusters: new Set(this.nodes.filter((n) => n.c >= 0).map((n) => n.c)).size };
  }
  pulse(addr, buy) { const n = this.nodes?.find((x) => x.id === addr); if (!n) return; n.pl = Date.now(); n.pb = buy; if (!this.raf) { const f = () => { this.draw(); this.raf = this.nodes?.some((x) => x.pl && Date.now() - x.pl < 1300) ? requestAnimationFrame(f) : 0; }; this.raf = requestAnimationFrame(f); } }
  draw() {
    const cv = this.cv; if (!cv || !this.nodes || this.host.offsetParent === null) return;
    const W = this.host.clientWidth, H = this.host.clientHeight; const dpr = devicePixelRatio || 1;
    if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.save(); ctx.translate(this.view.x, this.view.y); ctx.scale(this.view.k, this.view.k); const k = this.view.k;
    const light = document.documentElement.getAttribute("data-theme") === "light", now = Date.now();
    const rgba = (hex, al) => { const v = parseInt(hex.slice(1), 16); return `rgba(${v >> 16},${(v >> 8) & 255},${v & 255},${al})`; }, dark = (hex, f) => { const v = parseInt(hex.slice(1), 16); return `rgb(${((v >> 16) * f) | 0},${(((v >> 8) & 255) * f) | 0},${((v & 255) * f) | 0})`; };
    for (const l of this.links) { ctx.strokeStyle = rgba(l.source.color, 0.6); ctx.lineWidth = 1.8 / k; ctx.beginPath(); ctx.moveTo(l.source.x, l.source.y); ctx.lineTo(l.target.x, l.target.y); ctx.stroke(); }
    for (const n of this.nodes) {
      const hov = n === this.hover, col = n.color, a = n.pool ? 0.7 : 1;
      // buy / sell pulse ring
      if (n.pl && now - n.pl < 1300) { const q = (now - n.pl) / 1300; ctx.strokeStyle = (n.pb ? "rgba(61,220,151," : "rgba(255,92,92,") + (1 - q) + ")"; ctx.lineWidth = 2 / k; ctx.beginPath(); ctx.arc(n.x, n.y, n.r + 3 + q * 22, 0, 7); ctx.stroke(); }
      // glossy sphere: light from the top left, darker underside, a thin lighter rim (Agora-style)
      const mixW = (hex, t) => { const v = parseInt(hex.slice(1), 16), m = (c) => Math.round(c + (255 - c) * t); return `rgb(${m(v >> 16)},${m((v >> 8) & 255)},${m(v & 255)})`; };
      const gr = ctx.createRadialGradient(n.x - n.r * 0.35, n.y - n.r * 0.4, n.r * 0.04, n.x, n.y, n.r * 1.02);
      gr.addColorStop(0, mixW(col, 0.5)); gr.addColorStop(0.45, col); gr.addColorStop(1, dark(col, 0.5));
      ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, 7); ctx.fillStyle = gr; ctx.fill();
      ctx.lineWidth = (hov ? 2.2 : 1.3) / k; ctx.strokeStyle = hov ? (light ? "#141230" : "#fff") : mixW(col, 0.42); ctx.stroke(); ctx.globalAlpha = 1;
      if (n.r > 8) { ctx.fillStyle = "rgba(255,255,255,.22)"; ctx.beginPath(); ctx.ellipse(n.x - n.r * 0.3, n.y - n.r * 0.42, n.r * 0.3, n.r * 0.15, -0.6, 0, 7); ctx.fill(); }
      if (n.dev) { ctx.strokeStyle = light ? "#141230" : "#fff"; ctx.lineWidth = 2 / k; ctx.beginPath(); ctx.arc(n.x, n.y, n.r + 3.5, 0, 7); ctx.stroke(); }
      const fs = Math.max(8, Math.min(12, n.r / 2.6));
      if (n.r * k > 13) { ctx.fillStyle = "rgba(255,255,255,.96)"; ctx.font = `700 ${n.pool ? fs + 2 : fs}px Manrope, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(n.pool ? "POOL" : `${(n.p * 100).toFixed(n.p < 0.01 ? 2 : 1)}%`, n.x, n.y); }
      // role badges
      if (n.dev || n.smart) { const bx = n.x, by = n.y - n.r - 7 / k; ctx.font = `800 ${9 / Math.min(k, 1.6)}px Manrope, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = n.dev ? (light ? "#141230" : "#fff") : "#F5B53F"; ctx.fillText(n.dev ? "DEV" : "★ SMART", bx, by); }
    }
    ctx.restore();
  }
}
function hullOf(pts) { pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); const lo = []; for (const p of pts) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); } const up = []; for (const p of pts.slice().reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); } return lo.slice(0, -1).concat(up.slice(0, -1)); }
const coinBM = new BubbleMap("bmap", "bmc", "bm-tip");
const bigBM = new BubbleMap("hbig", "hbigc", "hbig-tip"); let bigToken = null;
// holders + recent buys of one coin (cached at the edge for a minute), kept here so the page opens at once
const holdMemo = new Map();
async function holdData(addr) {
  const a = addr.toLowerCase();
  const [rows, tr] = await Promise.all([rest(`ely_balances?select=holder,amount&token=eq.${a}&order=amount.desc&limit=120`), rest(`ely_trades?select=side,trader,block&token=eq.${a}&side=eq.buy&order=at.desc&limit=600`)]);
  holdMemo.set(a, { rows, tr, at: Date.now() });
  return [rows, tr];
}
// after the first data load, fetch the default Holders coin in the background so the tab opens instantly
let holdPre = false;
function prefetchHolders() { if (holdPre || !tokens.length) return; const p = pads().find((x) => x.name !== "Other" && x.top); if (!p) return; holdPre = true; setTimeout(() => holdData(p.top.address).catch(() => { holdPre = false; }), 2500); }
async function renderHoldersView(addr) {
  const mode = addr === "movers" ? "movers" : addr === "bubbles" || (addr && addr.startsWith("0x")) ? "bubbles" : "most";
  $("hmode").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x.dataset.hm === mode)); $("hmov").hidden = mode !== "movers"; $("hmostv").hidden = mode !== "most"; $("hbub").hidden = mode !== "bubbles";
  if (mode === "movers") { setTimeout(hLoad, 0); return; } if (mode === "most") { setTimeout(hMost, 0); return; }
  if (addr === "bubbles") addr = "";
  const ps = pads().filter((p) => p.name !== "Other" && p.top); const t = (addr && byAddr.get(addr.toLowerCase())) || bigToken || ps[0]?.top; if (!t) return; bigToken = t;
  $("hchips").innerHTML = ps.map((p) => { const pi = padInfo(p.name); return `<button class="chip${p.top.address === t.address ? " on" : ""}" data-hb="${p.top.address}"><i style="background:${pi.color}"></i>${esc(p.name)}<small>${esc(p.top.symbol)}</small></button>`; }).join("") + (ps.some((p) => p.top.address === t.address) ? "" : `<button class="chip on" data-hb="${t.address}">${esc(t.symbol)}</button>`);
  $("hbig-head").innerHTML = `${avatar(t)}<b>${esc(t.symbol)}</b><span>${esc(padName(t))} · ${num(t.holders)} holders${t.top10_pct != null ? ` · top10 ${t.top10_pct.toFixed(0)}%` : ""} · ${usd(mcUsd(t))} MC</span>`; $("hbig-open").href = `#coin=${t.address}`;
  const hk = t.address.toLowerCase(); const memo = holdMemo.get(hk);
  if (memo) bigBM.build(t, memo.rows, memo.tr, true); else $("hbig").classList.add("loading");
  try { const [rows, tr] = memo && Date.now() - memo.at < 60e3 ? [memo.rows, memo.tr] : await holdData(t.address); $("hbig").classList.remove("loading"); if (bigToken !== t) return; const r = bigBM.build(t, rows, tr, true); if (r && r.clusters) $("hbig-head").insertAdjacentHTML("beforeend", `<span> · ${r.clustered} wallets in ${r.clusters} bot cluster${r.clusters === 1 ? "" : "s"}</span>`); } catch {}
}
$("hchips").addEventListener("click", (e) => { const b = e.target.closest("[data-hb]"); if (b) location.hash = `holders=${b.dataset.hb}`; });
bigBM.onTap = (n) => { if (n) location.hash = `wallet=${n.id}`; };
let bmRows = [];
function bmBuild() { const t = cur; if (!t) return; const r = coinBM.build(t, bmRows, trades); if (r) $("bm-sub").textContent = `${r.holders} holders · ${r.clustered} in ${r.clusters} bot clusters · drag to pan, pinch or scroll to zoom`; }
function bmDraw() { coinBM.draw(); bigBM.draw(); }

coinBM.onTap = (n) => { if (!n) return; const a = n.id; toast(`<b>${esc(a)}</b><br><span style="color:var(--dim)">${(n.p * 100).toFixed(2)}% of supply${n.pool ? " · liquidity pool" : n.dev ? " · creator" : n.c >= 0 ? ` · bot cluster #${n.c + 1}` : ""}</span><div class="tb"><a href="#wallet=${a}">View wallet</a><button id="t-copy">Copy address</button>${C.explorer ? `<a href="${C.explorer.replace(/\/$/, "")}/address/${a}" target="_blank" rel="noopener">Explorer ↗</a>` : ""}</div>`, 8000); $("t-copy")?.addEventListener("click", () => { navigator.clipboard?.writeText(a).then(() => toast("Copied", 1500)).catch(() => {}); }); };
/* Ascend buybacks: buys made by the buyback wallet(s) in config (C.buyback) */
const BB = ((C.buyback && C.buyback.wallets) || []).map((a) => String(a).toLowerCase()).filter((a) => /^0x[0-9a-f]{40}$/.test(a));
const BBN = (C.buyback && C.buyback.name) || "Ascend";
let buybacks = [], bbBy = new Map(), bbAt = 0;
async function loadBuybacks(force) {
  if (!BB.length || (!force && Date.now() - bbAt < 60e3)) return;
  try { buybacks = await rest(`ely_trades?select=at,hype,token,trader,tx&side=eq.buy&trader=in.(${BB.join(",")})&order=at.desc&limit=1000`); } catch { return; }
  bbAt = Date.now(); bbBy = new Map();
  for (const b of buybacks) { const k = (b.token || "").toLowerCase(); const g = bbBy.get(k) || { hype: 0, n: 0, last: b.at }; g.hype += b.hype || 0; g.n++; bbBy.set(k, g); }
}
const bbB = (t) => (bbBy.has(t.address.toLowerCase()) ? `<em class="bbk" title="Bought back by ${esc(BBN)}">🔁<span> Buyback</span></em>` : "");
function bbList(f) {
  if (!BB.length) return `<div class="empty">${esc(BBN)} buys back coins launched on it with its protocol fees. Starting Nov 9, every buyback shows up here the moment it hits the chain.</div>`;
  const rows = f(buybacks);
  const tot = rows.reduce((s, b) => s + (b.hype || 0), 0), coins = new Set(rows.map((b) => b.token)).size;
  const head = `<div class="bbsum"><span>${esc(BBN)} bought back <b>${usd(tot * hypeUsd)}</b> (${tot.toFixed(2)} ${SYM})</span><span><b>${num(rows.length)}</b> buys</span><span><b>${num(coins)}</b> coins</span></div>`;
  return head + (rows.map((w) => { const t = byAddr.get(w.token.toLowerCase()); const g = bbBy.get(w.token.toLowerCase()); return `<div class="wrow" data-coin="${t.address}">${avatar(t)}<span style="min-width:0"><span class="t">${esc(t.symbol)}<i>${esc(padName(t))}</i></span><span class="s">bought back · ${usd((g?.hype || 0) * hypeUsd)} in total</span></span><span class="a"><b>${usd(w.hype * hypeUsd)}</b><span>${w.hype.toFixed(2)} ${SYM}</span></span><span class="tm">${ago(w.at)}</span></div>`; }).join("") || `<div class="empty">No buybacks yet.</div>`);
}
function padSheet() { let s = $("padsheet"); if (!s) { s = document.createElement("div"); s.id = "padsheet"; s.hidden = true; document.body.appendChild(s); } return s; }
function closePads() { const s = $("padsheet"); if (s && !s.hidden) { s.hidden = true; document.documentElement.classList.remove("whopen"); } }
function openPads() {
  const s = padSheet(); const ps = pads(); const all = { name: "All", coins: totAll || tokens.length };
  s.innerHTML = `<div class="whh"><div><b>Launchpads</b><small>Pick one to see only its coins</small></div><button class="whx" data-padclose aria-label="Close">✕</button></div><div class="pgl">${[all, ...ps].map((p) => `<button class="pgr${homePad === p.name ? " on" : ""}" data-padpick="${esc(p.name)}"><span>${p.name === "All" ? "" : `<i style="background:${padInfo(p.name).color}"></i>`}${esc(p.name)}${p.name === "All" ? "" : padTick(p.name)}</span><small>${num(p.coins)} coins</small></button>`).join("")}</div>`;
  s.hidden = false; document.documentElement.classList.add("whopen");
}
addEventListener("hashchange", closePads);
/* big buys that can't be real are dropped: copies of real coins, made-up market caps, coins paired with another token (their sizes are not in HYPE), a "buy" bigger than the whole coin, and the same trade twice */
function cleanWhales(list) {
  const seen = new Set();
  return (list || []).filter((w) => {
    const t = w.token && byAddr.get(w.token.toLowerCase()); if (!t) return false;
    if (copySet.has(t.address.toLowerCase()) || junk(t) || !quoteOk(t.whype)) return false;
    const v = w.hype * hypeUsd, mc = mcUsd(t); if (mc != null && mc > 0 && v > mc) return false;
    const k = `${w.tx}|${w.token}|${w.trader}|${w.hype}`; if (seen.has(k)) return false; seen.add(k); return true;
  });
}
const WH_MIN = 5000, whWallet = new Map();
const whSvg = `<svg class="whs" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#14308A" d="M1.6 12.6C1.6 8.8 5.2 6.4 9.6 6.4c3.6 0 6.4 1.9 8.1 4.6L21.6 8l.4 5.2-3.7.9c-1.6 3.2-4.9 4.9-8.9 4.9-4.5 0-7.8-2.7-7.8-6.4z"/><path fill="#2F55C8" d="M3 13.8c1.2 1.9 3.5 3 6.4 3 2.8 0 5.2-.9 6.6-2.7-2.6.5-8.5.8-13-.3z"/><circle cx="6.2" cy="11" r="1" fill="#fff"/><path fill="none" stroke="#14308A" stroke-width="1.3" stroke-linecap="round" d="M8.6 5c-.1-1.2.4-2 1.3-2.5M11.2 5.1c.2-1.1.9-1.8 1.9-2"/></svg>`;
const boltSvg = `<svg class="whs" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>`;
function openAuto() {
  const s = whSheet(); s.hidden = false; document.documentElement.classList.add("whopen");
  s.innerHTML = `<div class="whh"><div><b>${boltSvg} Auto Trade</b><small>Rules that trade for you</small></div><button class="whx" data-whclose aria-label="Close">✕</button></div><div class="atbox"><div class="atsoon">COMING SOON</div><h3>Set it once. Let it trade.</h3><ul><li>Take profit and stop loss on any coin</li><li>Limit buys at your price</li><li>Snipe new coins with safety filters</li><li>Run several coins at the same time</li></ul><p>Your funds stay in a vault that only you can withdraw from. Trading is risky and can lose money.</p></div>`;
}
function whSheet() { let s = $("whsheet"); if (!s) { s = document.createElement("div"); s.id = "whsheet"; s.hidden = true; document.body.appendChild(s); } return s; }
function closeWh() { const s = $("whsheet"); if (s && !s.hidden) { s.hidden = true; document.documentElement.classList.remove("whopen"); } }
async function openWhales() {
  const s = whSheet(); s.hidden = false; document.documentElement.classList.add("whopen");
  s.innerHTML = `<div class="whh"><div><b>${whSvg} Whales</b><small>Buys of ${usd(WH_MIN)}+ in the last 24h</small></div><button class="whx" data-whclose aria-label="Close">✕</button></div><div class="whl"><div class="empty">Loading…</div></div>`;
  const since = new Date(Date.now() - 86400e3).toISOString(); const minHype = WH_MIN / (hypeUsd || 40);
  let rows = []; try { rows = await rest(`ely_trades?select=at,hype,token,trader,tx&side=eq.buy&hype=gte.${minHype}&at=gte.${since}&order=hype.desc&limit=300`); } catch {}
  rows = cleanWhales(rows).filter((w) => w.hype * hypeUsd >= WH_MIN).slice(0, 40);
  if (s.hidden) return; const box = s.querySelector(".whl");
  if (!rows.length) { box.innerHTML = `<div class="empty">No buys over ${usd(WH_MIN)} in the last 24h.</div>`; return; }
  box.innerHTML = rows.map((w) => { const t = byAddr.get(w.token.toLowerCase()); return `<div class="whr" data-coin="${t.address}">${avatar(t)}<div class="whm"><span class="t"><b>${esc(t.symbol)}</b><i>${esc(padName(t))}</i></span><span class="s"><a href="#wallet=${w.trader}">${short(w.trader)}</a> · ${ago(w.at)} ago</span><span class="p" data-w="${w.trader}" data-t="${t.address}">Checking wallet…</span></div><div class="wha"><b>${usd(w.hype * hypeUsd)}</b><small>${w.hype.toFixed(0)} ${SYM}</small></div></div>`; }).join("");
  const wallets = [...new Set(rows.map((w) => w.trader))]; let i = 0;
  const fill = (wa, pos) => { s.querySelectorAll(`.p[data-w="${wa}"]`).forEach((el) => {
    const tok = byAddr.get(el.dataset.t.toLowerCase()), me = (pos || []).find((r) => String(r.token).toLowerCase() === el.dataset.t.toLowerCase());
    if (!pos || !tok) { el.textContent = ""; return; }
    let part = "";
    if (me) { const pnl = ((me.sold_hype || 0) + (me.held || 0) * (tok.price_hype || 0) - (me.bought_hype || 0)) * hypeUsd; const up = pnl >= 0; part = `<span class="${up ? "up" : "dn"}">${up ? "▲ +" : "▼ −"}${usd(Math.abs(pnl))} on this coin</span> · ${(me.held || 0) > 0 ? "still holding" : "sold out"}`; }
    const oth = pos.filter((r) => String(r.token).toLowerCase() !== el.dataset.t.toLowerCase() && (r.held || 0) > 0);
    const worth = oth.reduce((x, r) => x + (r.held || 0) * (byAddr.get(String(r.token).toLowerCase())?.price_hype || 0), 0) * hypeUsd;
    const more = oth.length ? `${oth.length} other coin${oth.length > 1 ? "s" : ""}${worth > 0 ? ` · ${usd(worth)}` : ""}` : "no other coins held";
    el.innerHTML = `${part}${part ? "<br>" : ""}<span class="mt">${more}</span>`; }); };
  await Promise.all(Array.from({ length: Math.min(5, wallets.length) }, async () => { while (i < wallets.length) { const wa = wallets[i++]; if (!whWallet.has(wa)) whWallet.set(wa, rest(`rpc/es_wallet?p_wallet=${wa}`).catch(() => null)); fill(wa, await whWallet.get(wa)); } }));
}
addEventListener("hashchange", closeWh);
let whales = [];
async function loadWhales() {
  const since = new Date(Date.now() - 86400e3).toISOString(); const minHype = Math.max(0.5, (C.whaleUsd || 1000) / (hypeUsd || 40));
  try { whales = cleanWhales(await rest(`ely_trades?select=at,hype,token,trader,tx&side=eq.buy&hype=gte.${minHype}&at=gte.${since}&order=hype.desc&limit=120`)); } catch { whales = []; }
  const items = whales.slice(0, 25).map((w) => { const t = w.token && byAddr.get(w.token.toLowerCase()); if (!t) return ""; return `<a href="#coin=${t.address}">${avatar(t)}<b>${usd(w.hype * hypeUsd)}</b> ${esc(t.symbol)} <span>${short(w.trader)} · ${esc(padName(t))} · ${ago(w.at)}</span></a>`; }).join("");

  const rows = (lim) => whales.slice(0, lim).map((w) => { const t = w.token && byAddr.get(w.token.toLowerCase()); if (!t) return ""; return `<div class="wrow" data-coin="${t.address}">${avatar(t)}<span style="min-width:0"><span class="t">${esc(t.symbol)}<i>${esc(padName(t))}</i></span><span class="s"><a href="#wallet=${w.trader}">${short(w.trader)}</a></span></span><span class="a"><b>${usd(w.hype * hypeUsd)}</b><span>${w.hype.toFixed(2)} ${SYM}</span></span><span class="tm">${ago(w.at)}</span></div>`; }).join("") || `<div class="empty">No big buys in the last 24h.</div>`;
  if (!$("whales").hidden) { $("whlist").innerHTML = rows(60); $("wh-sub").textContent = `${whales.length} buys over ${usd(C.whaleUsd || 1000)} in the last 24h, every launchpad.`; }
}
/* ---------- smart money + dev sells ---------- */
let smartBuys = [], smartBoard = [], devSells = [], smartAt = 0, smartErr = "";
const smRow = (w) => { const t = w.token && byAddr.get(w.token.toLowerCase()); if (!t) return ""; return `<div class="wrow" data-coin="${t.address}">${avatar(t)}<span style="min-width:0"><span class="t">${esc(t.symbol)}<i>${esc(padName(t))}</i></span><span class="s"><a href="#wallet=${w.trader}">${short(w.trader)}</a> · win ${Math.round((w.winrate || 0) * 100)}% · ${w.pnl >= 0 ? "+" : "−"}${usd(Math.abs(w.pnl) * hypeUsd)} this week</span></span><span class="a"><b>${usd(w.hype * hypeUsd)}</b><span>${w.hype.toFixed(2)} ${SYM}</span></span><span class="tm">${ago(w.at)}</span></div>`; };
const WH = new Map(); let whKey = "", bSort = "pnl";
async function loadHoldings() {
  const ws = smartBoard.map((w) => w.wallet); const key = ws.join(","); if (!ws.length || key === whKey) return; whKey = key;
  try { const r = await rest(`rpc/es_wallet_holdings?p_wallets=${encodeURIComponent("{" + ws.join(",") + "}")}`); WH.clear();
    for (const x of r) { const e = WH.get(x.wallet) || { total: x.total_hype || 0, items: [] }; e.items.push(x); WH.set(x.wallet, e); } } catch { whKey = ""; }
}
const holdHTML = (w) => { const e = WH.get(w.wallet); if (!e) return ""; const ic = e.items.filter((x) => x.value_hype > 0).slice(0, 5).map((x) => { const t = byAddr.get(x.token); return t ? avatar(t) : ""; }).join("");
  return `<span class="hold"><span class="hic">${ic}</span><em>worth ${usd(e.total * hypeUsd)}</em></span>`; };
const wl = (w, i) => `<div class="wl" data-wallet="${w.wallet}"><span class="rk${i < 3 ? " r" + (i + 1) : ""}">${i + 1}</span><span class="id" style="background:conic-gradient(from ${parseInt(w.wallet.slice(2, 6), 16) % 360}deg,${hue(w.wallet)},${hue(w.wallet.slice(-6))},${hue(w.wallet)})"></span><span style="min-width:0"><span class="a">${short(w.wallet)}</span><span class="s">${w.coins} coins · ${w.trades} trades · win ${Math.round((w.winrate || 0) * 100)}%${w.last_at ? " · " + ago(w.last_at) + " ago" : ""}</span>${holdHTML(w)}</span><span class="v"><b class="${w.pnl >= 0 ? "up" : "dn"}" style="color:var(--${w.pnl >= 0 ? "up" : "dn"})">${w.pnl >= 0 ? "+" : "−"}${usd(Math.abs(w.pnl) * hypeUsd)}</b><small>PnL 7d</small></span></div>`;
const boardRow = (w, i) => `<div class="wrow" data-wallet="${w.wallet}" style="cursor:pointer"><span class="av" style="background:${hue(w.wallet)};font-size:11px">${i + 1}</span><span style="min-width:0"><span class="t">${short(w.wallet)}</span><span class="s">${w.coins} coins · ${w.trades} trades · win ${Math.round((w.winrate || 0) * 100)}%</span></span><span class="a"><b class="${w.pnl >= 0 ? "" : "dn"}" style="${w.pnl < 0 ? "color:var(--dn)" : ""}">${w.pnl >= 0 ? "+" : "−"}${usd(Math.abs(w.pnl) * hypeUsd)}</b><span>PnL 7d</span></span><span class="tm">${w.last_at ? ago(w.last_at) : ""}</span></div>`;
const devRow = (d) => { const t = d.token && byAddr.get(d.token.toLowerCase()); if (!t) return ""; return `<div class="wrow" data-coin="${t.address}">${avatar(t)}<span style="min-width:0"><span class="t">${esc(t.symbol)}<i>${esc(padName(t))}</i></span><span class="s">creator ${short(d.creator)} sold ${d.pct_supply != null ? d.pct_supply.toFixed(2) + "% of supply" : ""}</span></span><span class="a"><b style="color:var(--dn)">−${usd(d.hype * hypeUsd)}</b><span>${d.hype.toFixed(2)} ${SYM}</span></span><span class="tm">${ago(d.at)}</span></div>`; };
async function loadSmart(force) {
  if (!force && Date.now() - smartAt < 60_000) { renderSmart(); return; } smartAt = Date.now();
  const r = await Promise.allSettled([rest("rpc/es_smart_buys?p_hours=24"), rest("rpc/es_smart_wallets?p_days=7&p_limit=50"), rest("rpc/es_dev_sells?p_hours=24")]);
  smartErr = r.filter((x) => x.status === "rejected").map((x) => String(x.reason?.message || x.reason)).join(", ");
  if (r[0].status === "fulfilled") smartBuys = r[0].value; if (r[1].status === "fulfilled") smartBoard = r[1].value; if (r[2].status === "fulfilled") devSells = r[2].value;
  renderSmart();
}
let smView = "buys";
function renderSmart() {
  const errBox = smartErr ? `<div class="empty err">Data query failed (${esc(smartErr)}). If this keeps happening the smart-money SQL is too slow or missing — run es_004.</div>` : ""; const buys = smartBuys.map(smRow).join("") || errBox || `<div class="empty">No smart-money buys in the last 24h yet.</div>`;
  if (!$("smart").hidden) $("smlist").innerHTML = smView === "buys" ? buys : smartBoard.map(boardRow).join("") || `<div class="empty">Not enough data yet.</div>`;
  if (!$("devs").hidden) $("devlist").innerHTML = devSells.map(devRow).join("") || `<div class="empty">No creator sells in the last 24h.</div>`;
}
$("sm-seg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; smView = b.dataset.s; $("sm-seg").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); renderSmart(); });


/* ---------- chain + wallet ---------- */
const CHAIN = { id: C.chainId, name: C.name, nativeCurrency: { name: SYM, symbol: SYM, decimals: 18 }, rpcUrls: { default: { http: C.rpcs } }, ...(C.explorer ? { blockExplorers: { default: { name: "Explorer", url: C.explorer } } } : {}) };
// Hook guard (Nov 10): some pool hooks keep a seller's whole payout unless the wallet is whitelisted (KPURR did
// this to a user). Known bad hooks are hidden and blocked; a hook whose code has the isWhitelist(address)
// selector is blocked too. The code check fails open.
const DENY_HOOKS = new Set(["0x423086612f5ffa9d9532241caffcf03124dfc144"]);
const hookMemo = new Map();
const hookDenied = (h) => !!h && DENY_HOOKS.has(String(h).toLowerCase());
const hookGated = (h) => { const a = String(h || "").toLowerCase(); if (!a || /^0x0+$/.test(a)) return Promise.resolve(false); if (DENY_HOOKS.has(a)) return Promise.resolve(true); if (!hookMemo.has(a)) hookMemo.set(a, pub.getCode({ address: a }).then((c) => !!c && c.toLowerCase().includes("c683630d")).catch(() => false)); return hookMemo.get(a); };
const pub = createPublicClient({ chain: CHAIN, transport: fallback(C.rpcs.map((u) => http(u, { timeout: 6000 }))) });
const POOL = "(uint8 venue,address target,address token,address hype,bool tokenIs0,uint24 fee,int24 tickSpacing,address hooks)";
const ROUTER_ABI = parseAbi([`function buy(${POOL} p, uint256 minOut, uint256 deadline) payable returns (uint256)`, `function sell(${POOL} p, uint256 amountIn, uint256 minOut, uint256 deadline) returns (uint256)`, `function quote(${POOL} p, bool isBuy, uint256 amountIn) returns (uint256)`, "error Quote(uint256 amountOut)"]);
const ERC20 = parseAbi(["function balanceOf(address) view returns (uint256)", "function allowance(address,address) view returns (uint256)", "function approve(address,uint256) returns (bool)", "function transfer(address,uint256) returns (bool)"]);
const ZERO = "0x0000000000000000000000000000000000000000";
/* a coin paired with another token (Montra's KNTQ pairs) can't be bought with HYPE in one step here: only HYPE-paired pools are tradable on the site */
let okQ = null, okQn = -1;
const quoteOk = (w) => { w = String(w || "").toLowerCase(); if (!w || /^0x0{40}$/.test(w)) return true; return !(C.tokenQuotes || []).some((q) => String(q).toLowerCase() === w); };
function poolArg(t) { if (isDol(t)) { const sa = sasaOf(t.hooks); return /^0x[0-9a-f]{40}$/i.test(t.address || "") ? { sasa: getAddress(sa.router), token: getAddress(t.address) } : null; } if (t.venue === "fourmeme") return C.fourMeme?.manager && /^0x[0-9a-f]{40}$/i.test(t.address || "") ? { fm: getAddress(C.fourMeme.manager), token: getAddress(t.address) } : null; if (t.venue === "curve") return C.curveRouter && /^0x[0-9a-f]{40}$/i.test(t.pool || "") && /^0x[0-9a-f]{40}$/i.test(t.address || "") ? { curve: getAddress(t.pool), token: getAddress(t.address) } : null; if (t.venue === "cl") return null; if (!quoteOk(t.whype)) return null; const v4 = t.venue === "v4"; const target = v4 ? t.manager : t.pool; if (!target || !/^0x[0-9a-f]{40}$/i.test(target) || t.whype == null) return null; return { venue: v4 ? 4 : 3, target: getAddress(target), token: getAddress(t.address), hype: getAddress(t.whype), tokenIs0: !!t.token_is0, fee: t.fee ?? 0, tickSpacing: t.tick_spacing ?? 0, hooks: getAddress(t.hooks || ZERO) }; }
function canTrade(t) { if (aggOn(t)) return true; return !isStock(t) && !!routerOf(t) && !!poolArg(t); }

let account = null;
const providers = []; addEventListener("eip6963:announceProvider", (e) => { if (!providers.some((p) => p.info.uuid === e.detail.info.uuid)) providers.push(e.detail); }); dispatchEvent(new Event("eip6963:requestProvider"));
let wcp = null; // WalletConnect provider (phones without a wallet in the browser)
const WC_ID = String(window.ES.wcProjectId || "").trim();
const eth = () => { const mm = providers.find((p) => /metamask/i.test(p.info.name)) || providers[0]; return mm?.provider || window.ethereum || wcp || null; };
async function wcInit() {
  if (wcp) return wcp; if (!WC_ID) return null;
  if (!window.__esWC) await new Promise((res, rej) => { const sc = document.createElement("script"); sc.src = "/wc.js?v=1"; sc.onload = res; sc.onerror = () => rej(new Error("Could not load the wallet connector.")); document.head.append(sc); });
  const ids = [...new Set([C.chainId, ...Object.values(CHAINS).map((x) => x.chainId), window.ES.chainId].filter(Boolean))];
  const rpcMap = {}; for (const [k, v] of Object.entries(CHAINS)) if (v.chainId && v.rpcs) rpcMap[v.chainId] = v.rpcs[0]; if (window.ES.chainId && window.ES.rpcs) rpcMap[window.ES.chainId] = window.ES.rpcs[0];
  const p = await window.__esWC.init({ projectId: WC_ID, chains: [1], optionalChains: ids, rpcMap, showQrModal: true, metadata: { name: "ElyScreener", description: "The live crypto screener", url: location.origin, icons: [location.origin + "/assets/icon-192.png"] } });
  wcp = p; try { p.on("accountsChanged", (a) => setAcct(a?.[0])); p.on("disconnect", () => setAcct(null)); p.on("connect", () => setTimeout(syncWallet, 50)); } catch {}
  return p;
}
// iOS reloads the page when you come back from the wallet app: a saved WalletConnect session is picked up again here
try { if (WC_ID && Object.keys(localStorage).some((k) => k.startsWith("wc@2:"))) setTimeout(() => { if (!window.ethereum && !providers.length) wcInit().then(() => syncWallet()).catch(() => {}); }, 900); } catch {}
/* wallet picker: open this page inside a wallet app's browser */
function walletSheet(here, full) {
  const u = encodeURIComponent(full);
  const W = [
    ["MetaMask", "#f6851b", `https://metamask.app.link/dapp/${here}`],
    ["Trust Wallet", "#3375bb", `https://link.trustwallet.com/open_url?coin_id=60&url=${u}`],
    ["Rabby", "#7084ff", `rabby://dapp?url=${u}`],
    ["Coinbase Wallet", "#0052ff", `https://go.cb-w.com/dapp?cb_url=${u}`],
    ["OKX Wallet", "#111111", `okx://wallet/dapp/url?dappUrl=${u}`],
    ["Bitget Wallet", "#00c2d4", `https://bkcode.vip?action=dapp&url=${u}`],
    ["Phantom", "#ab9ff2", `https://phantom.app/ul/browse/${u}?ref=${encodeURIComponent(location.origin)}`],
    ["TokenPocket", "#2980fe", `tpdapp://open?params=${encodeURIComponent(JSON.stringify({ url: full, chain: "ETH" }))}`],
    ["imToken", "#11c4d1", `imtokenv2://navigate/DappView?url=${u}`],
    ["Rainbow", "#ff5ca0", `https://rnbwapp.com/dapp?url=${u}`],
    ["SafePal", "#3f7bf5", `https://link.safepal.io/open_url?url=${u}`],
    ["Zerion", "#2962ef", `https://wallet.zerion.io/dapp?url=${u}`],
  ];
  document.getElementById("wsheet")?.remove();
  const el = document.createElement("div"); el.id = "wsheet"; el.className = "wsheet";
  el.innerHTML = `<div class="wbg" data-w="x"></div><div class="wbox" role="dialog" aria-label="Open in your wallet"><div class="whd"><b>Open in your wallet</b><button class="wx" data-w="x" aria-label="Close">✕</button></div><p class="wsub">Pick your wallet app. This page opens inside it, then tap Connect.</p><div class="wgrid">${W.map(([n, c, h]) => `<a class="wopt" href="${h}"><i style="background:${c}">${n[0]}</i><span>${n}</span></a>`).join("")}<button class="wopt wcopy" data-w="copy"><i>⧉</i><span>Copy link</span></button></div><p class="wnote">Other wallet? Tap Copy link, then paste it into your wallet's built-in browser.</p></div>`;
  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-w]"); if (!b) return;
    if (b.dataset.w === "x") { el.remove(); return; }
    try { await navigator.clipboard.writeText(full); b.querySelector("span").textContent = "Copied"; } catch { const t = document.createElement("textarea"); t.value = full; document.body.append(t); t.select(); try { document.execCommand("copy"); b.querySelector("span").textContent = "Copied"; } catch {} t.remove(); }
  });
  document.body.append(el);
}

async function connect() {
  if (SOLN) return solConnect();
  if (!eth() && WC_ID) {
    try { const p = await wcInit(); if (!p.session) await p.connect(); }
    catch (e) { const m = String(e?.message || e); if (!/closed|rejected|denied|cancel/i.test(m)) toast(esc(m.split("\n")[0].slice(0, 140))); return null; }
  }
  if (!eth()) {
    const mobile = /iphone|ipad|android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && innerWidth < 900);
    const cq = CHAIN_ID !== "elysium" ? "?chain=" + CHAIN_ID : ""; const here = location.host + location.pathname + cq + location.hash; const full = location.origin + location.pathname + cq + location.hash;
    if (mobile) walletSheet(here, full);
    else toast(`No wallet found. Install <a href="https://metamask.io" target="_blank" rel="noopener">MetaMask</a> or <a href="https://rabby.io" target="_blank" rel="noopener">Rabby</a>, then reload this page.`, 9000);
    return null; }
  const [a] = await eth().request({ method: "eth_requestAccounts" }); account = getAddress(a); $("connect").textContent = short(account); $("connect").classList.add("on"); refreshBal(); updateGo(); dispatchEvent(new Event("es-account")); return account;
}
// Which Elysium RPCs answer right now (checked from the visitor's own browser, newest block wins, fastest first). A wallet whose
// Elysium network points at a dead RPC fails every buy and sell with "RPC endpoint not found or unavailable": we detect that and
// offer the wallet a working address instead.
let rpcOk = null;
async function healthyRpcs() {
  if (rpcOk && Date.now() - rpcOk.at < 300000) return rpcOk.urls;
  const res = await Promise.all([...new Set(C.rpcs)].map(async (u) => {
    const t0 = Date.now(), ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 4000);
    try { const r = await fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] }), signal: ctl.signal }); const j = await r.json(); const n = parseInt(j?.result, 16); if (!n) throw 0; return { u, ms: Date.now() - t0, n }; }
    catch { return { u, ms: 1e9, n: 0 }; } finally { clearTimeout(to); }
  }));
  const best = Math.max(...res.map((x) => x.n));
  // our own failover address goes first (wallets get it), then the rest in config order
  const ok = res.filter((x) => x.n && x.n >= best - 50).map((x) => x.u).sort((p, q) => (q === C.walletRpc) - (p === C.walletRpc));
  const rest = res.map((x) => x.u).filter((u) => !ok.includes(u));
  rpcOk = { at: Date.now(), urls: [...ok, ...rest] };
  return rpcOk.urls;
}
let walletAliveAt = 0;
async function walletRpcAlive() {
  if (Date.now() - walletAliveAt < 60000) return true;
  try { const one = () => Promise.race([eth().request({ method: "eth_blockNumber" }), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 4000))]); await Promise.all([one(), one(), one()]); /* three at once: a node that throttles fails one of them */ walletAliveAt = Date.now(); return true; } catch { return false; }
}
async function addChain(hex, urls) {
  await eth().request({ method: "wallet_addEthereumChain", params: [{ chainId: hex, chainName: C.name, nativeCurrency: CHAIN.nativeCurrency, rpcUrls: urls.slice(0, 3), ...(C.explorer ? { blockExplorerUrls: [C.explorer] } : {}) }] });
}
async function ensureChain() {
  const hex = "0x" + C.chainId.toString(16);
  let cur = await eth().request({ method: "eth_chainId" });
  cur = typeof cur === "number" ? "0x" + cur.toString(16) : String(cur || "").toLowerCase(); // WalletConnect returns a number, injected wallets a hex string
  if (cur !== hex && Number(cur) !== C.chainId) {
    const urls = await healthyRpcs(); // only needed when the wallet has to add or switch the network
    try { await eth().request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex }] }); }
    catch (e) { if (e?.code === 4902 || /unrecognized|not added|4902|not approved/i.test(String(e?.message))) { await addChain(hex, urls); if (wcp && eth() === wcp) await eth().request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex }] }).catch(() => {}); } else throw e; }
  }
  if (!(await walletRpcAlive())) {
    // the wallet's saved address for this network is throttled or dead: hand it our working one (wallets take it with one tap), then re-check
    try { const u = await healthyRpcs(); await addChain(hex, [C.walletRpc, ...u.filter((x) => x !== C.walletRpc)].filter(Boolean)); walletAliveAt = 0; } catch {}
  }
  if (!(await walletRpcAlive())) {
    // no wallet prompts, nothing scary for the user: wait quietly for the network to come back
    let ok = false;
    for (let i = 0; i < 5 && !ok; i++) { await new Promise((r) => setTimeout(r, 3000)); ok = await walletRpcAlive(); }
    if (!ok) throw new Error("The network is busy right now. Please try again in a moment.");
  }
}
// iOS reloads the page when you come back from the wallet app: restore the connection silently, no popup
// Keep the page and the wallet in step, whatever the browser does (iOS reloads the page when you come back from the wallet, wallet
// browsers inject their provider a moment late, the balance can arrive before the coin is open): nothing here asks the user to do anything.
const wired = new WeakSet();
function setAcct(a) {
  const next = a ? getAddress(a) : null;
  if (next === account) return;
  bal.ok = false; account = next; $("connect").textContent = account ? short(account) : "Connect"; $("connect").classList.toggle("on", !!account);
  refreshBal(); updateGo(); dispatchEvent(new Event("es-account"));
}
async function syncWallet() {
  if (SOLN) return solSync();
  const e = eth(); if (!e) return;
  if (!wired.has(e)) { wired.add(e); e.on?.("accountsChanged", (a) => setAcct(a?.[0])); e.on?.("chainChanged", () => { walletAliveAt = 0; }); }
  try { const a = await e.request({ method: "eth_accounts" }); setAcct(a?.[0]); } catch {}
  if (account && cur && !bal.ok) refreshBal();
}
syncWallet(); [400, 1200, 3000].forEach((ms) => setTimeout(syncWallet, ms));
addEventListener("pageshow", syncWallet); addEventListener("focus", syncWallet);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") syncWallet(); });
addEventListener("eip6963:announceProvider", () => setTimeout(syncWallet, 50));
/* the page comes back from the wallet app (or wakes up) without its wallet: bring the saved connection back by itself, no extra tap */
const wcSaved = () => { try { return Object.keys(localStorage).some((k) => k.startsWith("wc@2:")); } catch { return false; } };
let reviveAt = 0;
async function reviveWallet() {
  if (SOLN || account || Date.now() - reviveAt < 2500) return; reviveAt = Date.now();
  try { if (!window.ethereum && !providers.length && WC_ID && wcSaved()) await wcInit(); await syncWallet(); } catch {}
}
[1500, 4000, 9000].forEach((ms) => setTimeout(reviveWallet, ms));
addEventListener("pageshow", reviveWallet); addEventListener("focus", reviveWallet); addEventListener("online", reviveWallet);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reviveWallet(); });
setInterval(() => { if (document.visibilityState === "visible" && account && cur) refreshBal(); }, 15000);
$("connect").addEventListener("click", () => { evLog("connect-click"); return connect().catch((e) => toast(esc(e?.message || "Could not connect"))); });

/* ---------- swap panel ---------- */
let bal = { hype: 0n, tok: 0n, ok: false };
async function refreshBal() {
  if (SOLN) return solRefreshBal();
  if (!account || !cur) { $("bal").textContent = account ? "" : "Connect to see balance"; return; }
  const who = account, coin = cur.address;
  for (let i = 0; i < 4; i++) {
    try { const [h, k] = await Promise.all([(isDol(cur) ? pub.readContract({ address: getAddress(DOL0.token), abi: ERC20, functionName: "balanceOf", args: [who] }) : pub.getBalance({ address: who })), pub.readContract({ address: getAddress(coin), abi: ERC20, functionName: "balanceOf", args: [who] })]); if (account === who && cur?.address === coin) { bal = { hype: h, tok: k, ok: true }; showBal(); } return true; } catch {}
    await new Promise((r) => setTimeout(r, 900 * (i + 1)));
  }
  if (account === who) { bal.ok = false; showBal(); }
  return false;
}
const showBal = () => { if (!account) return; if (!bal.ok) { $("bal").textContent = "Balance loading…"; return; } if (side === "buy" && bal.hype === 0n) { /* a wallet with none of the coin that pays for the trade and for gas: say so before the trade fails, and point to where to get it */ const sy = paySym(cur); $("bal").innerHTML = SOLN ? `<span style="color:#f0b429">No ${esc(sy)} in this wallet, send some to trade</span>` : `<a href="#bridge" style="color:#f0b429">No ${esc(sy)} on ${esc(C.name)}: get some ›</a>`; return; } $("bal").textContent = side === "buy" ? `Balance ${Number(formatUnits(bal.hype, dolD(cur))).toFixed(isDol(cur) ? 2 : 4)} ${paySym(cur)}` : `Balance ${num(Number(formatUnits(bal.tok, cur?.decimals ?? 18)))} ${cur?.symbol || ""}`; };
function setSide(s) { side = s; $("tab-buy").classList.toggle("on", s === "buy"); $("tab-sell").classList.toggle("on", s === "sell"); $("pay-t").innerHTML = s === "buy" ? `<i></i>${paySym(cur)}` : `<i style="background:${hue(cur?.symbol)}"></i>${esc(cur?.symbol || "")}`;
  $("quick").innerHTML = s === "buy" ? (isDol(cur) ? ["10", "50", "100", "500"] : C.quickEth || ["0.1", "0.5", "1", "5"]).map((v) => `<button data-v="${v}">${v}</button>`).join("") + `<button data-v="max">Max</button>` : ["25", "50", "75", "100"].map((v) => `<button data-v="p${v}">${v}%</button>`).join("");
  $("amt").value = ""; $("out").textContent = "—"; showBal(); updateGo(); }
$("tab-buy").addEventListener("click", () => setSide("buy")); $("tab-sell").addEventListener("click", () => setSide("sell"));
$("quick").addEventListener("click", async (e) => { const b = e.target.closest("button"); if (!b) return; const v = b.dataset.v; const dec = cur?.decimals ?? 18;
  if (account && !bal.ok && (v === "max" || v.startsWith("p"))) { b.disabled = true; await refreshBal(); b.disabled = false; if (!bal.ok) { toast("Could not read your balance. Please try again in a moment."); return; } }
  if (v === "max") $("amt").value = account ? (isDol(cur) ? Number(formatUnits(bal.hype, DOL0.decimals)).toFixed(2) : Math.max(0, Number(formatUnits(bal.hype, dolD(cur))) - (C.gasReserve ?? 0.01)).toFixed(C.gasReserve != null ? 6 : 4)) : "";
  else if (v.startsWith("p")) $("amt").value = account ? formatUnits((bal.tok * BigInt(v.slice(1))) / 100n, dec) : "";
  else $("amt").value = v; onAmt(); });
$("amt").addEventListener("input", onAmt);
let qTimer = 0, lastQuote = null;
function onAmt() { updateGo(); clearTimeout(qTimer); qTimer = setTimeout(doQuote, 250); }
function amountIn() {
  // parse the typed text itself (never via Number: it rounds long decimals UP, so "sell 100%" asked for more than the wallet holds and reverted)
  const raw = String($("amt").value || "").trim().replace(",", "."); if (!cur || !/^\d*\.?\d*$/.test(raw) || raw === "" || raw === ".") return 0n;
  const dec = side === "buy" ? dolD(cur) : cur.decimals ?? 18; let [w, f = ""] = raw.split("."); f = f.slice(0, dec);
  try { let v = parseUnits(`${w || "0"}${f ? "." + f : ""}`, dec); if (side === "sell" && account && bal && bal.tok != null && v > bal.tok) v = bal.tok; return v; } catch { return 0n; }
}
function findRevertData(e) { let c = e; for (let i = 0; c && i < 8; i++) { const d = c.data; if (typeof d === "string" && d.startsWith("0x")) return d; if (d && typeof d.data === "string") return d.data; c = c.cause; } const m = String(e?.message ?? "").match(/0x[0-9a-fA-F]{8,}/); return m ? m[0] : null; }
/* ---------- bonding-curve coins (Pons): one curve contract per coin, traded through our ArkhamCurveRouter (ETH in, ETH out) ---------- */
const CURVE_ABI = parseAbi(["function buy(address curve, uint256 minOut, uint256 deadline) payable returns (uint256)", "function sell(address curve, uint256 tokensIn, uint256 minOut, uint256 deadline) returns (uint256)"]);
const CURVE_VIEW = parseAbi(["function getReserves() view returns (uint256,uint256)", "function feeBps() view returns (uint256)"]);
const FAKE = "0x00000000000000000000000000000000000b0b0b";
async function quoteCurve(t, isBuy, amt) {
  const p = poolArg(t); if (!p || !p.curve || amt <= 0n) return null;
  const dl = BigInt(Math.floor(Date.now() / 1000) + 600);
  // exact: run the router's own buy / sell as an eth_call (a buy needs no wallet: a stand-in account is given ETH for the call)
  try {
    if (isBuy) {
      const from = account || FAKE;
      const r = await pub.request({ method: "eth_call", params: [{ from, to: C.curveRouter, value: "0x" + amt.toString(16), data: encodeFunctionData({ abi: CURVE_ABI, functionName: "buy", args: [p.curve, 0n, dl] }) }, "latest", account ? undefined : { [from]: { balance: "0x" + (10n ** 21n).toString(16) } }].filter((x) => x !== undefined) });
      if (!r || r.length < 4) throw 0;
      return BigInt(r);
    }
    if (account) {
      const allow = await pub.readContract({ address: p.token, abi: ERC20, functionName: "allowance", args: [account, C.curveRouter] });
      if (allow >= amt) { const r = await pub.request({ method: "eth_call", params: [{ from: account, to: C.curveRouter, data: encodeFunctionData({ abi: CURVE_ABI, functionName: "sell", args: [p.curve, amt, 0n, dl] }) }, "latest"] }); if (!r || r.length < 4) throw 0; return BigInt(r); }
    }
  } catch {}
  // estimate from the curve's reserves (the curve's own fee, our router fee; a launch-window tax is not included)
  try {
    const [rq, rt] = await pub.readContract({ address: p.curve, abi: CURVE_VIEW, functionName: "getReserves" });
    const cf = BigInt(await pub.readContract({ address: p.curve, abi: CURVE_VIEW, functionName: "feeBps" }).catch(() => 100n)), of = BigInt(C.curveFeeBps ?? 50);
    if (isBuy) { const net = (((amt * (10000n - of)) / 10000n) * (10000n - cf)) / 10000n; return (rt * net) / (rq + net); }
    const gross = (rq * amt) / (rt + amt); return (((gross * (10000n - cf)) / 10000n) * (10000n - of)) / 10000n;
  } catch { return null; }
}
/* ---------- Four.Meme coins (BNB Chain): bought and sold straight on Four.Meme's own TokenManager2 (its 1% fee, no extra fee from us) ---------- */
const FM_HELPER_ABI = parseAbi(["function tryBuy(address token, uint256 amount, uint256 funds) view returns (address tokenManager, address quote, uint256 estimatedAmount, uint256 estimatedCost, uint256 estimatedFee, uint256 amountMsgValue, uint256 amountApproval, uint256 amountFunds)", "function trySell(address token, uint256 amount) view returns (address tokenManager, address quote, uint256 funds, uint256 fee)"]);
const FM_ABI = parseAbi(["function buyTokenAMAP(address token, uint256 funds, uint256 minAmount) payable", "function sellToken(address token, uint256 amount)"]);
async function quoteFm(t, isBuy, amt) {
  const p = poolArg(t); if (!p || !p.fm || amt <= 0n || !C.fourMeme?.helper) return null;
  try {
    if (isBuy) { const r = await pub.readContract({ address: C.fourMeme.helper, abi: FM_HELPER_ABI, functionName: "tryBuy", args: [p.token, 0n, amt] }); return r[2] > 0n ? r[2] : null; }
    const r = await pub.readContract({ address: C.fourMeme.helper, abi: FM_HELPER_ABI, functionName: "trySell", args: [p.token, amt] });
    return r[2] > r[3] ? r[2] - r[3] : null;
  } catch { return null; }
}
async function fmSend(t, s, amt, p, go) {
  const q = await quoteFm(t, s === "buy", amt);
  if (q == null || q <= 0n) throw new Error("This coin can't be traded here right now (it may have moved to PancakeSwap). Try a smaller amount or trade it on Four.Meme.");
  const minOut = (q * BigInt(10000 - C.slippageBps)) / 10000n;
  if (s === "sell") {
    const allow = await pub.readContract({ address: p.token, abi: ERC20, functionName: "allowance", args: [account, p.fm] });
    if (allow < amt) { go.textContent = "Approve in wallet…"; const ah = await send({ to: p.token, data: encodeFunctionData({ abi: ERC20, functionName: "approve", args: [p.fm, (1n << 256n) - 1n] }) }); go.textContent = "Approving…"; await pub.waitForTransactionReceipt({ hash: ah, timeout: 120000 }); go.textContent = "Confirm in wallet…"; }
  }
  const data = s === "buy" ? encodeFunctionData({ abi: FM_ABI, functionName: "buyTokenAMAP", args: [p.token, amt, minOut] }) : encodeFunctionData({ abi: FM_ABI, functionName: "sellToken", args: [p.token, amt] });
  // dry run first: special Four.Meme coins (tax / X Mode) are refused here instead of failing in the wallet
  try { await pub.call({ account, to: p.fm, data, value: s === "buy" ? amt : undefined }); } catch { throw new Error("This coin can't be traded here (it needs Four.Meme's own page). Nothing was spent."); }
  return send({ to: p.fm, data, value: s === "buy" ? amt : undefined });
}
async function quote(t, isBuy, amt) {
  if (aggOn(t)) return aggQuote(t, isBuy, amt);
  if (t.venue === "fourmeme") return quoteFm(t, isBuy, amt);
  if (t.venue === "curve") return quoteCurve(t, isBuy, amt);
  if (isDol(t)) return quoteDol(t, isBuy, amt);
  const p = poolArg(t); if (!p || amt <= 0n) return null;
  try { const { result } = await pub.simulateContract({ address: routerOf(t), abi: ROUTER_ABI, functionName: "quote", args: [p, isBuy, amt] }); return result; }
  catch (e) { const d = findRevertData(e); if (d) { try { const r = decodeErrorResult({ abi: ROUTER_ABI, data: d }); if (r.errorName === "Quote") return r.args[0]; } catch {} } }
  if (!account) return null;
  try { const dl = BigInt(Math.floor(Date.now() / 1000) + 600); const { result } = isBuy ? await pub.simulateContract({ account, address: routerOf(t), abi: ROUTER_ABI, functionName: "buy", args: [p, 0n, dl], value: amt }) : await pub.simulateContract({ account, address: routerOf(t), abi: ROUTER_ABI, functionName: "sell", args: [p, amt, 0n, dl] }); return result; } catch { return null; }
}
/* ---------- dollar trading (sasa router): approve once, then buy / sell in one call ---------- */
const DOL_ABI = parseAbi(["function buy(address coin, uint256 usdcIn, uint256 minCoinsOut, address to, uint256 deadline) returns (uint256)", "function sell(address coin, uint256 coinsIn, uint256 minUsdcOut, address to, uint256 deadline) returns (uint256)"]);
async function quoteDol(t, isBuy, amt) {
  const p = poolArg(t); if (!p || amt <= 0n) return null;
  const px = (t.price_hype || 0) * (hypeUsd || 0); const dec = t.decimals ?? 18;
  if (account) { try { const allow = await pub.readContract({ address: isBuy ? getAddress(DOL0.token) : p.token, abi: ERC20, functionName: "allowance", args: [account, p.sasa] }); if (allow >= amt) { const { result } = await pub.simulateContract({ account, address: p.sasa, abi: DOL_ABI, functionName: isBuy ? "buy" : "sell", args: [p.token, amt, 0n, account, BigInt(Math.floor(Date.now() / 1000) + 600)] }); return result; } } catch {} }
  if (!(px > 0)) return null;
  try { return isBuy ? BigInt(Math.floor((Number(amt) / 10 ** DOL0.decimals / px) * 10 ** dec)) : BigInt(Math.floor((Number(amt) / 10 ** dec) * px * 10 ** DOL0.decimals)); } catch { return null; }
}
async function curveSend(t, s, amt, p, go) {
  const dl = BigInt(Math.floor(Date.now() / 1000) + 600);
  if (s === "sell") {
    const allow = await pub.readContract({ address: p.token, abi: ERC20, functionName: "allowance", args: [account, C.curveRouter] });
    if (allow < amt) { go.textContent = "Approve in wallet…"; const ah = await send({ to: p.token, data: encodeFunctionData({ abi: ERC20, functionName: "approve", args: [C.curveRouter, (1n << 256n) - 1n] }) }); go.textContent = "Approving…"; await pub.waitForTransactionReceipt({ hash: ah, timeout: 120000 }); go.textContent = "Confirm in wallet…"; }
  }
  const q = await quoteCurve(t, s === "buy", amt);
  if (q == null || q <= 0n) throw new Error("This trade can't go through right now. Try a smaller amount or wait a moment.");
  const minOut = (q * BigInt(10000 - C.slippageBps)) / 10000n;
  const data = s === "buy" ? encodeFunctionData({ abi: CURVE_ABI, functionName: "buy", args: [p.curve, minOut, dl] }) : encodeFunctionData({ abi: CURVE_ABI, functionName: "sell", args: [p.curve, amt, minOut, dl] });
  return send({ to: C.curveRouter, data, value: s === "buy" ? amt : undefined });
}
async function dolSend(t, s, amt, p, go) {
  const tokenIn = s === "buy" ? getAddress(DOL0.token) : p.token; const dl = BigInt(Math.floor(Date.now() / 1000) + 600);
  const allow = await pub.readContract({ address: tokenIn, abi: ERC20, functionName: "allowance", args: [account, p.sasa] });
  if (allow < amt) { go.textContent = "Approve in wallet…"; const ah = await send({ to: tokenIn, data: encodeFunctionData({ abi: ERC20, functionName: "approve", args: [p.sasa, (1n << 256n) - 1n] }) }); go.textContent = "Approving…"; await pub.waitForTransactionReceipt({ hash: ah, timeout: 120000 }); go.textContent = "Confirm in wallet…"; }
  let q; try { ({ result: q } = await pub.simulateContract({ account, address: p.sasa, abi: DOL_ABI, functionName: s, args: [p.token, amt, 0n, account, dl] })); } catch (e) { const m = String(e?.shortMessage || e?.message || ""); throw new Error(/balance|insufficient/i.test(m) ? `Not enough ${s === "buy" ? DOL0.symbol : t.symbol} for this trade.` : "This trade can't go through right now. Try a smaller amount or wait a moment."); }
  const minOut = (q * BigInt(10000 - C.slippageBps)) / 10000n;
  return send({ to: p.sasa, data: encodeFunctionData({ abi: DOL_ABI, functionName: s, args: [p.token, amt, minOut, account, dl] }) });
}
let noRoute = false, noLiq = false;
const qnum = (n) => (n >= 1000 ? num(n) : n >= 1 ? n.toFixed(3).replace(/\.?0+$/, "") : n > 0 ? Number(n.toPrecision(3)).toString() : "0");
async function doQuote() {
  const amt = amountIn(); lastQuote = null; noRoute = false; noLiq = false; if (!cur || amt <= 0n) { $("out").textContent = "—"; return; }
  $("out").textContent = "…"; const q = await quote(cur, side === "buy", amt); if (amountIn() !== amt) return;
  noLiq = q != null && q <= 0n; lastQuote = q; noRoute = aggOn(cur) && (q == null || noLiq); $("out").textContent = q == null || noLiq ? "no quote" : side === "buy" ? `${qnum(Number(formatUnits(q, cur.decimals ?? 18)))} ${cur.symbol}` : `${Number(formatUnits(q, dolD(cur))).toFixed(isDol(cur) ? 2 : 5)} ${paySym(cur)}`; updateGo();
}
function updateGo() { const b = $("go"); b.className = "gobtn" + (side === "sell" ? " sell" : ""); b.dataset.low = ""; if (cur?.mkt && !aggOn(cur)) { b.disabled = false; b.textContent = `Trade ${cur.symbol} on ${cur.launchpad}`; return; } if (!account) { b.textContent = "Connect wallet"; b.disabled = false; return; } if (cur && hookDenied(cur.hooks)) { b.disabled = true; b.textContent = "Trading off: risky contract"; return; } const amt = amountIn(); if (noRoute && aggOn(cur) && amt > 0n) { b.disabled = false; b.textContent = `No route here · open on ${cur.launchpad}`; return; } if (noLiq && amt > 0n) { b.disabled = true; b.textContent = "No liquidity right now"; return; } if (side === "buy" && amt > 0n && bal.ok && typeof bal.hype === "bigint" && amt > bal.hype) { /* more than the wallet holds: say so instead of letting the wallet fail */ b.disabled = false; b.dataset.low = "1"; b.textContent = SOLN ? `Not enough ${paySym(cur)}` : `Not enough ${paySym(cur)} · get some`; return; } b.disabled = amt <= 0n; b.textContent = amt <= 0n ? "Enter an amount" : `${side === "buy" ? "Buy" : "Sell"} ${cur?.symbol || ""}`; }
/* what visitors do before a trade: counted once per page view (no wallet address of anyone who has not connected, no amounts) so /ops can show where they stop */
const evSeen = new Set(); const evLog = (k) => { if (evSeen.has(k)) return; evSeen.add(k); try { eLog("quote", "ev:" + k); } catch {} };
$("go").addEventListener("click", async () => { evLog(`go ${side} ${cur?.mkt && !aggOn(cur) ? "external" : account ? "wallet" : "nowallet"}`); if (cur?.mkt && !aggOn(cur)) { window.open(mkLink(cur), "_blank", "noopener"); return; } if (!account) { await connect().catch((e) => toast(esc(e?.message || "Could not connect"))); return; } if ($("go").dataset.low === "1") { if (!SOLN) location.hash = "#bridge"; return; } if (noRoute && aggOn(cur) && amountIn() > 0n) { window.open(mkLink(cur), "_blank", "noopener"); return; } trade(cur, side, amountIn()).catch(() => {}); });
async function send(tx, gasFb = 600000n) { const gas = await Promise.race([pub.estimateGas({ account, ...tx }).then((g) => (g * 13n) / 10n), new Promise((_, rej) => setTimeout(rej, 2500))]).catch(() => gasFb); const req = () => eth().request({ method: "eth_sendTransaction", params: [{ from: account, to: tx.to, data: tx.data, value: tx.value ? "0x" + tx.value.toString(16) : undefined, gas: "0x" + gas.toString(16) }] });
  /* the wallet sometimes forgets this site's permission (4100 "not authorized"): ask for it again quietly and retry once, so the person never has to dig through wallet settings */
  try { return await req(); } catch (e) { if (e?.code === 4100 || /not been authorized/i.test(String(e?.message || ""))) { eLog("err", "wallet 4100, re-asking permission"); let a2; try { [a2] = await eth().request({ method: "eth_requestAccounts" }); } catch {} if (a2 && getAddress(a2) === account) { try { return await req(); } catch (e2) { if (e2?.code === 4100 || /not been authorized/i.test(String(e2?.message || ""))) { eLog("err", "wallet 4100 persists, asking wallet_requestPermissions"); try { await eth().request({ method: "wallet_requestPermissions", params: [{ eth_accounts: {} }] }); return await req(); } catch (e3) { if (e3?.code === 4001) throw e3; } } else throw e2; } } else if (a2) { setAcct(a2); throw new Error("Your wallet is on a different account now. Switched to it, tap again."); } throw new Error("Your wallet needs to reconnect to this site. Tap Connect, approve, then try again."); } throw e; } }
async function trade(t, s, amt) {
  if (aggOn(t)) return aggTrade(t, s, amt);
  if (t?.mkt) { window.open(mkLink(t), "_blank", "noopener"); return; }
  if (!t || amt <= 0n) return; if (await hookGated(t.hooks)) { toast("Trading is off for this coin: its contract can keep a seller\u2019s payout."); updateGo(); return; } const p = poolArg(t); if (!p) { toast("This pool can't be traded here yet."); return; }
  const go = $("go"); go.disabled = true; go.textContent = "Confirm in wallet…";
  eLog("try", "");
  try {
    await ensureChain();
    const q = lastQuote ?? (await quote(t, s === "buy", amt)); const minOut = q ? (q * BigInt(10000 - C.slippageBps)) / 10000n : 0n; const dl = BigInt(Math.floor(Date.now() / 1000) + 600);
    let hash;
    if (p.fm) hash = await fmSend(t, s, amt, p, go);
    else if (p.curve) hash = await curveSend(t, s, amt, p, go);
    else if (isDol(t)) hash = await dolSend(t, s, amt, p, go);
    else if (s === "buy") { const bd0 = encodeFunctionData({ abi: ROUTER_ABI, functionName: "buy", args: [p, minOut, dl] }); await simRevert(routerOf(t), bd0, amt, t, s); hash = await send({ to: routerOf(t), data: bd0, value: amt }); }
    else {
      const allow = await pub.readContract({ address: p.token, abi: ERC20, functionName: "allowance", args: [account, routerOf(t)] });
      if (allow < amt) { go.textContent = "Approve in wallet…"; const ah = await send({ to: p.token, data: encodeFunctionData({ abi: ERC20, functionName: "approve", args: [routerOf(t), (1n << 256n) - 1n] }) }); go.textContent = "Approving…"; await pub.waitForTransactionReceipt({ hash: ah, timeout: 120000 }); go.textContent = "Confirm in wallet…"; }
      const sd0 = encodeFunctionData({ abi: ROUTER_ABI, functionName: "sell", args: [p, amt, minOut, dl] }); await simRevert(routerOf(t), sd0, undefined, t, s); hash = await send({ to: routerOf(t), data: sd0 });
    }
    go.textContent = "Sending…"; toast(C.explorer ? `Sent · <a href="${C.explorer}/tx/${hash}" target="_blank" rel="noopener">view</a>` : "Sent · waiting for confirmation…", 8000);
    const r = await pub.waitForTransactionReceipt({ hash, timeout: 120000 });
    if (r.status !== "success") throw new Error("Trade failed on chain. Nothing was spent except gas.");
    if (!DOL0 && PFX === "ely_") try { fetch(`${C.api}/rpc/es_swap_log`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ p_tx: hash, p_wallet: account }), keepalive: true }).catch(() => {}); } catch {}
    toast(`${s === "buy" ? "Bought" : "Sold"} ${t.symbol} ✓` + (C.explorer ? ` · <a href="${C.explorer}/tx/${hash}" target="_blank" rel="noopener">view</a>` : ""), 8000);
    $("amt").value = ""; $("out").textContent = "—"; refreshBal(); setTimeout(refresh, 4000);
  } catch (e) {
    const m = String(e?.shortMessage || e?.message || e); eLog(/rejected|denied|cancel/i.test(m) || e?.code === 4001 ? "cancel" : "err", m); toast(/rejected|denied|cancel/i.test(m) ? "Cancelled." : /insufficient funds/i.test(m) ? (isDol(t) ? `Not enough ${SYM} for network fees.` : `Not enough ${SYM} for this trade and gas.`) : /slippage|minOut|TooLittle/i.test(m) ? "Price moved. Try again." : esc(m.split("\n")[0].slice(0, 140)));
  } finally { go.disabled = false; updateGo(); }
}
/* ---------- any coin on a chain without our own router (Arbitrum, Monad, Arc, HyperEVM): the best route across every exchange (KyberSwap's free aggregator), sent from the user's own wallet ---------- */
const AGG = C.agg || "", AGG_API = "https://aggregator-api.kyberswap.com/", AGG_NAT = "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE";
const aggOn = (t) => (SOLN || !!AGG || v4On(t) || v3On(t)) && !!t?.mkt;
const AGG_H = { "x-client-id": "elyscreener" };
let lastRoute = null;
async function aggJson(url, opt) { let j = null, st = 0; for (let i = 0; i < 3; i++) { try { const r = await fetch(url, opt); st = r.status; j = await r.json().catch(() => null); if (r.status !== 429 && r.status < 500) break; } catch {} await new Promise((x) => setTimeout(x, 500 * (i + 1))); } return { j, st }; }
async function aggRoute(t, isBuy, amt) {
  const tin = isBuy ? AGG_NAT : t.address, tout = isBuy ? t.address : AGG_NAT;
  const fee = /^0x[0-9a-fA-F]{40}$/.test(C.feeTo || "") && C.feeBps > 0 ? `&feeAmount=${C.feeBps}&isInBps=true&chargeFeeBy=${isBuy ? "currency_in" : "currency_out"}&feeReceiver=${C.feeTo}` : "";
  const { j, st } = await aggJson(`${AGG_API}${AGG}/api/v1/routes?tokenIn=${tin}&tokenOut=${tout}&amountIn=${amt}${fee}`, { headers: AGG_H });
  const d = j?.data; if (!d?.routeSummary) throw new Error(st === 429 ? "Busy right now. Try again in a moment." : "No route for this coin and amount right now.");
  return d;
}
async function aggQuote(t, isBuy, amt) { if (SOLN) return jupQuote(t, isBuy, amt); t.viaV4 = false; t.viaV3 = false; if (AGG) { try { await aggDecimals(t); const d = await aggRoute(t, isBuy, amt); lastRoute = d; return BigInt(d.routeSummary.amountOut); } catch (e) { lastRoute = null; if (!v4On(t) && !v3On(t)) { qLog(e); return null; } } } if (v4On(t)) { const q = await v4Quote(t, isBuy, amt); if (q != null) t.viaV4 = true; return q; } if (v3On(t)) { const q = await v3Quote(t, isBuy, amt); if (q != null) t.viaV3 = true; return q; } return null; }
const DEC_ABI = parseAbi(["function decimals() view returns (uint8)"]);
async function aggDecimals(t) { if (SOLN) return jupDecimals(t); if (t.decDone) return; try { const d = await pub.readContract({ address: getAddress(t.address), abi: DEC_ABI, functionName: "decimals" }); t.decimals = Number(d); t.decDone = true; } catch {} }
const xLog = (hash, usd, s) => { try { fetch(`${C.api}/rpc/es_xswap_log`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ p_chain: PFX.replace(/_$/, ""), p_tx: String(hash), p_wallet: String(account || ""), p_usd: Math.round((Number(usd) || 0) * 100) / 100, p_side: s }), keepalive: true }).catch(() => {}); } catch {} };
/* dry-run the trade first: if the chain would revert it, stop before the wallet spends gas, and log the reason */
async function simRevert(to, data, value, t, s) { try { await pub.call({ account, to, data, value }); } catch (e) { const m = String(e?.shortMessage || e?.message || ""); if (/revert|execution|custom error|reason/i.test(m) && !/rate|timeout|fetch|network|HTTP|429|limit exceeded/i.test(m)) { eLog("err", "ely sim " + (t?.symbol || "") + " " + s + " " + m.split("\n")[0].slice(0, 140)); throw new Error("This coin can't be traded right now (the swap was refused before sending). Nothing was spent."); } } }
let stallT = 0;
const eLog = (stage, msg) => { if (stage === "try") { clearTimeout(stallT); stallT = setTimeout(() => { try { const g = $("go"); if (g && g.disabled && /in wallet/i.test(g.textContent)) { toast("Still waiting for your wallet. Open your wallet app and confirm. Nothing has been sent yet.", 12000); eLog("err", "stall: no wallet response in 30s"); } } catch {} }, 30000); } try { fetch(`${C.api}/rpc/es_err_log`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ p_chain: (() => { try { return localStorage.getItem("es-test") === "1" ? "test" : PFX.replace(/_$/, ""); } catch { return PFX.replace(/_$/, ""); } })(), p_stage: stage, p_msg: String(msg || "").slice(0, 200), p_wallet: String(account || "") }), keepalive: true }).catch(() => {}); } catch {} };
/* every problem a visitor hits (launching a coin, promoting a coin or a launchpad, a script error) is written to the same error list as trade errors, so it shows up on /ops and gets fixed */
const esErrSeen = new Map();
window.esErr = (area, e) => { try { const m = String(e?.shortMessage || e?.message || e || "").split("\n")[0].slice(0, 150); if (!m || /rejected|denied|cancel|user closed/i.test(m) || e?.code === 4001) return; const k = area + m, now = Date.now(); if (now - (esErrSeen.get(k) || 0) < 60000) return; esErrSeen.set(k, now); eLog("err", area + ": " + m); } catch {} };
addEventListener("error", (ev) => { try { const f = String(ev.filename || ""); if (f && !f.startsWith(location.origin)) return; if (/ResizeObserver|Script error/i.test(String(ev.message))) return; window.esErr("js", `${ev.message} @${f.split("/").pop()}:${ev.lineno}:${ev.colno}`); } catch {} });
addEventListener("unhandledrejection", (ev) => { try { const r = ev.reason; const m = String(r?.message || r || ""); if (/Failed to fetch|NetworkError|Load failed|aborted/i.test(m)) return; const fr = String(r?.stack || "").split("\n").slice(1, 3).map((x) => x.trim().replace(/^at /, "").replace(/https?:\/\/[^/]+/, "").slice(-60)).join(" < "); window.esErr("js", m + (fr ? " | " + fr : "")); } catch {} });
let qLogAt = 0; const qLog = (e) => { if (Date.now() - qLogAt > 30000) { qLogAt = Date.now(); eLog("quote", e?.message || e); } };
async function aggTrade(t, s, amt) {
  if (SOLN) return jupTrade(t, s, amt);
  if (v4On(t) && (!AGG || t.viaV4)) return v4Trade(t, s, amt);
  if (v3On(t) && (!AGG || t.viaV3)) return v3Trade(t, s, amt);
  if (!t || amt <= 0n) return; const go = $("go"); go.disabled = true; go.textContent = "Confirm in wallet…";
  eLog("try", "");
  try {
    await ensureChain(); await aggDecimals(t);
    const d = await aggRoute(t, s === "buy", amt); const rs = d.routeSummary;
    const inU = Number(rs.amountInUsd), outU = Number(rs.amountOutUsd); if (inU > 5 && outU < inU * 0.85) throw new Error(`Price impact is too high (${Math.round((1 - outU / inU) * 100)}%). Try a smaller amount.`);
    const { j: b } = await aggJson(`${AGG_API}${AGG}/api/v1/route/build`, { method: "POST", headers: { ...AGG_H, "content-type": "application/json" }, body: JSON.stringify({ routeSummary: rs, sender: account, recipient: account, slippageTolerance: C.slippageBps || 300, deadline: Math.floor(Date.now() / 1000) + 600, source: "elyscreener" }) });
    const bd = b?.data; if (!bd?.data || !bd.routerAddress) throw new Error("No route for this coin and amount right now.");
    const router = getAddress(bd.routerAddress);
    if (s === "sell") {
      const allow = await pub.readContract({ address: getAddress(t.address), abi: ERC20, functionName: "allowance", args: [account, router] });
      if (allow < amt) { go.textContent = "Approve in wallet…"; const ah = await send({ to: getAddress(t.address), data: encodeFunctionData({ abi: ERC20, functionName: "approve", args: [router, (1n << 256n) - 1n] }) }); go.textContent = "Approving…"; await pub.waitForTransactionReceipt({ hash: ah, timeout: 120000 }); go.textContent = "Confirm in wallet…"; }
    }
    const gasFb = bd.gas ? (BigInt(bd.gas) * 13n) / 10n : 1200000n;
    const hash = await send({ to: router, data: bd.data, value: s === "buy" ? BigInt(bd.transactionValue || amt) : undefined }, gasFb);
    go.textContent = "Sending…"; toast(C.explorer ? `Sent · <a href="${C.explorer}/tx/${hash}" target="_blank" rel="noopener">view</a>` : "Sent · waiting for confirmation…", 8000);
    const r = await pub.waitForTransactionReceipt({ hash, timeout: 120000 });
    if (r.status !== "success") throw new Error("Trade failed on chain. Nothing was spent except gas.");
    xLog(hash, inU, s);
    toast(`${s === "buy" ? "Bought" : "Sold"} ${t.symbol} ✓` + (C.explorer ? ` · <a href="${C.explorer}/tx/${hash}" target="_blank" rel="noopener">view</a>` : ""), 8000);
    $("amt").value = ""; $("out").textContent = "—"; refreshBal();
  } catch (e) {
    const m = String(e?.shortMessage || e?.message || e); eLog(/rejected|denied|cancel/i.test(m) || e?.code === 4001 ? "cancel" : "err", m); toast(/rejected|denied|cancel/i.test(m) ? "Cancelled." : /insufficient funds/i.test(m) ? `Not enough ${SYM} for this trade and gas.` : /slippage|too little|return amount/i.test(m) ? "Price moved. Try again." : esc(m.split("\n")[0].slice(0, 140)));
  } finally { go.disabled = false; updateGo(); }
}

/* ---------- Uniswap v4 direct swaps: coins whose market is a v4 pool, on every chain that has Uniswap's v4 contracts. The swap is sent from the user's own wallet through Uniswap's Universal Router (native coin -> [connector pool] -> coin). ---------- */
const V4Z = "0x0000000000000000000000000000000000000000", P2 = "0x000000000022D473030F116dDEE9F6B43aC78BA3";
const v4On = (t) => !!t?.mkt && !SOLN && !!C.v4 && /uniswap v4/i.test(t.launchpad || "");
const V4_FT = [[100, 1], [200, 4], [400, 8], [500, 10], [2500, 50], [3000, 60], [10000, 200], [0, 1], [0, 10], [0, 60], [0, 200], [300, 6], [1000, 20], [5000, 100], [30000, 600], [20000, 400], [50000, 1000], [100000, 2000]];
const V4_FEES = [0, 100, 200, 300, 400, 500, 1000, 1500, 2500, 3000, 5000, 10000, 15000, 20000, 30000, 50000, 100000], V4_TS = [1, 2, 4, 8, 10, 16, 32, 50, 60, 64, 100, 128, 200, 256, 500, 1000];
const V4_PKEY = [{ type: "address" }, { type: "address" }, { type: "uint24" }, { type: "int24" }, { type: "address" }];
const v4Sort = (a, b) => (a.toLowerCase() < b.toLowerCase() ? [a, b] : [b, a]);
const v4Id = (a, b, f, ts, h) => { const [c0, c1] = v4Sort(a, b); return keccak256(encodeAbiParameters(V4_PKEY, [c0, c1, f, ts, h || V4Z])); };
const v4Rpc = (method, params) => pub.request({ method, params });
const V4_QABI = parseAbi(["function quoteExactInput((address exactCurrency,(address intermediateCurrency,uint24 fee,int24 tickSpacing,address hooks,bytes hookData)[] path,uint128 exactAmount) params) returns (uint256 amountOut,uint256 gasEstimate)"]);
const V4_EXE = parseAbi(["function execute(bytes commands, bytes[] inputs, uint256 deadline) payable"]);
const P2_ABI = parseAbi(["function allowance(address,address,address) view returns (uint160 amount,uint48 expiration,uint48 nonce)", "function approve(address token,address spender,uint160 amount,uint48 expiration)"]);
const V4_PK = [{ name: "intermediateCurrency", type: "address" }, { name: "fee", type: "uint24" }, { name: "tickSpacing", type: "int24" }, { name: "hooks", type: "address" }, { name: "hookData", type: "bytes" }];
async function v4Other(t) {
  if (t.v4o) return t.v4o;
  if (t.qaddr) return (t.v4o = t.qaddr);
  const r = await gtGet(`networks/${t.mkNet}/pools/${t.pool}`); const j = await r.json(); const rel = j?.data?.relationships || {}; const ids = [rel.base_token?.data?.id, rel.quote_token?.data?.id].map((x) => String(x || "").slice(String(x || "").lastIndexOf("_") + 1).toLowerCase());
  const o = ids.find((x) => x && x !== String(t.address).toLowerCase()); if (!o) throw new Error("no pair"); return (t.v4o = o);
}
async function v4Key(t) {
  if (t.v4k) return t.v4k;
  const ck = "es-v4k:" + PFX + String(t.pool).toLowerCase(); try { const c = JSON.parse(localStorage.getItem(ck) || "null"); if (c?.fee != null) return (t.v4k = c); } catch {}
  const coin = String(t.address).toLowerCase(), o = await v4Other(t), id = String(t.pool).toLowerCase(); let key = null;
  for (const oc of [o, V4Z]) for (const f of V4_FEES) for (const ts of V4_TS) { if (v4Id(coin, oc, f, ts, V4Z) === id) { key = { other: oc, fee: f, ts, hooks: V4Z }; break; } if (key) break; }
  if (!key) { // pools with a hook: read the pool's Initialize event from the PoolManager (newest blocks first)
    const head = parseInt(await v4Rpc("eth_blockNumber", []), 16), step = 9000000, jobs = [];
    for (let i = 0; i < 6; i++) { const to = head - i * step, from = Math.max(0, to - step + 1); if (to < 0) break; jobs.push(v4Rpc("eth_getLogs", [{ fromBlock: "0x" + from.toString(16), toBlock: "0x" + to.toString(16), address: C.v4.pm, topics: [null, id] }]).catch(() => [])); }
    for (const logs of await Promise.all(jobs)) { const l = (logs || []).find((x) => x.topics?.length >= 4 && x.topics[1].toLowerCase() === id); if (l) { const c0 = "0x" + l.topics[2].slice(26), c1 = "0x" + l.topics[3].slice(26), d = l.data.slice(2), w = (n) => d.slice(n * 64, n * 64 + 64); const sgn = (h) => { let v = BigInt("0x" + h) & 0xffffffn; return Number(v >= 0x800000n ? v - 0x1000000n : v); }; key = { other: c0.toLowerCase() === coin ? c1 : c0, fee: Number(BigInt("0x" + w(0))), ts: sgn(w(1)), hooks: "0x" + w(2).slice(24) }; break; } }
  }
  if (!key) throw new Error("This Uniswap v4 pool can't be traded here yet.");
  if (key.hooks !== V4Z) { const bits = parseInt(key.hooks.slice(-4), 16); if (bits & 0xc) throw new Error("This pool's hook can change swap amounts, so it isn't traded here."); }
  try { localStorage.setItem(ck, JSON.stringify(key)); } catch {}
  return (t.v4k = key);
}
/* native coin -> the pair's other currency: one hop when the pool is native-paired, else through the deepest native pool */
async function v4Conns(o) {
  if (o === V4Z) return [];
  C.v4.cn = C.v4.cn || {}; if (C.v4.cn[o] && Date.now() - C.v4.cn[o].at < 600e3) return C.v4.cn[o].l;
  const calls = V4_FT.map(([f, ts]) => ({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: C.v4.sv, data: "0xfa6793d5" + v4Id(V4Z, o, f, ts, V4Z).slice(2) }, "latest"] }));
  calls.forEach((c, i) => (c.id = i)); let res = []; try { res = await fetch(C.rpcs[0], { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(calls) }).then((r) => r.json()); } catch {}
  const l = []; for (const r of Array.isArray(res) ? res : []) { try { if (r.result && BigInt(r.result) > 0n) l.push({ fee: V4_FT[r.id][0], ts: V4_FT[r.id][1], liq: BigInt(r.result) }); } catch {} }
  l.sort((a, b) => (b.liq > a.liq ? 1 : -1)); C.v4.cn[o] = { at: Date.now(), l: l.slice(0, 3) }; return C.v4.cn[o].l;
}
const v4Hop = (cur, fee, ts, hooks) => ({ intermediateCurrency: cur, fee, tickSpacing: ts, hooks: hooks || V4Z, hookData: "0x" });
function v4Path(t, key, conn, isBuy) { // returns { cin, path }
  const coin = getAddress(t.address); const o = key.other === V4Z ? V4Z : getAddress(key.other);
  if (isBuy) return { cin: V4Z, path: o === V4Z ? [v4Hop(coin, key.fee, key.ts, key.hooks)] : [v4Hop(o, conn.fee, conn.ts), v4Hop(coin, key.fee, key.ts, key.hooks)] };
  return { cin: coin, path: o === V4Z ? [v4Hop(V4Z, key.fee, key.ts, key.hooks)] : [v4Hop(o, key.fee, key.ts, key.hooks), v4Hop(V4Z, conn.fee, conn.ts)] };
}
async function v4QuotePath(cin, path, amt) { const data = encodeFunctionData({ abi: V4_QABI, functionName: "quoteExactInput", args: [{ exactCurrency: cin, path, exactAmount: amt }] }); const r = await v4Rpc("eth_call", [{ to: C.v4.qt, data }, "latest"]); return BigInt("0x" + String(r).slice(2, 66)); }
async function v4Best(t, isBuy, amt) {
  const key = await v4Key(t), o = key.other; const conns = o === V4Z ? [null] : await v4Conns(o); if (!conns.length) throw new Error("No route for this coin right now.");
  let best = null; for (const conn of conns) { try { const { cin, path } = v4Path(t, key, conn, isBuy); const out = await v4QuotePath(cin, path, amt); if (out > 0n && (!best || out > best.out)) best = { out, cin, path, conn, key }; } catch {} }
  if (!best) throw new Error("No route for this coin and amount right now."); return best;
}
async function v4Quote(t, isBuy, amt) { try { await aggDecimals(t); const b = await v4Best(t, isBuy, amt); return b.out; } catch (e) { qLog(e); return null; } }
function v4Calldata(b, amt, minOut, slip) {
  const pk = (x) => x; const pathT = { name: "path", type: "tuple[]", components: V4_PK };
  const swap = slip ? encodeAbiParameters([{ type: "tuple", components: [{ name: "currencyIn", type: "address" }, pathT, { name: "maxHopSlippage", type: "uint256[]" }, { name: "amountIn", type: "uint128" }, { name: "amountOutMinimum", type: "uint128" }] }], [{ currencyIn: b.cin, path: b.path, maxHopSlippage: [], amountIn: amt, amountOutMinimum: minOut }])
    : encodeAbiParameters([{ type: "tuple", components: [{ name: "currencyIn", type: "address" }, pathT, { name: "amountIn", type: "uint128" }, { name: "amountOutMinimum", type: "uint128" }] }], [{ currencyIn: b.cin, path: b.path, amountIn: amt, amountOutMinimum: minOut }]);
  const cout = b.path[b.path.length - 1].intermediateCurrency;
  const settle = encodeAbiParameters([{ type: "address" }, { type: "uint128" }], [b.cin, amt]), take = encodeAbiParameters([{ type: "address" }, { type: "uint128" }], [cout, minOut]);
  const inp = encodeAbiParameters([{ type: "bytes" }, { type: "bytes[]" }], ["0x070c0f", [swap, settle, take]]);
  return encodeFunctionData({ abi: V4_EXE, functionName: "execute", args: ["0x10", [inp], BigInt(Math.floor(Date.now() / 1000) + 600)] });
}
async function v4Trade(t, s, amt) {
  if (!t || amt <= 0n) return; const go = $("go"); go.disabled = true; go.textContent = "Confirm in wallet…"; eLog("try", "v4");
  try {
    await ensureChain(); await aggDecimals(t); const isBuy = s === "buy";
    const b = await v4Best(t, isBuy, amt); const slipBps = BigInt(C.slippageBps || 300), minOut = (b.out * (10000n - slipBps)) / 10000n;
    const px = Number(t.px_usd) || 0, dec = Number(t.decimals) || 18;
    if (px > 0 && MKNAT > 0) { const tokU = (Number(formatUnits(isBuy ? b.out : amt, dec)) || 0) * px, natU = (Number(formatUnits(isBuy ? amt : b.out, 18)) || 0) * MKNAT; const inU = isBuy ? natU : tokU, outU = isBuy ? tokU : natU; if (inU > 5 && outU < inU * 0.8) throw new Error(`Price impact is too high (${Math.round((1 - outU / inU) * 100)}%). Try a smaller amount.`); }
    if (!isBuy) {
      const tok = getAddress(t.address);
      const a1 = await pub.readContract({ address: tok, abi: ERC20, functionName: "allowance", args: [account, P2] });
      if (a1 < amt) { go.textContent = "Approve in wallet…"; const h = await send({ to: tok, data: encodeFunctionData({ abi: ERC20, functionName: "approve", args: [P2, (1n << 256n) - 1n] }) }); go.textContent = "Approving…"; await pub.waitForTransactionReceipt({ hash: h, timeout: 120000 }); }
      const pa = await pub.readContract({ address: P2, abi: P2_ABI, functionName: "allowance", args: [account, tok, getAddress(C.v4.ur)] });
      if (pa[0] < amt || Number(pa[1]) < Math.floor(Date.now() / 1000) + 3600) { go.textContent = "Approve in wallet…"; const h = await send({ to: P2, data: encodeFunctionData({ abi: P2_ABI, functionName: "approve", args: [tok, getAddress(C.v4.ur), (1n << 160n) - 1n, Math.floor(Date.now() / 1000) + 30 * 86400] }) }); go.textContent = "Approving…"; await pub.waitForTransactionReceipt({ hash: h, timeout: 120000 }); }
      go.textContent = "Confirm in wallet…";
    }
    if (isBuy) { const nb = await pub.getBalance({ address: account }).catch(() => null); if (nb != null && nb < amt) throw new Error("insufficient funds"); }
    const val = isBuy ? amt : undefined; let data = null, lastErr = null;
    const pref = C.v4.slip == null ? [true, false] : C.v4.slip ? [true, false] : [false, true];
    for (const sl of pref) { const d = v4Calldata(b, amt, minOut, sl); try { await pub.call({ account, to: getAddress(C.v4.ur), data: d, value: val }); data = d; C.v4.slip = sl; break; } catch (e) { lastErr = e; } }
    if (!data) { const m = String(lastErr?.shortMessage || lastErr?.message || ""); eLog("err", "v4 sim " + m.split("\n")[0].slice(0, 150)); throw new Error(/insufficient|exceeds balance|gas required/i.test(m) ? "insufficient funds" : "This coin can't be traded here right now (the swap was refused before sending). Nothing was spent."); }
    const hash = await send({ to: getAddress(C.v4.ur), data, value: val }, 700000n);
    go.textContent = "Sending…"; toast(C.explorer ? `Sent · <a href="${C.explorer}/tx/${hash}" target="_blank" rel="noopener">view</a>` : "Sent · waiting for confirmation…", 8000);
    const r = await pub.waitForTransactionReceipt({ hash, timeout: 120000 });
    if (r.status !== "success") throw new Error("Trade failed on chain. Nothing was spent except gas.");
    xLog(hash, (Number(formatUnits(isBuy ? amt : b.out, 18)) || 0) * (MKNAT || 0), s);
    toast(`${isBuy ? "Bought" : "Sold"} ${t.symbol} ✓` + (C.explorer ? ` · <a href="${C.explorer}/tx/${hash}" target="_blank" rel="noopener">view</a>` : ""), 8000);
    $("amt").value = ""; $("out").textContent = "—"; refreshBal();
  } catch (e) {
    const m = String(e?.shortMessage || e?.message || e); eLog(/rejected|denied|cancel/i.test(m) || e?.code === 4001 ? "cancel" : "err", "v4 " + m); toast(/rejected|denied|cancel/i.test(m) ? "Cancelled." : /insufficient funds/i.test(m) ? `Not enough ${SYM} for this trade and gas.` : esc(m.split("\n")[0].slice(0, 140)));
  } finally { go.disabled = false; updateGo(); }
}

/* ---------- Uniswap v3 direct swaps (pools against the chain's wrapped coin): same Universal Router, wrapping/unwrapping the native coin in the same transaction ---------- */
const v3On = (t) => !!t?.mkt && !SOLN && !!C.v4?.w && /uniswap v[23]/i.test(t.launchpad || "") && /^0x[0-9a-fA-F]{40}$/.test(t.pool || "");
const V3_ABI = parseAbi(["function token0() view returns (address)", "function token1() view returns (address)", "function fee() view returns (uint24)", "function slot0() view returns (uint160,int24,uint16,uint16,uint16,uint8,bool)", "function liquidity() view returns (uint128)"]);
const V3_ONE = "0x0000000000000000000000000000000000000001", V3_ROUTER_SELF = "0x0000000000000000000000000000000000000002";
const V2_ABI = parseAbi(["function getReserves() view returns (uint112,uint112,uint32)", "function getPair(address,address) view returns (address)"]);
const V3_F = parseAbi(["function factory() view returns (address)", "function getPool(address,address,uint24) view returns (address)"]);
async function v3Plan(t) {
  if (t.v3p) return t.v3p; const pool = getAddress(t.pool), w = getAddress(C.v4.w), coin = getAddress(t.address);
  const [t0, t1, fee0] = await Promise.all([pub.readContract({ address: pool, abi: V3_ABI, functionName: "token0" }), pub.readContract({ address: pool, abi: V3_ABI, functionName: "token1" }), pub.readContract({ address: pool, abi: V3_ABI, functionName: "fee" }).catch(() => null)]);
  const kind = fee0 == null ? "v2" : "v3"; const fee = fee0 == null ? 3000 : fee0;
  const lc = [t0, t1].map((x) => x.toLowerCase()); if (!lc.includes(coin.toLowerCase())) throw new Error("This pool doesn't hold this coin.");
  const other = lc[0] === coin.toLowerCase() ? t1 : t0;
  if (other.toLowerCase() === w.toLowerCase()) return (t.v3p = { kind, hops: [{ pool, t0, t1, fee: Number(fee), kind }], tokens: [w, coin], fees: [Number(fee)], w, coin });
  /* the pool is paired with another token: look for a pool of that token against the wrapped coin and go through it in the same swap */
  const fac = await pub.readContract({ address: pool, abi: V3_F, functionName: "factory" }).catch(() => null); if (!fac) throw new Error("No route for this coin yet.");
  if (kind === "v2") {
    const p2 = await pub.readContract({ address: fac, abi: V2_ABI, functionName: "getPair", args: [other, w] }).catch(() => null); if (!p2 || /^0x0+$/.test(p2)) throw new Error("No route for this coin yet.");
    const [a0, a1] = await Promise.all([pub.readContract({ address: p2, abi: V3_ABI, functionName: "token0" }), pub.readContract({ address: p2, abi: V3_ABI, functionName: "token1" })]);
    return (t.v3p = { kind, hops: [{ pool: getAddress(p2), t0: a0, t1: a1, fee: 3000, kind }, { pool, t0, t1, fee: 3000, kind }], tokens: [w, getAddress(other), coin], fees: [3000, 3000], w, coin });
  }
  const cands = await Promise.all([500, 3000, 10000, 100, 2500].map(async (f) => { try { const p = await pub.readContract({ address: fac, abi: V3_F, functionName: "getPool", args: [other, w, f] }); if (!p || /^0x0+$/.test(p)) return null; const L = await pub.readContract({ address: p, abi: V3_ABI, functionName: "liquidity" }); return { p, f, L }; } catch { return null; } }));
  const best = cands.filter(Boolean).sort((x, y) => (y.L > x.L ? 1 : y.L < x.L ? -1 : 0))[0]; if (!best || !(best.L > 0n)) throw new Error("No route for this coin yet.");
  const [a0, a1] = await Promise.all([pub.readContract({ address: best.p, abi: V3_ABI, functionName: "token0" }), pub.readContract({ address: best.p, abi: V3_ABI, functionName: "token1" })]);
  return (t.v3p = { kind, hops: [{ pool: getAddress(best.p), t0: a0, t1: a1, fee: best.f, kind }, { pool, t0, t1, fee: Number(fee), kind }], tokens: [w, getAddress(other), coin], fees: [best.f, Number(fee)], w, coin });
}
async function v3Step(h, tokenIn, amt) {
  if (h.kind === "v2") { const r = await pub.readContract({ address: h.pool, abi: V2_ABI, functionName: "getReserves" }); const zf2 = tokenIn.toLowerCase() === h.t0.toLowerCase(), rin = zf2 ? r[0] : r[1], rout = zf2 ? r[1] : r[0]; if (!(rin > 0n) || !(rout > 0n)) return null; const a2 = amt * 997n, o2 = (a2 * rout) / (rin * 1000n + a2); return o2 > 0n ? o2 : null; }
  const [s0, L] = await Promise.all([pub.readContract({ address: h.pool, abi: V3_ABI, functionName: "slot0" }), pub.readContract({ address: h.pool, abi: V3_ABI, functionName: "liquidity" })]);
  const sp = s0[0], Q = 1n << 96n; if (!(L > 0n) || !(sp > 0n)) return null;
  const zf = tokenIn.toLowerCase() === h.t0.toLowerCase(), a = (amt * BigInt(1000000 - h.fee)) / 1000000n; let out;
  if (zf) { const sn = ((L * Q) * sp) / (L * Q + a * sp); out = (L * (sp - sn)) / Q; } else { const sn = sp + (a * Q) / L; out = ((L * Q) * (sn - sp)) / (sp * sn); }
  return out > 0n ? out : null;
}
async function v3Quote(t, isBuy, amt) {
  try {
    await aggDecimals(t); const pl = await v3Plan(t); const toks = isBuy ? pl.tokens : [...pl.tokens].reverse(), hops = isBuy ? pl.hops : [...pl.hops].reverse();
    let cur = amt; for (let i = 0; i < hops.length; i++) { cur = await v3Step(hops[i], toks[i], cur); if (cur == null) return null; }
    return cur;
  } catch (e) { qLog(e); return null; }
}
async function v3Trade(t, s, amt) {
  if (!t || amt <= 0n) return; const go = $("go"); go.disabled = true; go.textContent = "Confirm in wallet…"; eLog("try", "v3");
  try {
    await ensureChain(); await aggDecimals(t); const isBuy = s === "buy"; const pl = await v3Plan(t);
    const out = await v3Quote(t, isBuy, amt); if (!out) throw new Error("No route for this coin and amount right now.");
    const minOut = (out * (10000n - BigInt(C.slippageBps || 300))) / 10000n; const ur = getAddress(C.v4.ur);
    const px = Number(t.px_usd) || 0, dec = Number(t.decimals) || 18;
    if (px > 0 && MKNAT > 0) { const tokU = (Number(formatUnits(isBuy ? out : amt, dec)) || 0) * px, natU = (Number(formatUnits(isBuy ? amt : out, 18)) || 0) * MKNAT; const inU = isBuy ? natU : tokU, outU = isBuy ? tokU : natU; if (inU > 5 && outU < inU * 0.8) throw new Error(`Price impact is too high (${Math.round((1 - outU / inU) * 100)}%). Try a smaller amount.`); }
    if (isBuy) { const nb = await pub.getBalance({ address: account }).catch(() => null); if (nb != null && nb < amt) throw new Error("insufficient funds"); }
    const path = (up) => { const tk = up ? pl.tokens : [...pl.tokens].reverse(), fe = up ? pl.fees : [...pl.fees].reverse(); const ty = [], vv = []; tk.forEach((x, i) => { ty.push("address"); vv.push(x); if (i < fe.length) { ty.push("uint24"); vv.push(fe[i]); } }); return encodePacked(ty, vv); };
    let cmds, inputs;
    const v2 = pl.kind === "v2"; const swapIn = (rcp, a, mo, up, payer) => v2 ? encodeAbiParameters([{ type: "address" }, { type: "uint256" }, { type: "uint256" }, { type: "address[]" }, { type: "bool" }], [rcp, a, mo, up ? pl.tokens : [...pl.tokens].reverse(), payer]) : encodeAbiParameters([{ type: "address" }, { type: "uint256" }, { type: "uint256" }, { type: "bytes" }, { type: "bool" }], [rcp, a, mo, path(up), payer]); const cSwap = v2 ? "08" : "00";
    if (isBuy) {
      cmds = "0x0b" + cSwap; inputs = [encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [V3_ROUTER_SELF, amt]), swapIn(V3_ONE, amt, minOut, true, false)];
    } else {
      const tok = getAddress(t.address);
      const a1 = await pub.readContract({ address: tok, abi: ERC20, functionName: "allowance", args: [account, P2] });
      if (a1 < amt) { go.textContent = "Approve in wallet…"; const h = await send({ to: tok, data: encodeFunctionData({ abi: ERC20, functionName: "approve", args: [P2, (1n << 256n) - 1n] }) }); go.textContent = "Approving…"; await pub.waitForTransactionReceipt({ hash: h, timeout: 120000 }); }
      const pa = await pub.readContract({ address: P2, abi: P2_ABI, functionName: "allowance", args: [account, tok, ur] });
      if (pa[0] < amt || Number(pa[1]) < Math.floor(Date.now() / 1000) + 3600) { go.textContent = "Approve in wallet…"; const h = await send({ to: P2, data: encodeFunctionData({ abi: P2_ABI, functionName: "approve", args: [tok, ur, (1n << 160n) - 1n, Math.floor(Date.now() / 1000) + 30 * 86400] }) }); go.textContent = "Approving…"; await pub.waitForTransactionReceipt({ hash: h, timeout: 120000 }); }
      go.textContent = "Confirm in wallet…";
      cmds = "0x" + cSwap + "0c"; inputs = [swapIn(V3_ROUTER_SELF, amt, minOut, false, true), encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [V3_ONE, minOut])];
    }
    const data = encodeFunctionData({ abi: V4_EXE, functionName: "execute", args: [cmds, inputs, BigInt(Math.floor(Date.now() / 1000) + 600)] }); const val = isBuy ? amt : undefined;
    try { await pub.call({ account, to: ur, data, value: val }); } catch (e) { const m = String(e?.shortMessage || e?.message || ""); eLog("err", "v3 sim " + m.split("\n")[0].slice(0, 150)); throw new Error(/insufficient|exceeds balance|gas required/i.test(m) ? "insufficient funds" : "This coin can't be traded here right now (the swap was refused before sending). Nothing was spent."); }
    const hash = await send({ to: ur, data, value: val }, 600000n);
    go.textContent = "Sending…"; toast(C.explorer ? `Sent · <a href="${C.explorer}/tx/${hash}" target="_blank" rel="noopener">view</a>` : "Sent · waiting for confirmation…", 8000);
    const r = await pub.waitForTransactionReceipt({ hash, timeout: 120000 });
    if (r.status !== "success") throw new Error("Trade failed on chain. Nothing was spent except gas.");
    xLog(hash, (Number(formatUnits(isBuy ? amt : out, 18)) || 0) * (MKNAT || 0), s);
    toast(`${isBuy ? "Bought" : "Sold"} ${t.symbol} ✓` + (C.explorer ? ` · <a href="${C.explorer}/tx/${hash}" target="_blank" rel="noopener">view</a>` : ""), 8000);
    $("amt").value = ""; $("out").textContent = "—"; refreshBal();
  } catch (e) {
    const m = String(e?.shortMessage || e?.message || e); eLog(/rejected|denied|cancel/i.test(m) || e?.code === 4001 ? "cancel" : "err", "v3 " + m); toast(/rejected|denied|cancel/i.test(m) ? "Cancelled." : /insufficient funds/i.test(m) ? `Not enough ${SYM} for this trade and gas.` : esc(m.split("\n")[0].slice(0, 140)));
  } finally { go.disabled = false; updateGo(); }
}

/* ---------- Solana: Phantom / Solflare / Backpack wallet, best route through Jupiter (free), sent from the user's own wallet ---------- */
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const b58enc = (u8) => { let z = 0; while (z < u8.length && u8[z] === 0) z++; const d = []; for (let i = z; i < u8.length; i++) { let c = u8[i]; for (let j = 0; j < d.length; j++) { c += d[j] << 8; d[j] = c % 58; c = (c / 58) | 0; } while (c) { d.push(c % 58); c = (c / 58) | 0; } } return "1".repeat(z) + d.reverse().map((x) => B58[x]).join(""); };
const b64dec = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
const WSOL = "So11111111111111111111111111111111111111112", JUP = "https://lite-api.jup.ag/", SOL_RPC = ["https://solana-rpc.publicnode.com"];
function solProv() { const w = window; const p = w.phantom?.solana?.isPhantom ? w.phantom.solana : w.solflare?.isSolflare ? w.solflare : w.backpack?.solana?.isBackpack ? w.backpack.solana : w.solana?.isPhantom ? w.solana : null; return p; }
var solWired = null;
function solSet(addr) { if ((addr || null) === (account || null)) return; bal.ok = false; account = addr || null; $("connect").textContent = account ? short(account) : "Connect"; $("connect").classList.toggle("on", !!account); refreshBal(); updateGo(); dispatchEvent(new Event("es-account")); }
async function solConnect() {
  const p = solProv();
  if (!p) {
    const mobile = /iphone|ipad|android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && innerWidth < 900);
    if (mobile) { const full = location.origin + location.pathname + "?chain=solana" + location.hash; toast(`Opening Phantom…`, 3000); location.href = `https://phantom.app/ul/browse/${encodeURIComponent(full)}?ref=${encodeURIComponent(location.origin)}`; }
    else toast(`No Solana wallet found. Install <a href="https://phantom.app" target="_blank" rel="noopener">Phantom</a>, then reload this page.`, 9000);
    return null;
  }
  const r = await p.connect(); const pk = String(r?.publicKey ?? p.publicKey ?? ""); if (!pk) return null; solSet(pk); return pk;
}
async function solSync() {
  const p = solProv(); if (!p) return;
  if (solWired !== p) { solWired = p; p.on?.("accountChanged", (k) => solSet(k ? String(k) : null)); p.on?.("disconnect", () => solSet(null)); }
  if (!account) { try { const r = await p.connect({ onlyIfTrusted: true }); const pk = String(r?.publicKey ?? ""); if (pk) solSet(pk); } catch {} }
}
async function solRpc(method, params) { let last; for (const u of SOL_RPC) { try { const r = await fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }); const j = await r.json(); if (j.error) { last = new Error(j.error.message); continue; } return j.result; } catch (e) { last = e; } } throw last || new Error("Solana network is busy. Try again."); }
async function solRefreshBal() {
  if (!account || !cur) { $("bal").textContent = account ? "" : "Connect to see balance"; return; }
  const who = account, coin = cur.address;
  for (let i = 0; i < 3; i++) {
    try {
      let sol = 0n, tok = 0n;
      try { const r = await fetch(`${JUP}ultra/v1/balances/${who}`); const j = await r.json(); if (r.ok && j && !j.error) { sol = BigInt(j.SOL?.amount ?? 0); tok = BigInt(j[coin]?.amount ?? 0); if (j[coin]?.uiAmount > 0 && !cur.decDone) { const dd = Math.round(Math.log10(Number(j[coin].amount) / j[coin].uiAmount)); if (dd >= 0 && dd <= 12) { cur.decimals = dd; cur.decDone = true; } } } else throw 0; }
      catch { const r = await solRpc("getBalance", [who]); sol = BigInt(r?.value ?? 0); const ta = await solRpc("getTokenAccountsByOwner", [who, { mint: coin }, { encoding: "jsonParsed" }]).catch(() => null); for (const a of ta?.value || []) tok += BigInt(a.account?.data?.parsed?.info?.tokenAmount?.amount ?? 0); }
      if (account === who && cur?.address === coin) { bal = { hype: sol, tok, ok: true }; showBal(); } return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 900 * (i + 1)));
  }
  if (account === who) { bal.ok = false; showBal(); }
  return false;
}
async function jupDecimals(t) { if (t.decDone) return; try { const r = await gtGet(`networks/solana/tokens/${t.address}`); if (r.ok) { const d = (await r.json())?.data?.attributes?.decimals; if (d != null) { t.decimals = Number(d); t.decDone = true; } } } catch {} }
const FEE_W = "Br3tFkwLkxjPnkT7jz141wGdioqwk9C5HwuHKSjT8jaQ", FEE_ATA = "CGgoUyWHqJvB4fejAjm3ggwyZ3grpeWFokiHRBLtsyxL", FEE_BPS = 50;
const b58dec = (str) => { let z = 0; while (z < str.length && str[z] === "1") z++; const d = []; for (let i = z; i < str.length; i++) { let c = B58.indexOf(str[i]); if (c < 0) throw new Error("b58"); for (let j = 0; j < d.length; j++) { c += d[j] * 58; d[j] = c & 255; c >>= 8; } while (c) { d.push(c & 255); c >>= 8; } } return Uint8Array.from([...new Array(z).fill(0), ...d.reverse()]); };
var feeOk = null;
// the commission account (wSOL account of the fee wallet) must exist once; if not, the first trader creates it silently (about 0.002 SOL rent)
async function solFeeReady() {
  if (feeOk) return true;
  try { const r = await solRpc("getAccountInfo", [FEE_ATA, { encoding: "base64" }]); if (r?.value) return (feeOk = true); } catch { return false; }
  try {
    const p = solProv(); if (!p || !account) return false;
    const bh = (await solRpc("getLatestBlockhash", [{ commitment: "finalized" }]))?.value?.blockhash; if (!bh) return false;
    const keys = [account, FEE_ATA, FEE_W, WSOL, "11111111111111111111111111111111", "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"].map(b58dec);
    const msg = Uint8Array.from([1, 0, 5, 7, ...keys.flatMap((k) => [...k]), ...b58dec(bh), 1, 6, 6, 0, 1, 2, 3, 4, 5, 1, 1]);
    const bytes = Uint8Array.from([1, ...new Array(64).fill(0), ...msg]);
    toast("One-time setup: approve a tiny network step in your wallet.", 6000);
    const tx = { version: "legacy", serialize: () => bytes, signatures: [] };
    let sig; try { const r = await p.signAndSendTransaction(tx); sig = typeof r === "string" ? r : r?.signature; } catch (e) { if (/rejected|denied|cancel/i.test(String(e?.message || e)) || e?.code === 4001) return false; const r = await p.request({ method: "signAndSendTransaction", params: { message: b58enc(bytes) } }); sig = r?.signature; }
    if (!sig) return false;
    for (let i = 0; i < 30; i++) { await new Promise((r) => setTimeout(r, 1500)); const r = await solRpc("getAccountInfo", [FEE_ATA, { encoding: "base64" }]).catch(() => null); if (r?.value) return (feeOk = true); }
  } catch {}
  return false;
}
async function jupGetQuote(t, isBuy, amt, fee) {
  const url = `${JUP}swap/v1/quote?inputMint=${isBuy ? WSOL : t.address}&outputMint=${isBuy ? t.address : WSOL}&amount=${amt}&slippageBps=${C.slippageBps || 300}&restrictIntermediateTokens=true${fee ? "&platformFeeBps=" + FEE_BPS : ""}`;
  const { j, st } = await aggJson(url);
  if (!j?.outAmount) throw new Error(st === 429 ? "Busy right now. Try again in a moment." : "No route for this coin and amount right now.");
  return j;
}
async function jupQuote(t, isBuy, amt) { try { await jupDecimals(t); const q = await jupGetQuote(t, isBuy, amt, feeOk); lastRoute = q; return BigInt(q.outAmount); } catch (e) { lastRoute = null; qLog(e); return null; } }
async function jupTrade(t, s, amt) {
  if (!t || amt <= 0n) return; const go = $("go"); go.disabled = true; go.textContent = "Confirm in wallet…";
  eLog("try", "");
  try {
    const p = solProv(); if (!p || !account) throw new Error("Connect your Solana wallet first.");
    await jupDecimals(t);
    const fee = await solFeeReady();
    const q = await jupGetQuote(t, s === "buy", amt, fee);
    if (Number(q.priceImpactPct) > 0.15) throw new Error(`Price impact is too high (${Math.round(Number(q.priceImpactPct) * 100)}%). Try a smaller amount.`);
    const { j: sw, st } = await aggJson(`${JUP}swap/v1/swap`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ quoteResponse: q, userPublicKey: account, ...(fee ? { feeAccount: FEE_ATA } : {}), wrapAndUnwrapSol: true, dynamicComputeUnitLimit: true, prioritizationFeeLamports: { priorityLevelWithMaxLamports: { maxLamports: 2000000, priorityLevel: "high" } } }) });
    if (!sw?.swapTransaction) throw new Error(st === 429 ? "Busy right now. Try again in a moment." : "Could not build the trade. Try again.");
    const bytes = b64dec(sw.swapTransaction);
    // the wallet signs and sends it (a transaction object with the bytes and a version, which every Solana wallet accepts)
    const tx = { version: 0, serialize: () => bytes, signatures: [] };
    let sig; try { const r = await p.signAndSendTransaction(tx); sig = typeof r === "string" ? r : r?.signature; } catch (e) { if (/rejected|denied|cancel/i.test(String(e?.message || e)) || e?.code === 4001) throw e; const r = await p.request({ method: "signAndSendTransaction", params: { message: b58enc(bytes) } }); sig = r?.signature; }
    if (!sig) throw new Error("The wallet did not return a transaction.");
    go.textContent = "Sending…"; toast(`Sent · <a href="${C.explorer}/tx/${sig}" target="_blank" rel="noopener">view</a>`, 8000);
    let done = false; for (let i = 0; i < 40 && !done; i++) { await new Promise((r) => setTimeout(r, 1500)); try { const r = await solRpc("getSignatureStatuses", [[sig], { searchTransactionHistory: true }]); const v = r?.value?.[0]; if (v?.err) throw new Error("Trade failed on chain. Nothing was spent except the network fee."); if (v && /confirmed|finalized/.test(v.confirmationStatus || "")) done = true; } catch (e) { if (/failed on chain/.test(String(e?.message))) throw e; } }
    xLog(sig, Number(q.swapUsdValue) || 0, s);
    toast(`${s === "buy" ? "Bought" : "Sold"} ${t.symbol} ✓ · <a href="${C.explorer}/tx/${sig}" target="_blank" rel="noopener">view</a>`, 8000);
    $("amt").value = ""; $("out").textContent = "—"; refreshBal(); setTimeout(refreshBal, 4000);
  } catch (e) {
    const m = String(e?.shortMessage || e?.message || e); eLog(/rejected|denied|cancel/i.test(m) || e?.code === 4001 ? "cancel" : "err", m); toast(/rejected|denied|cancel/i.test(m) || e?.code === 4001 ? "Cancelled." : /insufficient|0x1\b|lamports/i.test(m) ? "Not enough SOL for this trade and network fees." : /slippage|0x1771|exceeded/i.test(m) ? "Price moved. Try again." : esc(m.split("\n")[0].slice(0, 140)));
  } finally { go.disabled = false; updateGo(); }
}
$("cbar").addEventListener("click", (e) => { const b = e.target.closest("[data-cb]"); if (!b) return; setSide(b.dataset.cb); $("swap").scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(() => $("amt").focus({ preventScroll: true }), 400); });
// one-tap buy from a list row
document.addEventListener("click", async (e) => {
  const sf = e.target.closest(".sf[data-why]"); if (sf) { e.stopPropagation(); e.preventDefault(); toast(`<b>${esc(sf.textContent)}</b><br><span style="color:var(--mut)">${esc(sf.dataset.why)}</span><br><a href="/learn/bot-clusters-explained/" style="color:var(--pink)">How we score →</a>`, 6000); return; }
  const fv = e.target.closest("[data-fav]"); if (fv) { e.stopPropagation(); toggleFav(fv.dataset.fav); return; }
  const bl = e.target.closest("[data-bell]"); if (bl) { e.stopPropagation(); openAlarm(bl.dataset.bell); return; }
  const tr = e.target.closest("[data-tr]"); if (tr) { e.stopPropagation(); if (tr.disabled) return; wantSide = tr.dataset.tr; const h = `coin=${tr.dataset.a}`; if (location.hash.slice(1) === h) route(); else location.hash = h; return; }
  const q = e.target.closest("[data-qb]"); if (q) { e.stopPropagation(); const t = byAddr.get(q.dataset.qb.toLowerCase()); if (!t) return; if (!account && !(await connect().catch(() => null))) return; cur = t; side = "buy"; lastQuote = null; q.textContent = "…"; try { await trade(t, "buy", parseUnits(isDol(t) ? C.quickBuy : (C.quickBuyEth || C.quickBuy), dolD(t))); } finally { q.innerHTML = qbHTML(t).replace(/^<button[^>]*>|<\/button>$/g, ""); } return; }
  const cp = e.target.closest("[data-copy]"); if (cp) { e.stopPropagation(); navigator.clipboard?.writeText(cp.dataset.copy).then(() => toast("Contract address copied", 1500)).catch(() => toast(cp.dataset.copy, 6000)); return; }
  if (e.target.closest("a[href]")) return;
  const w = e.target.closest("[data-wallet]"); if (w) { location.hash = `wallet=${w.dataset.wallet}`; return; }
  const c = e.target.closest("[data-coin]"); if (c) { location.hash = `coin=${c.dataset.coin}`; return; }
  const sh = e.target.closest("[data-padshare]"); if (sh) { e.preventDefault(); e.stopPropagation(); const ps = pads().filter((x) => x.name !== "Other"); const order = [...ps].sort((x, y) => y.vol - x.vol); const i = order.findIndex((x) => x.name === sh.dataset.padshare); if (i >= 0) { const q = order[i]; sharePad({ name: q.name, rank: i + 1, of: order.length, vol: usd(q.vol), coins: num(q.coins), today: num(q.today), tx: num(q.tx), color: padInfo(q.name).color }, "https://elyscreener.com/launchpads/", (m) => toast(m, 4000)); } return; }
  const p = e.target.closest("[data-pad]"); if (p) { location.hash = `pad=${encodeURIComponent(p.dataset.pad)}`; }
});

/* ---------- routing + refresh ---------- */
if (C.launchOpen) { $("tab-launch").hidden = false; $("nav-launch").hidden = false; $("tabbar").classList.add("l7"); }
function route() {
  addElys();
  const h = location.hash.slice(1); const [k, v] = h.split("="); const VIEWS = ["home", "pad", "coin", "coins", "new", "whales", "smart", "devs", "fresh", "launchpads", "bots", "wallet", "holders", "wallets", "chat", "promote", "bridge", "launch", "auto"]; let view = VIEWS.includes(k) ? k : "home"; if (PFX !== "ely_" && ["auto", "smart", "devs"].includes(view)) view = "home";
  if (k === "smart" || k === "devs" || k === "whales") { wTab = k === "smart" ? (v === "board" ? "board" : "buys") : k; view = "wallets"; $("wtabs").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x.dataset.w === wTab)); }
  if (k === "new") view = "fresh";
  document.querySelectorAll("#tabbar a").forEach((a) => a.classList.toggle("on", a.dataset.tab === view || (a.dataset.tab === "launchpads" && view === "pad") || (a.dataset.tab === "wallets" && view === "wallet") || (a.dataset.tab === "home" && (view === "coin" || view === "coins"))));
  VIEWS.forEach((id) => ($(id).hidden = id !== view)); document.body.classList.toggle("on-chat", view === "chat"); document.body.classList.toggle("on-coin", view === "coin" || view === "promote"); $("seo")?.remove(); $("aib").classList.toggle("off", view === "coin" || view === "promote");
  document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("on", a.dataset.nav === view || (a.dataset.nav === "home" && view === "pad")));
  if (view === "pad") { curPad = decodeURIComponent(v || ""); shown = 25; renderPad(); padChart(curPad); }
  else if (view === "fresh") renderFresh();
  else if (view === "launchpads") renderPads();
  else if (view === "bots") renderBots();
  else if (view === "wallet") renderWallet(v || "");
  else if (view === "wallets") renderWalletsHub();
  else if (view === "bridge") import("/bridge.js?v=61").then((m) => m.open({ eth, connect: () => connect().catch((e) => toast(esc(e?.message || "Could not connect"))), account: () => account })).catch(() => toast("The bridge could not load. Please reload the page."));
  else if (view === "launch") import(DOL0 || C.launch ? "/launch-eth.js?v=4" : "/launch.js?v=9").then((m) => m.open({ chain: CHAIN_ID, eth, connect: () => connect().catch((e) => toast(esc(e?.message || "Could not connect"))), account: () => account, pub, hypeUsd: () => hypeUsd, ensureChain, toast, haptic, api: C.api, plans: PLAN_LIST, payHash, submitOrder, addToken })).catch(() => toast("The launch page could not load. Please reload the page."));
  else if (view === "auto") import("/auto.js?v=8").then((m) => m.open({ eth, connect: () => connect().catch((e) => toast(esc(e?.message || "Could not connect"))), account: () => account, pub, ensureChain, send, toast, vault: C.autoVault, fromBlock: C.autoBlock, router: C.router, token: (a) => byAddr.get(String(a).toLowerCase()), poolArg, hookBad: hookGated })).catch(() => toast("Auto Trade could not load. Please reload the page."));
  else if (view === "chat") chatOpen();
  else if (view === "holders") renderHoldersView(v || "");
  else if (view === "coins") { cShown = 50; renderCoins(); }
  else if (view === "new") renderNew();
  else if (view === "whales") loadWhales();
  else if (view === "smart" || view === "devs") loadSmart(true);
  else if (view === "promote") renderPromote(v || "");
  else if (view === "coin") { let t = byAddr.get((v || "").toLowerCase()); if (!t && PENDING.has((v || "").toLowerCase())) { mergePending(); t = byAddr.get((v || "").toLowerCase()); } if (!t) { if (tokens.length) { const want = (v || "").toLowerCase(); const lst = /^0x[0-9a-f]{40}$/.test(want) ? [want, (() => { try { return getAddress(want); } catch { return want; } })()].join(",") : ""; if (lst) { rest(`ely_tokens?select=${PCOLS}&address=in.(${lst})&limit=1`).then((rows) => { const r = rows?.[0]; if (r?.symbol) { byAddr.set(want, r); tokens.push(r); route(); } else location.hash = ""; }).catch(() => (location.hash = "")); } else location.hash = ""; } return; } cur = t; renderCoin(); if (wantSide) { setSide(wantSide); wantSide = null; } }
  else renderHome();
  $("hits").hidden = true; $("q").value = ""; const top0 = () => window.scrollTo(0, 0); top0(); requestAnimationFrame(top0); setTimeout(top0, 0); setTimeout(top0, 60);
}

/* ====================================================================================
   v17: favorites, alarms, wallet follow, haptics, "use as an app", Ask AI
   Everything personal lives on this device only (no accounts).
   ==================================================================================== */
const store = { get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

/* ---------- haptics: Android vibrates, iPhone ticks through a hidden system switch ---------- */
let iosSw = null;
function haptic(strong) {
  try {
    if ("vibrate" in navigator && /Android/i.test(navigator.userAgent)) { navigator.vibrate(strong ? [0, 34] : 18); return; }
    if (!/iPhone|iPad/i.test(navigator.userAgent)) return;
    if (!iosSw) { iosSw = document.createElement("label"); iosSw.className = "hsw"; iosSw.setAttribute("aria-hidden", "true"); const i = document.createElement("input"); i.type = "checkbox"; i.setAttribute("switch", ""); i.tabIndex = -1; iosSw.appendChild(i); document.body.appendChild(iosSw); }
    iosSw.click(); if (strong) setTimeout(() => iosSw.click(), 70);
  } catch {}
}
document.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "touch") return;
  const t = e.target; if (t.closest("input, textarea, select")) return;
  const el = t.closest("button, a, [role=button], [data-coin], [data-wallet]"); if (el && !el.disabled && !el.closest(".csel")) haptic(false);
}, { passive: true });
addEventListener("hashchange", () => { haptic(false); ["alarm", "howto"].forEach((id) => { const el = $(id); if (el && !el.hidden) { el.classList.remove("open"); el.hidden = true; } }); if (!$("aip").hidden) { $("aip").classList.remove("open"); $("aip").hidden = true; ai.open = false; } });

/* ---------- favorites ---------- */
const FAV = new Set(store.get("es_fav", []));
const STAR = `<svg viewBox="0 0 24 24"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>`;
const BELL = `<svg viewBox="0 0 24 24"><path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9M10 20a2 2 0 0 0 4 0"/></svg>`;
function favBtn(t) { const a = t.address.toLowerCase(); return `<button class="ico fav${FAV.has(a) ? " on" : ""}" data-fav="${a}" aria-label="Favorite">${STAR}</button>`; }
function toggleFav(a) {
  a = a.toLowerCase(); const on = !FAV.has(a); on ? FAV.add(a) : FAV.delete(a); store.set("es_fav", [...FAV]);
  document.querySelectorAll(`[data-fav="${a}"]`).forEach((b) => b.classList.toggle("on", on));
  const t = byAddr.get(a); toast(on ? `⭐ ${esc(t?.symbol || "Coin")} added to Favorites` : `Removed from Favorites`, 1800);
  if (homeTab === "fav" && !$("home").hidden) homeList();
}

/* ---------- alarms ---------- */
const ALARMS = store.get("es_alarms", {}); // addr -> { up, dn, dev, big, mc, at }
const ALARM_OPTS = [["up", "📈", "Goes up 50%"], ["dn", "📉", "Drops 30%"], ["dev", "🚨", "Creator sells"], ["big", "🐋", "A big buy lands"]];
function bellBtn(t) { const a = t.address.toLowerCase(); const on = ALARMS[a] && ALARM_OPTS.some(([k]) => ALARMS[a][k]); return `<button class="ico bell${on ? " on" : ""}" data-bell="${a}" aria-label="Set an alarm">${BELL}</button>`; }
function openAlarm(a) {
  a = a.toLowerCase(); const t = byAddr.get(a); if (!t) return; const cur = ALARMS[a] || {};
  const sh = $("alarm"); sh.innerHTML = `<div class="sh-in" role="dialog" aria-label="Alarm"><div class="sh-h">${avatar(t)}<div><b>Alarm for ${esc(t.symbol)}</b><span>${usd(mcUsd(t))} MC now · we ping you on this device</span></div><button class="sh-x" data-close aria-label="Close">✕</button></div>
    <div class="al-opts">${ALARM_OPTS.map(([k, ic, txt]) => `<label class="al-o"><span>${ic}</span><b>${txt}</b><input type="checkbox" data-k="${k}" ${cur[k] ? "checked" : ""}><i></i></label>`).join("")}</div>
    <button class="al-save" data-save>Save alarm</button><p class="al-note">Works while ElyScreener is open, even in a background tab. Add it to your home screen to get alerts with the phone locked.</p></div>`;
  sh.hidden = false; requestAnimationFrame(() => sh.classList.add("open"));
  sh.onclick = async (e) => {
    if (e.target === sh || e.target.closest("[data-close]")) return closeAlarm();
    if (e.target.closest("[data-save]")) {
      const v = {}; sh.querySelectorAll("input[data-k]").forEach((i) => (v[i.dataset.k] = i.checked));
      if (Object.values(v).some(Boolean)) { ALARMS[a] = { ...v, mc: mcUsd(t) || 0, at: Date.now() }; try { if ("Notification" in window && Notification.permission === "default") await Notification.requestPermission(); } catch {} toast(`🔔 Alarm set for ${esc(t.symbol)}`, 2000); }
      else { delete ALARMS[a]; toast("Alarm removed", 1500); }
      store.set("es_alarms", ALARMS); haptic(true); closeAlarm();
      document.querySelectorAll(`[data-bell="${a}"]`).forEach((b) => b.classList.toggle("on", !!ALARMS[a]));
    }
  };
}
function closeAlarm() { const sh = $("alarm"); sh.classList.remove("open"); setTimeout(() => (sh.hidden = true), 220); }
function ring(title, body, coin) {
  haptic(true); toast(`<b>${esc(title)}</b> ${esc(body)}${coin ? ` <a href="#coin=${coin}">Open</a>` : ""}`, 9000);
  try { if ("Notification" in window && Notification.permission === "granted") { const send = () => new Notification(title, { body, icon: "/assets/icon-192.png", tag: title + body }); navigator.serviceWorker?.ready ? navigator.serviceWorker.ready.then((r) => r.showNotification(title, { body, icon: "/assets/icon-192.png", data: { coin } })).catch(send) : send(); } } catch {}
}
let alarmFeedAt = 0;
async function checkAlarms() {
  const keys = Object.keys(ALARMS); if (!keys.length) return;
  if ((keys.some((a) => ALARMS[a].dev || ALARMS[a].big)) && Date.now() - alarmFeedAt > 60e3) { alarmFeedAt = Date.now(); await Promise.allSettled([loadSmart(true), loadWhales()]); }
  let dirty = false;
  for (const a of keys) {
    const al = ALARMS[a], t = byAddr.get(a); if (!t) continue; const mc = mcUsd(t) || 0;
    if (al.up && al.mc && mc >= al.mc * 1.5) { ring(`${t.symbol} is up 50% 📈`, `${usd(al.mc)} → ${usd(mc)} market cap`, t.address); al.mc = mc; dirty = true; }
    else if (al.dn && al.mc && mc <= al.mc * 0.7) { ring(`${t.symbol} dropped 30% 📉`, `${usd(al.mc)} → ${usd(mc)} market cap`, t.address); al.mc = mc; dirty = true; }
    if (al.dev) { const d = devSells.find((x) => x.token?.toLowerCase() === a && Date.parse(x.at || 0) > al.at); if (d) { ring(`${t.symbol}: creator is selling 🚨`, `${(d.hype || 0).toFixed(2)} ${SYM} sold`, t.address); al.at = Date.now(); dirty = true; } }
    if (al.big) { const w = whales.find((x) => x.token?.toLowerCase() === a && Date.parse(x.at) > al.at); if (w) { ring(`${t.symbol}: big buy 🐋`, `${usd(w.hype * hypeUsd)} by ${short(w.trader)}`, t.address); al.at = Date.now(); dirty = true; } }
  }
  if (dirty) store.set("es_alarms", ALARMS);
}

/* ---------- follow wallets ---------- */
const FOLLOW = store.get("es_follow", []); let followSeen = store.get("es_follow_seen", 0), followFeed = [];
function followBtnState() { const on = FOLLOW.includes(wAddr); const b = $("w-follow"); b.classList.toggle("on", on); b.textContent = on ? "✓ Following" : "+ Follow"; }
$("w-follow").addEventListener("click", () => {
  if (!wAddr) return; const i = FOLLOW.indexOf(wAddr); i >= 0 ? FOLLOW.splice(i, 1) : FOLLOW.push(wAddr); store.set("es_follow", FOLLOW); followBtnState(); haptic(true);
  toast(i >= 0 ? "Unfollowed" : `Following ${short(wAddr)}. Its buys and sells show under Wallets → Following.`, 2600);
});
async function loadFollowFeed() {
  if (!FOLLOW.length) { followFeed = []; return; }
  try { followFeed = await rest(`ely_trades?select=at,side,hype,amount,token,trader&trader=in.(${FOLLOW.join(",")})&order=at.desc&limit=80`); } catch { followFeed = []; }
}
async function renderFollowing() {
  $("wtabs-sub").textContent = FOLLOW.length ? `Live buys and sells from the ${FOLLOW.length} wallet${FOLLOW.length > 1 ? "s" : ""} you follow.` : "Open any wallet and tap + Follow. Its trades show up here.";
  $("wkpi").innerHTML = ""; if (!FOLLOW.length) { $("wlist2").innerHTML = `<div class="empty">You don't follow any wallet yet.</div>`; return; }
  $("wlist2").innerHTML = `<div class="empty">Loading…</div>`; await loadFollowFeed();
  followSeen = Date.now(); store.set("es_follow_seen", followSeen);
  $("wlist2").innerHTML = followFeed.map((x) => { const t = byAddr.get((x.token || "").toLowerCase()); if (!t) return ""; return `<div class="wrow" data-coin="${t.address}">${avatar(t)}<span style="min-width:0"><span class="t">${esc(t.symbol)}<i>${esc(padName(t))}</i></span><span class="s"><a href="#wallet=${x.trader}">${short(x.trader)}</a> ${x.side === "buy" ? "bought" : "sold"}</span></span><span class="a"><b style="color:${x.side === "buy" ? "var(--up)" : "var(--dn)"}">${x.side === "buy" ? "+" : "−"}${usd((x.hype || 0) * hypeUsd)}</b><span>${(x.hype || 0).toFixed(3)} ${SYM}</span></span><span class="tm">${ago(x.at)}</span></div>`; }).join("") || `<div class="empty">No trades from these wallets yet.</div>`;
}
let followAt = 0;
async function checkFollow() {
  if (!FOLLOW.length || Date.now() - followAt < 60e3) return; followAt = Date.now();
  await loadFollowFeed(); const fresh = followFeed.filter((x) => Date.parse(x.at) > followSeen);
  if (fresh.length) { const x = fresh[0], t = byAddr.get((x.token || "").toLowerCase()); if (t) ring(`${short(x.trader)} ${x.side === "buy" ? "bought" : "sold"} ${t.symbol}`, `${usd((x.hype || 0) * hypeUsd)}${fresh.length > 1 ? ` · +${fresh.length - 1} more trades` : ""}`, t.address); followSeen = Date.now(); store.set("es_follow_seen", followSeen); }
  if (wTab === "follow" && !$("wallets").hidden) renderFollowing();
}

/* ---------- use as an app (install) ---------- */
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let installEv = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEv = e; });
if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
function appBar() {
  const bar = $("appbar"); const show = !standalone() && !store.get("es_app_x", 0) && matchMedia("(max-width:760px)").matches;
  if (!bar) return; bar.hidden = !show; document.body.classList.toggle("has-appbar", show);
}
$("appbar").addEventListener("click", async (e) => {
  if (e.target.closest("[data-x]")) { store.set("es_app_x", Date.now()); appBar(); return; }
  if (!e.target.closest("[data-add]")) return;
  if (installEv) { installEv.prompt(); const r = await installEv.userChoice.catch(() => null); installEv = null; if (r?.outcome === "accepted") { store.set("es_app_x", Date.now()); appBar(); } return; }
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const sh = $("howto"); sh.innerHTML = `<div class="sh-in"><div class="sh-h"><img src="/assets/icon-192.png" alt="" width="40" height="40" style="border-radius:10px"><div><b>Use ElyScreener as an app</b><span>Two taps, then it opens from your home screen</span></div><button class="sh-x" data-close aria-label="Close">✕</button></div>
    ${ios ? `<ol class="steps"><li><span>1</span>Tap the <b>Share</b> button <svg viewBox="0 0 24 24"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg> at the bottom of Safari</li><li><span>2</span>Scroll down and tap <b>Add to Home Screen</b> <svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg></li></ol><div class="arrow-down">↓</div>`
      : `<ol class="steps"><li><span>1</span>Tap the browser menu <b>⋮</b> (top right)</li><li><span>2</span>Tap <b>Install app</b> or <b>Add to Home screen</b></li></ol>`}</div>`;
  sh.hidden = false; requestAnimationFrame(() => sh.classList.add("open"));
  sh.onclick = (ev) => { if (ev.target === sh || ev.target.closest("[data-close]")) { sh.classList.remove("open"); setTimeout(() => (sh.hidden = true), 220); } };
});
appBar(); addEventListener("resize", appBar);

/* ---------- Ask AI ---------- */
const ai = { open: false, bot: null };
function aiCards(list) { return `<div class="ai-list">${list.map((t) => { const g = safe(t); const [k, txt] = lab(g.score); return `<a class="ai-c" href="#coin=${t.address}">${avatar(t)}<span class="nm"><b>${esc(t.symbol)}</b><small>${esc(padName(t))} · <span class="sf sf-${k}">${txt}</span></small></span><span class="v"><b>${usd(mcUsd(t))}</b>${pct(t.change24)}</span></a>`; }).join("")}</div>`; }
const aiFollow = (qs) => `<div class="ai-chips">${qs.map((q) => `<button data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div>`;
/* Everyday words and question words are never read as a coin ticker ("what's pumping" is not the coin WHAT,
   "safe new coins under 50K" is not the coin SAFE). Writing the ticker with a $ ($SAFE) always means the coin. */
const AI_WORDS = new Set(("THE A AN IS IT ITS OF ON IN TO AND OR VS ME MY I YOU WE AI HOW WHO WHAT WHATS WHICH WHY WHEN WHERE NEW TOP BUY SELL BUYING SELLING " +
  "SAFE SAFEST LEGIT TRUST RISK RISKY SCAM RUG RUGS COIN COINS TOKEN TOKENS PROJECT PROJECTS UNDER BELOW OVER ABOVE LESS MORE THAN CHEAP SMALL BIG " +
  "PUMP PUMPS PUMPING PUMPED MOON MOONING DUMP DUMPING DUMPED UP DOWN RED GREEN GAINER GAINERS LOSER LOSERS BEST WORST GOOD BAD HOT TRENDING " +
  "TODAY NOW RIGHT LAST HOUR HOURS DAY DAYS WEEK FRESH JUST LAUNCH LAUNCHED LAUNCHES LAUNCHPAD LAUNCHPADS PAD PADS MARKET VOLUME TRADED ACTIVE MOST " +
  "SMART MONEY WHALE WHALES WALLET WALLETS DEV DEVS CREATOR HOLDERS HOLDER ANY ALL SOME SHOW TELL GIVE FIND LIST ARE DO DOES CAN SHOULD WILL " +
  "THIS THAT THESE THOSE FOR WITH FROM ABOUT AT BY BE AS SO NOT NO YES GOING GO GET PLEASE MCAP CAP PRICE ELYSIUM HYPE USD K M").split(" "));
function aiFind(s) {
  const addr = s.match(/0x[0-9a-f]{40}/i)?.[0]?.toLowerCase(); if (addr && byAddr.get(addr)) return [byAddr.get(addr)];
  const words = s.replace(/[’']s\b/gi, "").replace(/[^A-Za-z0-9/$ ]/g, " ").split(/\s+/).filter((w) => w.replace(/^\$/, "").length >= 2);
  const out = [];
  for (const raw of words) {
    const tagged = raw.startsWith("$"), w = raw.replace(/^\$/, "").toUpperCase();
    if (!tagged && (AI_WORDS.has(w) || /^\d+(\.\d+)?[KMB]?$/.test(w))) continue;
    const t = tokens.filter((x) => x.symbol.toUpperCase() === w).sort((a, b) => volUsd(b) - volUsd(a))[0];
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}
const moneyIn = (s) => { const m = s.match(/\$?\s?(\d+(?:\.\d+)?)\s?(k|m|b)?/i); if (!m) return 0; return +m[1] * ({ k: 1e3, m: 1e6, b: 1e9 }[(m[2] || "").toLowerCase()] || 1); };
async function aiAnswer(q) {
  const s = q.toLowerCase().trim(); const live = tokens.filter((t) => volUsd(t) > 20);
  if (!tokens.length) return `<p>I'm still loading the market. Ask me again in a second.</p>`;
  if (/^(hi|hey|hello|gm|yo|selam|merhaba)\b/.test(s)) return `<p>Hey 👋 I'm watching <b>${num(tokens.length)}</b> ${esc(C.name)} coins on ${pads().length} launchpads right now. Ask me what's pumping, what's new, which coins look safe, or about any coin by its ticker.</p>` + aiFollow(["What's pumping?", "Safe new coins under $50K", "Who is smart money buying?"]);
  const named = aiFind(q); const pad = pads().find((p) => p.name !== "Other" && s.includes(p.name.toLowerCase()));
  if (named.length && /safe|rug|risk|scam|legit|trust|honeypot/.test(s)) {
    const t = named[0], g = safe(t), [k, txt] = lab(g.score);
    return `<p><b>${esc(t.symbol)}</b> gets <span class="sf sf-${k}">${txt}</span> (${g.score}/100). ${g.why.length ? "Why: " + g.why.map(esc).join(", ") + "." : "Nothing alarming on-chain: holders are spread, the creator hasn't dumped, no big bot bundles."} It has ${num(t.holders)} holders${t.top10_pct != null && t.top10_pct <= 100 ? ` and the top 10 wallets hold ${t.top10_pct.toFixed(0)}%` : ""}.</p>` + aiCards([t]) + aiFollow([`Who is buying ${t.symbol}?`, "Safe new coins under $50K"]);
  }
  if (named.length >= 2 && /vs|versus|compare|or|better/.test(s)) {
    const [a, b] = named; const lead = volUsd(a) >= volUsd(b) ? a : b;
    return `<p><b>${esc(a.symbol)}</b>: ${usd(mcUsd(a))}, ${pct(a.change24)} today, ${num(a.holders)} holders. <b>${esc(b.symbol)}</b>: ${usd(mcUsd(b))}, ${pct(b.change24)}, ${num(b.holders)} holders. <b>${esc(lead.symbol)}</b> has more money moving (${usd(volUsd(lead))} in 24h).</p>` + aiCards([a, b]);
  }
  if (named.length && /buy|buying|who|smart|whale/.test(s)) {
    const t = named[0]; await Promise.allSettled([loadSmart(), loadWhales()]);
    const sm = smartBuys.filter((x) => x.token?.toLowerCase() === t.address.toLowerCase()); const wh = whales.filter((x) => x.token?.toLowerCase() === t.address.toLowerCase());
    return `<p>Last 24h on <b>${esc(t.symbol)}</b>: ${sm.length ? `<b>${sm.length}</b> buys from wallets with a winning record` : "no buys from proven wallets"}${wh.length ? `, and <b>${wh.length}</b> big buys (biggest ${usd(wh[0].hype * hypeUsd)})` : ""}. ${num(t.buys24 || 0)} buys vs ${num(t.sells24 || 0)} sells overall.</p>` + aiCards([t]);
  }
  if (named.length) { const t = named[0]; return `<p><b>${esc(t.name || t.symbol)}</b> ($${esc(t.symbol)}) on ${esc(padName(t))}: ${usd(mcUsd(t))} market cap, ${pct(t.change24)} today, ${usd(volUsd(t))} traded in 24h, ${num(t.holders)} holders${t.created_at ? `, launched ${ago(t.created_at)} ago` : ""}.</p>` + aiCards([t]) + aiFollow([`Is ${t.symbol} safe?`, `Who is buying ${t.symbol}?`]); }
  if (/smart|winning|good wallets|who.*buy/.test(s)) {
    await loadSmart(); const by = new Map(); for (const x of smartBuys) { const t = x.token && byAddr.get(x.token.toLowerCase()); if (t) by.set(t, (by.get(t) || 0) + 1); }
    const top = [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5); if (!top.length) return `<p>No buys from proven wallets in the last 24h yet.</p>`;
    return `<p>Wallets with a winning record bought these the most in the last 24h. <b>${esc(top[0][0].symbol)}</b> leads with ${top[0][1]} buys.</p>` + aiCards(top.map(([t]) => t));
  }
  if (/whale|big buy/.test(s)) { await loadWhales(); const ts = [...new Set(whales.map((w) => byAddr.get((w.token || "").toLowerCase())).filter(Boolean))].slice(0, 5); return ts.length ? `<p>The biggest single buys in the last 24h went into:</p>` + aiCards(ts) : `<p>No big buys in the last 24h.</p>`; }
  if (/dev|creator|dump|rug/.test(s) && /sell|sold|dump|rug/.test(s)) { await loadSmart(); const ts = [...new Set(devSells.map((d) => byAddr.get((d.token || "").toLowerCase())).filter(Boolean))].slice(0, 5); return ts.length ? `<p>Creators sold their own coin in the last 24h on these. Careful:</p>` + aiCards(ts) : `<p>No creator sells in the last 24h. 👍</p>`; }
  if (/launchpad|which pad|best pad|pads/.test(s) && !pad) { const ps = pads().filter((p) => p.name !== "Other").slice(0, 5); return `<p>Launchpads by 24h volume:</p><div class="ai-list">${ps.map((p, i) => `<a class="ai-c" href="#pad=${encodeURIComponent(p.name)}"><span class="av" style="background:${hue(p.name)}">${i + 1}</span><span class="nm"><b>${esc(p.name)}</b><small>${num(p.coins)} coins</small></span><span class="v"><b>${usd(p.vol)}</b></span></a>`).join("")}</div>`; }
  if (/market|overall|today|summary|how is|how's/.test(s)) {
    const up = live.filter((t) => (t.change24 ?? 0) > 0).length; const vol = tokens.reduce((a, t) => a + cvol(t), 0); const fresh = tokens.filter(isNew).length;
    return `<p>${live.length && up / live.length > 0.6 ? "A green day" : live.length && up / live.length < 0.4 ? "A red day" : "A mixed day"} on ${esc(C.name)}: ${usd(vol)} traded in 24h, ${live.length ? Math.round((up / live.length) * 100) : 0}% of active coins are up, and ${num(fresh)} new coins launched.</p>` + aiCards([...tokens].sort((a, b) => volUsd(b) - volUsd(a)).slice(0, 3));
  }
  let list = pad ? tokens.filter((t) => padName(t) === pad.name) : tokens.slice(); let title = pad ? `${pad.name} coins` : "coins";
  if (/safe|legit|trust/.test(s)) { list = list.filter((t) => safe(t).score >= 80); title = "safe " + title; }
  const amt = moneyIn(s.replace(/\d+\s?(h|hour|hours|min)/g, ""));
  if (amt >= 100 && /under|below|less|cheap|small|<|max/.test(s)) { list = list.filter((t) => (mcUsd(t) || 0) > 0 && mcUsd(t) < amt); title += ` under ${usd(amt)}`; }
  else if (amt >= 100 && /over|above|more|big|>|min/.test(s)) { list = list.filter((t) => mcUsd(t) > amt); title += ` over ${usd(amt)}`; }
  if (/new|fresh|launch|just|young/.test(s)) { list = list.filter((t) => t.created_at && Date.now() - Date.parse(t.created_at) < 86400e3 && volUsd(t) > 0).sort(sorters.new); title += " launched in the last 24h"; }
  else if (/volume|traded|busy|active|most/.test(s)) { list.sort((a, b) => volUsd(b) - volUsd(a)); title += " by 24h volume"; }
  else if (/dump|down|losing|red|worst|loser/.test(s)) { list = list.filter((t) => volUsd(t) > 50 && (t.change24 ?? 0) < 0).sort((a, b) => a.change24 - b.change24); title += " falling the most"; }
  else { list = list.filter((t) => volUsd(t) > 50).sort((a, b) => (b.change24 ?? -1e9) * Math.log10(10 + volUsd(b)) - (a.change24 ?? -1e9) * Math.log10(10 + volUsd(a))); title += " pumping the most today"; }
  list = list.slice(0, 5);
  if (!list.length) return `<p>Nothing matches ${esc(title)} right now. Try a bigger range or another question.</p>` + aiFollow(["What's pumping?", "How is the market today?"]);
  return `<p>Here are the ${esc(title)}.</p>` + aiCards(list) + aiFollow(list[0] ? [`Is ${list[0].symbol} safe?`, "Who is smart money buying?"] : []);
}
function aiOpen() {
  const p = $("aip"); if (!p.dataset.ready) {
    p.dataset.ready = 1;
    p.innerHTML = `<div class="ai-in" role="dialog" aria-label="Ask AI"><div class="ai-h"><span class="ai-face"><img src="/assets/aai/face.png" alt=""></span><div><b>Ask AI</b><span>Reads every ${esc(C.name)} coin, live</span></div><button class="sh-x" data-close aria-label="Close">✕</button></div>
      <div class="ai-log" id="ai-log"><div class="ai-a"><p>Hi! Ask me anything about ${esc(C.name)} coins: what's pumping, what's safe, who's buying.</p>${aiFollow(["🔥 What's pumping?", "✅ Safe new coins under $50K", "🧠 Who is smart money buying?", "🚨 Any dev selling?", "🏆 Best launchpad today?"])}</div></div>
      <form class="ai-f" id="ai-f"><input id="ai-q" placeholder="Ask about any coin or launchpad…" autocomplete="off" enterkeyhint="send"><button aria-label="Send">➤</button></form><p class="ai-n">Not financial advice.</p></div>`;
    const ask = async (q) => {
      q = q.replace(/^[^\w$]+/, "").trim(); if (!q) return; const log = $("ai-log");
      log.insertAdjacentHTML("beforeend", `<div class="ai-q">${esc(q)}</div><div class="ai-a ai-wait"><i></i><i></i><i></i></div>`); log.scrollTop = log.scrollHeight;
      ai.bot?.classList.add("think"); const t0 = Date.now(); let html; try { html = await aiAnswer(q); } catch { html = `<p>Something went wrong reading the chain. Try again.</p>`; }
      await new Promise((r) => setTimeout(r, Math.max(0, 650 - (Date.now() - t0)))); ai.bot?.classList.remove("think");
      const w = log.querySelector(".ai-wait:last-child"); w.classList.remove("ai-wait"); w.innerHTML = html; log.scrollTop = log.scrollHeight; haptic(false);
    };
    $("ai-f").addEventListener("submit", (e) => { e.preventDefault(); const q = $("ai-q").value; $("ai-q").value = ""; ask(q); });
    p.addEventListener("click", (e) => {
      if (e.target === p || e.target.closest("[data-close]")) return aiClose();
      const c = e.target.closest("[data-q]"); if (c) return ask(c.dataset.q);
      if (e.target.closest("a.ai-c")) aiClose();
    });
  }
  p.hidden = false; requestAnimationFrame(() => p.classList.add("open")); ai.open = true; haptic(true);
  if (matchMedia("(min-width:761px)").matches) setTimeout(() => $("ai-q")?.focus(), 250);
}
function aiClose() { const p = $("aip"); p.classList.remove("open"); setTimeout(() => (p.hidden = true), 240); ai.open = false; }
$("ask-btn").addEventListener("click", aiOpen);
/* the floating mascot (phones): drag anywhere, pinch to resize, tap to open */
(function floatMascot() {
  const box = $("aib"); ai.bot = $("aib-bot"); mountMascot(ai.bot);
  const pos = store.get("es_aib2", null); let k = Math.min(1, Math.max(0.5, pos?.k || 0.7));
  const apply = () => { box.style.setProperty("--k", k); if (pos) { box.style.left = pos.x + "px"; box.style.top = pos.y + "px"; box.style.right = "auto"; box.style.bottom = "auto"; } };
  apply();
  addEventListener("scroll", () => box.classList.toggle("away", scrollY > 300), { passive: true });
  const pts = new Map(); let start = null, moved = false, pinch = null;
  box.addEventListener("pointerdown", (e) => { pts.set(e.pointerId, e); box.setPointerCapture(e.pointerId); const r = box.getBoundingClientRect(); start = { x: e.clientX, y: e.clientY, l: r.left, t: r.top }; moved = false;
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), k }; } });
  box.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e);
    if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; k = Math.min(1.8, Math.max(0.6, pinch.k * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch.d)); box.style.setProperty("--k", k); moved = true; return; }
    const dx = e.clientX - start.x, dy = e.clientY - start.y; if (!moved && Math.hypot(dx, dy) < 6) return; moved = true;
    const W = innerWidth, H = innerHeight, r = box.getBoundingClientRect();
    const x = Math.min(W - r.width, Math.max(0, start.l + dx)), y = Math.min(H - r.height - 70, Math.max(60, start.t + dy));
    Object.assign(box.style, { left: x + "px", top: y + "px", right: "auto", bottom: "auto" });
  });
  const end = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (pts.size) return;
    const r = box.getBoundingClientRect(); if (moved) store.set("es_aib2", { x: r.left, y: r.top, k }); else aiOpen(); };
  box.addEventListener("pointerup", end); box.addEventListener("pointercancel", end);
  const tips = ["Is this coin safe? 👀", "Ask me anything 👋", "What's pumping? 🔥", "Who's buying? 🧠"]; let ti = 0;
  setInterval(() => { if (document.hidden || ai.open) return; const b = $("aib-tip"); b.textContent = tips[ti++ % tips.length]; b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); }, 7000);
})();


/* ====================================================================================
   Paid promotions: Verified profile, Boost, Banner. Paid in USDC or HYPE, checked on-chain.
   ==================================================================================== */
const PROFILE = new Map(), BOOST = new Map(); let BANNERS = [], PLANS = [];
/* promotions survive a database hiccup: the last good copy is kept in this browser, and our own pinned coin always has its profile */
const PROMO_CK = "es_promos_v2";
const HOUSE_PROFILE = new Map([["3wjjyngqt6aspq38cwer3w1agkfircjpbzvhekvrxbyj", { logo: "https://elyscreener.com/assets/icon-512.png", website: "https://elyscreener.com", x: "https://x.com/elyscreener", about: "The ElyScreener coin on Solana. Official contract address is posted only on @elyscreener." }], ["0x17f46686ffc4b6e01d1ec530d07f3705b76bcf1e", { logo: "https://arkhampad.com/icon-512.png", website: "https://arkhampad.com", x: "https://x.com/arkhampad", about: "Arkham is Elysium's launchpad. Launch a coin in one transaction, trade it live, and see what the dev is doing before you buy." }], ["0x0ef67ef106ae33bf670671197512014fe229bf97", { logo: "https://elyai-4fe.pages.dev/assets/logo-160.png", website: "https://elyai-4fe.pages.dev", x: "https://x.com/Elyai_ely", about: "The AI that reads every coin on Elysium live and answers in plain words. Free for everyone." }]]);
const mergeHouse = () => { for (const [a, d] of HOUSE_PROFILE) { if (!PROFILE.has(a)) PROFILE.set(a, d); if (!BOOST.has(a)) BOOST.set(a, null); } };
try { const c = JSON.parse(localStorage.getItem(PROMO_CK) || "null"); if (c && Date.now() - c.at < 3 * 86400e3) { for (const [a, d] of c.profile || []) PROFILE.set(a, d); for (const [a, e] of c.boost || []) if (!e || Date.parse(e) > Date.now()) BOOST.set(a, e); BANNERS = (c.banners || []).filter((b) => !b.ends || Date.parse(b.ends) > Date.now()); } } catch {}
mergeHouse();
const VF = `<svg viewBox="0 0 24 24"><path d="M12 2l2.4 1.8 3-.2.9 2.9 2.5 1.7-1 2.8 1 2.8-2.5 1.7-.9 2.9-3-.2L12 22l-2.4-1.8-3 .2-.9-2.9-2.5-1.7 1-2.8-1-2.8 2.5-1.7.9-2.9 3 .2z"/><path d="m8.5 12.2 2.4 2.3 4.6-4.8" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const padTick = (n, bare) => (sponsored(n) ? `<i class="vf" title="Verified launchpad">${VF}</i>${bare || n === OWN_PAD ? "" : `<em class="spn">Ad</em>`}` : "");
/* made-up market caps: a few wallets hold everything, so the price means nothing. They stay out of Trending / Gainers / Losers (search still finds them). */
/* copies of a real coin: same symbol as an official coin but another address, or a day-old copy priced absurdly far above an older coin with the same symbol */
function copycats(list) {
  const off = new Map(Object.entries(C.official || {}).map(([s, ad]) => [s.toLowerCase(), String(ad).toLowerCase()])), out = new Set(), by = new Map();
  for (const t of list) { const s = String(t.symbol || "").trim().toLowerCase(); if (!s) continue; const o = off.get(s); if (o && t.address.toLowerCase() !== o) out.add(t.address.toLowerCase()); (by.get(s) || by.set(s, []).get(s)).push(t); }
  for (const g of by.values()) { if (g.length < 2) continue; const old = g.filter((t) => Date.now() - Date.parse(t.created_at) > 3 * 86400e3 && (mcUsd(t) || 0) > 0); if (!old.length) continue; const ref = Math.max(...old.map((t) => mcUsd(t) || 0)); for (const t of g) if (Date.now() - Date.parse(t.created_at) < 2 * 86400e3 && (mcUsd(t) || 0) > ref * 10 && !pinned(t)) out.add(t.address.toLowerCase()); }
  return out;
}
const junk = (t) => !pinned(t) && !EXT(t) && !UNS(t) && (t.holders || 0) < 10 && mcUsd(t) > 100000; /* under 10 holders but a six-figure market cap: a made-up price */
const noPromo = (t) => /^elyai$/i.test(t.symbol || "") || (t.address || "").toLowerCase() === ARK_ADDR; /* ElyAI: no tick, no boost, ranks by its own volume */
const vfB = (t) => (!noPromo(t) && (PROFILE.has(t.address.toLowerCase()) || BOOST.has(t.address.toLowerCase()) || pinned(t)) ? `<i class="vf" title="Verified by its team">${VF}</i>` : "");
const isBoosted = (t) => !noPromo(t) && (BOOST.has(t.address.toLowerCase()) || pinned(t));
/** 2 = paid boost (has an end date), 1 = our own pinned coin (no end date), 0 = not boosted. */
const boostRank = (t) => { if (noPromo(t)) return 0; if (pinned(t)) return 3; if (t.launchpad === "ElyScreener" && t.created_at && Date.now() - Date.parse(t.created_at) < 300000) return 2; const a = t.address.toLowerCase(); return !BOOST.has(a) ? 0 : BOOST.get(a) ? 2 : 1; };
const boostB = (t) => (isBoosted(t) ? `<i class="rkt" title="Boosted">🚀</i>` : ""); /* just the rocket: no box, no word */
let promosAt = 0;
/* every promoted coin (our pinned one, verified profiles, boosts) is always in the lists, even when it trades too little to be in the top rows we load */
const PCOLS = "address,name,symbol,decimals,supply,uri,image,launchpad,venue,pool,manager,whype,token_is0,fee,tick_spacing,hooks,creator,created_at,price_hype,mcap_hype,mcap_usd,vol24_hype,buys24,sells24,change24,holders,top10_pct,last_trade_at";
async function ensurePromoted() {
  const want = new Set([...PIN_FIRST, ...PROFILE.keys(), ...BOOST.keys()]); const miss = [...want].filter((a) => !byAddr.has(a)); if (!miss.length) return;
  const list = miss.flatMap((a) => { try { return [a, getAddress(a)]; } catch { return [a]; } }).join(",");
  const rows = await rest(`ely_tokens?select=${PCOLS}&address=in.(${list})&limit=100`);
  for (const t of rows) { const k = t.address.toLowerCase(); if (byAddr.has(k) || !t.symbol) continue; byAddr.set(k, t); tokens.push(t); }
}
async function loadPromos() {
  if (Date.now() - promosAt < 30e3) return; promosAt = Date.now();
  try {
    const rows = await rest("rpc/es_promos"); PROFILE.clear(); BOOST.clear(); BANNERS = [];
    for (const r of rows) { const a = (r.token || "").toLowerCase(); if (r.kind === "profile" && !PROFILE.has(a)) PROFILE.set(a, r.data || {}); else if (r.kind === "boost") BOOST.set(a, r.ends_at); else if (r.kind === "banner" && r.data?.image) BANNERS.push({ ...r.data, house: !r.ends_at }); }
    // paying advertisers come first: our own (house) banners only show when no paid banner is running
    if (BANNERS.some((b) => !b.house)) BANNERS = BANNERS.filter((b) => !b.house);
    mergeHouse(); try { localStorage.setItem(PROMO_CK, JSON.stringify({ at: Date.now(), profile: [...PROFILE], boost: [...BOOST], banners: BANNERS })); } catch {}
  } catch { mergeHouse(); }
}
function applyPromos() { for (const [a, d] of PROFILE) { const t = byAddr.get(a); if (t && d.logo) t.image = d.logo; } }
let bannerI = 0, bannerT = 0; const IMG_OK = new Set(), IMG_TRY = new Set();
/* the launchpad's own banner is drawn in code (not an image) so it stays sharp and can animate; it shares the slot with the other banners, one change a minute */
const ELYS_BANNER = `<a class="elyb" href="/?chain=solana#coin=3wJJyngqt6ASpQ38cwER3w1AGkFiRcjpbzvhEKvRXByj"><img class="am" src="/assets/mark.svg" alt="" width="52" height="52"><span class="at"><b>$ELYS is live on Solana</b><span class="as">Buy and sell right here on ElyScreener</span></span><span class="adv">Buy $ELYS</span></a>`;
const ELY_BANNER = `<a class="elyb" href="#promote"><img class="am" src="/assets/mark.svg" alt="" width="52" height="52"><span class="at"><b>Promote your project here</b><span class="as">Verified profile, boost and banner</span></span><span class="adv">Advertise</span></a>`;
/* Sasa (sasapad.fun) has a permanent place in the slot: it is always in the rotation, next to paid banners */
const SASA_BANNER = `<a class="elyb sasab" href="https://sasapad.fun" target="_blank" rel="noopener sponsored"><span class="sl"><svg class="sic" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="24" fill="#18110B"/><circle cx="50" cy="19" r="7" fill="#FBB024"/><path d="M20 58 50 36 80 58" fill="none" stroke="#FBB024" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 80 50 58 80 80" fill="none" stroke="#FF6A1F" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="sw"><i>sa</i><i class="o">sa</i></span></span><span class="at"><b>Trade any coin. <em>Launch your own.</em></b><span class="as">Spot · Futures · Predictions · WHALES · one USDC balance</span><span class="sch"><u>Solana</u><u>Base</u><u>BNB</u><u>Robinhood</u><u>Arc</u><u>Ethereum</u></span></span><span class="adv">Open sasa</span></a>`;
function renderBanner() {
  const el = $("pbanner"); if (!el) return;
  const list = () => { const paid = BANNERS.filter((b) => !/arkhampad\.com|elyai/i.test((b.url || "") + " " + (b.title || ""))); return [{ elys: true }, { sasa: true }, { elys: true }, ...paid, { elys: true }, { ely: true }]; };
  /* a paid banner is only shown once its picture is loaded; until then our own banner fills the slot, so the slot is never an empty grey box (slow phones) */
  for (const b of BANNERS) if (b.image && !IMG_OK.has(b.image) && !IMG_TRY.has(b.image)) { IMG_TRY.add(b.image); const im = new Image(); im.onload = () => { IMG_OK.add(b.image); const e2 = $("pbanner"); if (e2) { e2.dataset.k = ""; renderBanner(); } }; im.src = b.image; }
  const show = () => {
    const L = list(); let b = null; for (let n = 0; n < L.length && !b; n++) { const c = L[bannerI++ % L.length]; if (c.ely || c.elys || c.sasa || IMG_OK.has(c.image)) b = c; } b = b || { sasa: true }; el.hidden = false; el.classList.remove("in"); void el.offsetWidth;
    if (b.elys) { el.className = "pbanner elyk in"; el.innerHTML = ELYS_BANNER + `<a class="ad" href="#promote" title="Put your coin or launchpad here">Ad</a>`; return; }
    if (b.sasa) { el.className = "pbanner elyk sasak in"; el.innerHTML = SASA_BANNER + `<a class="ad" href="#promote" title="Put your coin or launchpad here">Ad</a>`; return; }
    if (b.ely) { el.className = "pbanner elyk in"; el.innerHTML = ELY_BANNER + `<a class="ad" href="#promote" title="Put your coin or launchpad here">Ad</a>`; return; }
    el.className = "pbanner in";
    el.innerHTML = `<a href="${esc(b.url || "#")}" target="_blank" rel="noopener sponsored nofollow"><img src="${esc(b.image)}" alt="${esc(b.title || "Sponsored")}" onerror="var p=this.closest('.pbanner');if(p)p.hidden=true"></a><a class="ad" href="#promote" title="Put your coin or launchpad here">Ad<span class="adx"> · Advertise here</span></a>`;
  };
  if (el.dataset.k !== String(BANNERS.length)) { el.dataset.k = String(BANNERS.length); bannerI = 0; show(); }
  if (!bannerT) bannerT = setInterval(() => { const e2 = $("pbanner"); if (e2 && !e2.closest("[hidden]")) show(); }, 60000);
}
/* the Promote page */
const PLAN_LIST = [
  ["profile", "profile", 129, "Verified profile", "one time"], ["boost12", "boost", 49, "12 hours", ""], ["boost24", "boost", 89, "24 hours", "most popular"], ["boost72", "boost", 199, "3 days", "best value"],
  ["banner1", "banner", 149, "24 hours", ""], ["banner7", "banner", 699, "7 days", "best value"],
];
let prKind = "profile", prPlan = "profile", prCoin = null, prAsset = "USDC";
function usdcAddr() { const c = new Map(); for (const t of tokens) if (t.venue === "cl" && t.whype) c.set(t.whype.toLowerCase(), (c.get(t.whype.toLowerCase()) || 0) + 1); return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || C.usdc || ""; }
function renderPromote(v) {
  const [k, a] = (v || "").split(":"); if (["profile", "boost", "banner"].includes(k)) { prKind = k; prPlan = PLAN_LIST.find((p) => p[1] === k && (k !== "boost" || p[0] === "boost24"))[0]; }
  if (a && byAddr.get(a.toLowerCase())) prCoin = byAddr.get(a.toLowerCase());
  $("pr-cards").querySelectorAll(".pr-c").forEach((b) => b.classList.toggle("on", b.dataset.k === prKind));
  drawPromoForm();
}
function drawPromoForm() {
  const plans = PLAN_LIST.filter((p) => p[1] === prKind); const plan = PLAN_LIST.find((p) => p[0] === prPlan) || plans[0]; prPlan = plan[0];
  const coinBox = prKind === "banner" ? "" : `<label class="pf-l">Your coin<div class="pf-coin">${prCoin ? `<span class="pf-sel">${avatar(prCoin)}<b>${esc(prCoin.symbol)}</b><small>${esc(padName(prCoin))} · ${short(prCoin.address)}</small><button type="button" data-clear aria-label="Change coin">✕</button></span>` : `<input id="pf-q" placeholder="Paste the contract address or type the ticker" autocomplete="off" spellcheck="false"><div class="pf-hits" id="pf-hits"></div>`}</div></label>`;
  const fields = prKind === "profile" ? `<div class="pf-g"><label class="pf-l">Logo image link<input name="logo" placeholder="https://…/logo.png"></label><label class="pf-l">Website<input name="website" placeholder="https://"></label><label class="pf-l">X (Twitter)<input name="x" placeholder="https://x.com/…"></label><label class="pf-l">Telegram<input name="telegram" placeholder="https://t.me/…"></label></div><label class="pf-l">About your coin <small>(280 characters)</small><textarea name="about" maxlength="280" rows="3" placeholder="What is it, why should people care?"></textarea></label>`
    : prKind === "banner" ? `<div class="pf-g"><label class="pf-l">Banner image link <small>(1200 × 200 px)</small><input name="image" placeholder="https://…/banner.png"></label><label class="pf-l">Where it links to<input name="url" placeholder="https://"></label></div><label class="pf-l">Short title<input name="title" maxlength="60" placeholder="e.g. Launch on our pad, 0% fees this week"></label><div class="pf-prev" id="pf-prev" hidden></div>` : "";
  const hype = hypeUsd ? (plan[2] / hypeUsd) * 1.01 : 0;
  $("pr-form").innerHTML = `<form id="pf">${coinBox}${plans.length > 1 ? `<div class="pf-plans">${plans.map((p) => `<button type="button" class="pf-p${p[0] === prPlan ? " on" : ""}" data-plan="${p[0]}"><b>${p[3]}</b><span>$${p[2]}</span>${p[4] ? `<em>${p[4]}</em>` : ""}</button>`).join("")}</div>` : ""}${fields}
    <div class="pf-pay"><div class="pf-asset"><button type="button" data-asset="USDC" class="${prAsset === "USDC" ? "on" : ""}">USDC</button><button type="button" data-asset="HYPE" class="${prAsset === "HYPE" ? "on" : ""}">HYPE</button></div>
    <div class="pf-tot"><span>Total</span><b>${prAsset === "USDC" ? `$${plan[2]} USDC` : hype ? `${hype.toFixed(3)} ${SYM}` : "—"}</b>${prAsset === "HYPE" ? `<small>≈ $${plan[2]}</small>` : ""}</div></div>
    <button class="pf-go" id="pf-go" ${C.payTo ? "" : "disabled"}>${C.payTo ? `Pay & go live` : "Payments open soon"}</button>
    <p class="pf-fine">Paid on Elysium straight from your wallet. It goes live as soon as the payment is confirmed on-chain, usually within a minute. Content that impersonates others or links to scams is removed without refund.</p></form><div id="pf-st"></div>`;
  const q = $("pf-q"); if (q) q.addEventListener("input", () => {
    const v = q.value.trim().toLowerCase(); const hits = !v ? [] : /^0x[0-9a-f]{40}$/.test(v) ? [byAddr.get(v)].filter(Boolean) : tokens.filter((t) => t.symbol.toLowerCase().startsWith(v)).sort((a, b) => volUsd(b) - volUsd(a)).slice(0, 6);
    $("pf-hits").innerHTML = hits.map((t) => `<button type="button" data-pick="${t.address}">${avatar(t)}<b>${esc(t.symbol)}</b><small>${esc(padName(t))} · ${usd(mcUsd(t))}</small></button>`).join("") || (v ? `<p>No Elysium coin found.</p>` : "");
  });
  const img = $("pr-form").querySelector('input[name="image"]'); if (img) img.addEventListener("input", () => { const p = $("pf-prev"), u = img.value.trim(); p.hidden = !/^https:\/\//.test(u); p.innerHTML = p.hidden ? "" : `<img src="${esc(u)}" alt="Banner preview">`; });
}
$("pr-cards").addEventListener("click", (e) => { const b = e.target.closest(".pr-c"); if (!b) return; prKind = b.dataset.k; prPlan = PLAN_LIST.find((p) => p[1] === prKind && (prKind !== "boost" || p[0] === "boost24"))[0]; $("pr-cards").querySelectorAll(".pr-c").forEach((x) => x.classList.toggle("on", x === b)); drawPromoForm(); });
$("pr-form").addEventListener("click", (e) => {
  const pk = e.target.closest("[data-pick]"); if (pk) { prCoin = byAddr.get(pk.dataset.pick.toLowerCase()); return drawPromoForm(); }
  if (e.target.closest("[data-clear]")) { prCoin = null; return drawPromoForm(); }
  const pl = e.target.closest("[data-plan]"); if (pl) { prPlan = pl.dataset.plan; return drawPromoForm(); }
  const as = e.target.closest("[data-asset]"); if (as) { prAsset = as.dataset.asset; return drawPromoForm(); }
});
$("pr-form").addEventListener("submit", async (e) => {
  e.preventDefault(); const go = $("pf-go"); if (!C.payTo) return;
  const plan = PLAN_LIST.find((p) => p[0] === prPlan); if (prKind !== "banner" && !prCoin) return toast("Pick your coin first.");
  const data = {}; $("pf").querySelectorAll("input[name], textarea[name]").forEach((i) => (data[i.name] = i.value.trim()));
  for (const k of ["logo", "website", "x", "telegram", "image", "url"]) if (data[k] && !/^https:\/\//i.test(data[k])) return toast(`The ${k} link must start with https://`);
  if (prKind === "banner" && (!data.image || !data.url)) return toast("Add the banner image link and where it should link to.");
  try {
    go.disabled = true; go.textContent = "Confirm in your wallet…";
    if (!account && !(await connect())) throw new Error("Connect a wallet to pay.");
    await ensureChain();
    let hash;
    if (prAsset === "HYPE") { if (!hypeUsd) throw new Error("HYPE price not loaded yet, try again in a moment."); const wei = BigInt(Math.ceil((plan[2] / hypeUsd) * 1.01 * 1e6)) * 10n ** 12n; hash = await send({ to: getAddress(C.payTo), value: wei }); }
    else { const u = usdcAddr(); if (!u) throw new Error("USDC isn't available on Elysium yet. Pay with HYPE."); const dec = await pub.readContract({ address: getAddress(u), abi: parseAbi(["function decimals() view returns (uint8)"]), functionName: "decimals" }).catch(() => 6); hash = await send({ to: getAddress(u), data: encodeFunctionData({ abi: ERC20, functionName: "transfer", args: [getAddress(C.payTo), BigInt(plan[2]) * 10n ** BigInt(dec)] }) }); }
    go.textContent = "Payment sent ✓";
    const r = await fetch(`${C.api}/rpc/es_order_submit`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ p_plan: plan[0], p_token: prCoin?.address || null, p_asset: prAsset, p_payer: account, p_tx: hash, p_data: data }) });
    if (!r.ok) throw new Error("Payment went through but the order didn't save. Message @elyscreener with this tx: " + hash);
    watchOrder(hash, plan);
  } catch (err) { go.disabled = false; go.textContent = "Pay & go live"; window.esErr?.("promo", err); if (!/rejected|denied/i.test(String(err?.message))) toast(esc(err?.shortMessage || err?.message || "Payment failed")); }
});

/* the launch page: a promotion is paid in HYPE first (payHash), then registered for the new coin (submitOrder). The payment is verified on-chain like on the Promote page */
async function payHash(planId) {
  const plan = PLAN_LIST.find((p) => p[0] === planId); if (!plan || !C.payTo) throw new Error("Payments open soon.");
  if (!account && !(await connect())) throw new Error("Connect a wallet to pay.");
  await ensureChain(); if (!hypeUsd) throw new Error("HYPE price not loaded yet, try again in a moment.");
  const wei = BigInt(Math.ceil((plan[2] / hypeUsd) * 1.01 * 1e6)) * 10n ** 12n;
  return await send({ to: getAddress(C.payTo), value: wei });
}
async function submitOrder(planId, coin, hash, data) {
  const plan = PLAN_LIST.find((p) => p[0] === planId);
  for (let i = 0; i < 3; i++) {
    const r = await fetch(`${C.api}/rpc/es_order_submit`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ p_plan: plan[0], p_token: coin.toLowerCase(), p_asset: "HYPE", p_payer: account, p_tx: hash, p_data: data || {} }) }).catch(() => null);
    if (r?.ok) return hash; await new Promise((x) => setTimeout(x, 1500));
  }
  throw new Error("Payment went through but the order didn't save. Message @elyscreener with this tx: " + hash);
}
/* a coin launched here shows up at once, before the index has seen it */
function addToken(t) {
  const k = t.address.toLowerCase(); const mc = t.startMc > 0 ? t.startMc : null; delete t.startMc;
  const row = { decimals: 18, fee: 10000, tick_spacing: 200, hooks: null, manager: null, whype: null, token_is0: false, price_hype: mc ? mc / 1e9 : null, mcap_hype: mc, mcap_usd: mc && hypeUsd ? mc * hypeUsd : null, vol24_hype: 0, buys24: 0, sells24: 0, change24: 0, holders: 1, top10_pct: null, last_trade_at: null, ...t };
  PENDING.set(k, row); if (byAddr.has(k)) Object.assign(byAddr.get(k), row); else { tokens.unshift(row); byAddr.set(k, row); }
  try { localStorage.setItem("es_pending", JSON.stringify([...PENDING.values()])); } catch {}
}
async function watchOrder(hash, plan) {
  const st = $("pf-st") || document.createElement("div"); { const pfe = $("pf"); if (pfe) pfe.hidden = true; } haptic(true);
  const draw = (s, note) => (st.innerHTML = `<div class="pf-done ${s}"><span>${s === "paid" ? "🎉" : s === "rejected" ? "⚠" : "⏳"}</span><b>${s === "paid" ? "You're live!" : s === "rejected" ? "Payment not accepted" : "Checking your payment on-chain…"}</b><p>${s === "paid" ? `${esc(plan[3])} is now showing on ElyScreener.` : s === "rejected" ? esc(note || "") + ". Message @elyscreener on X with your tx and we'll sort it out." : "This usually takes under a minute. You can leave this page; it goes live by itself."}</p><code>${short(hash)}</code>${s === "paid" && prCoin ? `<a href="#coin=${prCoin.address}">See your coin →</a>` : ""}</div>`);
  draw("pending");
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    try { const [o] = await rest(`rpc/es_order_status?p_tx=${hash}`); if (o && o.status !== "pending") { draw(o.status, o.note); if (o.status === "paid") { promosAt = 0; haptic(true); refresh(); } return; } } catch {}
  }
}

let lastRef = 0;
async function refresh() { if (Date.now() - lastRef < 15000) return; lastRef = Date.now(); try { const rs = await Promise.allSettled([loadHype(), loadTokens(), loadSafety(), loadPromos(), loadTotals(), loadSpark()]); if (rs[1].status === "rejected" && !tokens.length) throw rs[1].reason; try { await ensurePromoted(); } catch {} try { applyPromos(); renderTicker(); saveCache(); checkAlarms(); checkFollow(); prefetchHolders(); } catch {} } catch (e) { if (!tokens.length) { for (const id of ["pads", "hlist", "list"]) { const el = $(id); if (el) el.innerHTML = `<div class="empty">Reconnecting to the market data… this page retries by itself.</div>`; } setTimeout(() => { lastRef = 0; refresh().then(() => { try { route(); } catch {} }); }, 6000); } return; }
  if (!$("home").hidden) renderHome(); else if (!$("pad").hidden) renderPad(); else if (!$("coins").hidden) renderCoins(); else if (!$("new").hidden) renderNew(); else if (!$("fresh").hidden) renderFresh(); else if (!$("launchpads").hidden) renderPads(); else if (cur) { cur = byAddr.get(cur.address.toLowerCase()) || cur; $("c-price").textContent = usd(mcUsd(cur)); $("c-chg").innerHTML = pct(cur.change24) + ` <span style="color:var(--dim)">MC · ${price((cur.price_hype || 0) * hypeUsd)}</span>`; $("s-mc").textContent = usd(mcUsd(cur)); $("s-vol").textContent = usd(volUsd(cur)); drawGrade(); } }
$("xlink").href = C.x; $("yr").textContent = new Date().getFullYear();
addEventListener("hashchange", route);
// show the last-seen list instantly (if any), then load fresh data; refresh every 45s only while the tab is visible
// a direct coin/wallet link waits for the full list (the cached one only holds the top coins)
if (!/^#(coin|wallet)=/.test(location.hash) && loadCache()) { try { renderTicker(); } catch {} route(); refresh(); } else refresh().then(route);
setInterval(() => { if (!document.hidden) refresh(); }, 45000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
/* live pulse: every 8s one light query for the 150 busiest coins; the rows on screen update in place and flash green (up) or red (down) */
let pulseT = 0;
const flash = (el, dir) => { if (!el || !dir) return; el.classList.remove("fl-up", "fl-dn"); void el.offsetWidth; el.classList.add(dir > 0 ? "fl-up" : "fl-dn"); };
const vflash = (el, dir) => { if (!el || !dir) return; el.classList.remove("vf-up", "vf-dn"); void el.offsetWidth; el.classList.add(dir > 0 ? "vf-up" : "vf-dn"); };
async function pulse() {
  if (document.hidden || Date.now() - pulseT < 2500 || !document.querySelector(".hrow")) return; pulseT = Date.now();
  let rows; try { rows = await rest("ely_tokens?select=address,price_hype,mcap_hype,mcap_usd,vol24_hype,buys24,sells24,change24,holders,last_trade_at&order=vol24_hype.desc,address.asc&limit=150"); } catch { return; }
  if (!Array.isArray(rows)) return;
  // the numbers are updated for every coin at once, but the little colour flashes are spread over the next ~3 seconds at random,
  // so the page ticks here and there all the time instead of everything blinking together
  for (const r of rows) {
    const t = byAddr.get((r.address || "").toLowerCase()); if (!t || (t._lt && Date.now() - t._lt < 20000)) continue;
    const m0 = mcUsd(t), v0 = volUsd(t), b0 = t.buys24 || 0, s0 = t.sells24 || 0; Object.assign(t, r);
    const m1 = mcUsd(t), v1 = volUsd(t); const dm = m0 != null && m1 != null && Math.abs(m1 - m0) > 1e-9 ? Math.sign(m1 - m0) : 0, dv = v1 - v0 > 1e-9 ? 1 : 0;
    const db = (t.buys24 || 0) - b0, ds = (t.sells24 || 0) - s0, traded = ((db > 0 || ds > 0) && b0 + s0 > 0);
    const addr = t.address;
    // only the number itself changes colour: market cap follows the price move, volume follows the side of the latest trades
    const side = traded ? (db >= ds ? 1 : -1) : dm;
    setTimeout(() => {
      const row = document.querySelector(`.hrow[data-coin="${addr}"]`); if (!row) return;
      const set = (sel, v) => { const e = row.querySelector(sel); if (e) e.textContent = v; };
      set(".c-mc b", usd(mcUsd(t))); set(".c-mc small", price((t.price_hype || 0) * hypeUsd)); set(".c-v", usd(volUsd(t))); set(".c-h", num(t.holders)); set(".sx", ` ${num(t.holders)} holders`); set(".sv", ` · ${usd(volUsd(t))} vol`);
      const ch = row.querySelector(".c-ch"); if (ch) ch.innerHTML = pct(t.change24);
      if (dm || traded) vflash(row.querySelector(".c-mc b"), dm || side);
      if (dv && side) setTimeout(() => vflash(row.querySelector(".c-v"), side), 200 + Math.random() * 900);
    }, Math.random() * 3200);
  }
  const lv = $("live-t"); if (lv) { lv.textContent = "LIVE"; lv.classList.remove("beat"); void lv.offsetWidth; lv.classList.add("beat"); }
}
setInterval(pulse, 3000);
/* Home: real buys and sells. The coin table only refreshes every few minutes, so we also read the newest trades every 3 seconds and
   tint just the market-cap / volume number of the coin that traded (green = buy, red = sell), each at its own random moment. */
let liveSeen = "";
async function livePoll() {
  if (document.hidden || !document.querySelector(".hrow")) return;
  let r; try { r = await rest("ely_trades?select=token,side,hype,at,price_hype&order=at.desc&limit=40"); } catch { return; }
  if (!Array.isArray(r) || !r.length) return;
  const fresh = liveSeen ? r.filter((x) => x.at > liveSeen).reverse() : [];
  liveSeen = r[0].at;
  const lx = $("lastx"); if (lx) { const x = r[0], t = byAddr.get((x.token || "").toLowerCase()); lx.innerHTML = `Last trade <b class="${x.side === "buy" ? "up" : "dn"}">${x.side === "buy" ? "BUY" : "SELL"} ${usd((x.hype || 0) * hypeUsd)}</b> ${t ? esc(t.symbol) : ""} · ${ago(x.at)} ago`; }
  // each new trade moves that coin's numbers right away: price and market cap follow the trade's price, volume and the
  // buy/sell counters add the trade. Green = up / bought, red = down / sold. (The 3-second table refresh later settles to the database values.)
  for (const x of fresh.slice(-25)) {
    const addr = (x.token || "").toLowerCase(), t = byAddr.get(addr); if (!t) continue;
    const d = x.side === "buy" ? 1 : -1, p0 = t.price_hype, p1 = Number(x.price_hype);
    let pd = 0; if (p0 > 0 && p1 > 0 && p1 !== p0) { const k = p1 / p0; pd = k > 1 ? 1 : -1; if (t.mcap_usd != null) t.mcap_usd *= k; if (t.mcap_hype != null) t.mcap_hype *= k; t.price_hype = p1; if (t.change24 != null && isFinite(k)) t.change24 = (1 + t.change24 / 100) * k * 100 - 100; }
    t.vol24_hype = (t.vol24_hype || 0) + (x.hype || 0); if (d > 0) t.buys24 = (t.buys24 || 0) + 1; else t.sells24 = (t.sells24 || 0) + 1; t.last_trade_at = x.at; t._lt = Date.now();
    setTimeout(() => {
      const row = document.querySelector(`.hrow[data-coin="${t.address}"]`); if (!row) return;
      const set = (sel, v) => { const e = row.querySelector(sel); if (e) e.textContent = v; };
      set(".c-mc b", usd(mcUsd(t))); set(".c-mc small", price((t.price_hype || 0) * hypeUsd)); set(".c-v", usd(volUsd(t))); set(".sv", ` · ${usd(volUsd(t))} vol`);
      const ch = row.querySelector(".c-ch"); if (ch) { ch.innerHTML = pct(t.change24); if (pd) vflash(ch.firstElementChild || ch, pd); }
      vflash(row.querySelector(".c-mc b"), pd || d); setTimeout(() => vflash(row.querySelector(".c-v"), d), 250);
      // the top strip and the "Most traded" box tick too, so the first screen moves
      const kv = $("k-vol"), kt = $("k-tx"); if (kv && kv.dataset.v) { kv.dataset.v = +kv.dataset.v + (x.hype || 0) * hypeUsd; kv.textContent = usd(+kv.dataset.v); vflash(kv, d); } if (kt && kt.dataset.v) { kt.dataset.v = +kt.dataset.v + 1; kt.textContent = num(+kt.dataset.v); vflash(kt, d); }
      const br = document.querySelector(`#boards .bd:first-child .br[data-coin="${t.address}"] em`); if (br) { br.innerHTML = `<small>Vol</small> ${usd(volUsd(t))}`; vflash(br, d); }
      const host = row.querySelector(".c-mc"); if (host) { const c = document.createElement("span"); c.className = "vtip " + (d > 0 ? "up" : "dn"); c.textContent = `${d > 0 ? "BUY" : "SELL"} ${usd((x.hype || 0) * hypeUsd)}`; host.appendChild(c); setTimeout(() => c.remove(), 1700); }
    }, Math.random() * 1500);
  }
}
setInterval(livePoll, 2000); setTimeout(livePoll, 1200);

// coin page: on-chain live trades (the indexer lags ~2 min on busy nights; read the pool's Swap logs directly)
const ownTr = (r, t) => (Array.isArray(r) ? r.filter((x) => !x.token || String(x.token).toLowerCase() === String(t.address).toLowerCase()) : r); /* a coin page only ever shows its own trades */
const SWAP_T = "0xc42079f94a6350d7e6235f29174924f928cc2ac818eb64fed8004e115fbcca67";
const wInt = (d, i) => { const x = BigInt("0x" + d.slice(2 + i * 64, 66 + i * 64)); return x >= 2n ** 255n ? x - 2n ** 256n : x; };
let liveBusy = false, liveFrom = 0n;
async function liveChain() {
  const t = cur; if (liveBusy || !t || t.venue !== "v3" || !t.pool || !(t.launchpad === "ElyScreener" || t.launchpad === "ArkhamPad")) return;
  liveBusy = true;
  try {
    const tip = await pub.getBlockNumber(); const dbMax = trades.reduce((m, x) => Math.max(m, Number(x.block || 0)), 0);
    let from = liveFrom && liveFrom > BigInt(dbMax) ? liveFrom : BigInt(dbMax || Number(tip) - 3000) + 1n; if (tip - from > 5000n) from = tip - 5000n; if (from > tip) return;
    const logs = await pub.request({ method: "eth_getLogs", params: [{ address: t.pool, topics: [SWAP_T], fromBlock: "0x" + from.toString(16), toBlock: "0x" + tip.toString(16) }] });
    if (cur !== t) return; liveFrom = tip + 1n;
    const have = new Set(trades.map((x) => x.tx)); const add = [];
    for (const l of logs) {
      if (have.has(l.transactionHash)) continue;
      const a0 = wInt(l.data, 0), a1 = wInt(l.data, 1), sq = BigInt("0x" + l.data.slice(2 + 128, 66 + 128));
      const tok = t.token_is0 ? a0 : a1, hy = t.token_is0 ? a1 : a0; const dec = t.decimals ?? 18;
      const ab = (x) => Number(x < 0n ? -x : x);
      const hype = ab(hy) / 1e18, amount = ab(tok) / 10 ** dec; if (!(hype > 0 && amount > 0)) continue;
      const s = Number(sq) / 2 ** 96, p = s * s, raw = t.token_is0 ? p : 1 / p;
      add.push({ l, side: tok > 0n ? "sell" : "buy", hype, amount, price_hype: raw * 10 ** (dec - 18), tx: l.transactionHash, block: parseInt(l.blockNumber, 16) });
    }
    if (!add.length) return;
    const blocks = [...new Set(add.map((x) => x.block))]; const ts = {};
    await Promise.all(blocks.slice(-20).map((b) => pub.getBlock({ blockNumber: BigInt(b) }).then((bk) => { ts[b] = Number(bk.timestamp) * 1000; }).catch(() => {})));
    const rows = [];
    for (const x of add) {
      let trader = x.l.topics[2] ? "0x" + x.l.topics[2].slice(26) : "";
      try { const tx = await pub.getTransaction({ hash: x.tx }); trader = tx.from; } catch {}
      rows.push({ at: new Date(ts[x.block] || Date.now()).toISOString(), side: x.side, hype: x.hype, amount: x.amount, price_hype: x.price_hype, trader: trader.toLowerCase(), tx: x.tx, block: x.block });
    }
    rows.sort((a, b) => (a.at < b.at ? 1 : -1));
    for (const x of rows) coinBM.pulse(x.trader, x.side === "buy");
    trades = [...rows, ...trades].slice(0, 400); renderTrades(); drawChart();
  } catch {} finally { liveBusy = false; }
}
setInterval(() => { if (!document.hidden && cur && !$("coin").hidden) liveChain(); }, 3000);
// coin page: live trades every 8s
setInterval(() => { const c0 = cur; if (!document.hidden && c0 && !gtOn(c0) && !$("coin").hidden) rest(`ely_trades?select=token,at,side,hype,amount,price_hype,trader,tx,block&token=eq.${c0.address}&order=at.desc&limit=400`).then((r0) => { if (cur !== c0) return; const r = ownTr(r0, c0); const seen = trades[0]?.at; if (seen && Array.isArray(r)) for (const x of r) { if (x.at <= seen) break; coinBM.pulse((x.trader || "").toLowerCase(), x.side === "buy"); } const mx = r.reduce((m, x) => Math.max(m, Number(x.block || 0)), 0); const keep = trades.filter((x) => Number(x.block || 0) > mx && !r.some((y) => y.tx === x.tx)); trades = [...keep, ...r]; renderTrades(); drawChart(); }).catch(() => {}); }, 5000);


/* ---------- pull to refresh (phones): pull down at the top, the data reloads, nothing else moves ---------- */
(function pullToRefresh() {
  const el = $("ptr"); if (!el || !("ontouchstart" in window)) return;
  let y0 = -1, dy = 0, busy = false;
  const blocked = (t) => t.closest?.(".ai-in,.sh-in,.bmap,canvas,#aib,.tick,input,textarea,.chat-list,#chat-form");
  addEventListener("touchstart", (e) => { if (busy || window.scrollY > 2 || e.touches.length !== 1 || blocked(e.target)) { y0 = -1; return; } y0 = e.touches[0].clientY; dy = 0; }, { passive: true });
  addEventListener("touchmove", (e) => { if (y0 < 0) return; dy = e.touches[0].clientY - y0; if (dy <= 0 || window.scrollY > 2) { el.style.cssText = ""; el.classList.remove("ready"); return; } const d = Math.min(90, dy * 0.5); el.style.transform = `translate(-50%, ${d}px)`; el.style.opacity = String(Math.min(1, d / 50)); el.classList.toggle("ready", d >= 60); }, { passive: true });
  addEventListener("touchend", async () => {
    if (y0 < 0) return; y0 = -1;
    if (!el.classList.contains("ready")) { el.style.cssText = ""; return; }
    busy = true; el.classList.remove("ready"); el.classList.add("spin"); el.style.transform = "translate(-50%, 56px)"; el.style.opacity = "1"; haptic(false);
    try { lastRef = 0; await refresh(); route(); } catch {}
    setTimeout(() => { el.classList.remove("spin"); el.style.cssText = ""; busy = false; }, 350);
  }, { passive: true });
})();

/* coin page (phones): the floating Buy / Sell bar steps aside while the trade panel itself is on screen */
(function cbarAside() { const sw = $("swap"), cb = $("cbar"); if (!sw || !cb || !("IntersectionObserver" in window)) return; new IntersectionObserver((en) => { cb.classList.toggle("hide", en[0].isIntersecting); }, { threshold: 0.35 }).observe(sw); })();

/* ---------- Holders page: movers (15m / 1h / 24h), most holders, bubbles. Every mode is its own hash, so Back works. ---------- */
$("hmode").addEventListener("click", (e) => { const b = e.target.closest("[data-hm]"); if (b) location.hash = `holders=${b.dataset.hm}`; });
$("hwin").addEventListener("click", (e) => { const b = e.target.closest("[data-w]"); if (!b) return; hWin = +b.dataset.w; $("hwin").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); hPrev.clear(); hLoad(true); });
const hPadChips = () => { const ps = pads().filter((p) => p.name !== "Other"); const h = `<button class="chip${hPad ? "" : " on"}" data-hp="">All</button>` + ps.map((p) => `<button class="chip${hPad === p.name ? " on" : ""}" data-hp="${esc(p.name)}"><i style="background:${padInfo(p.name).color}"></i>${esc(p.name)}</button>`).join(""); $("hpf").innerHTML = h; $("hpf2").innerHTML = h; };
for (const id of ["hpf", "hpf2"]) $(id).addEventListener("click", (e) => { const b = e.target.closest("[data-hp]"); if (!b) return; hPad = b.dataset.hp; hPrev.clear(); hPadChips(); if (id === "hpf") hLoad(true); else hMost(); });
const hFlash = (addr, dir) => setTimeout(() => { for (const el of document.querySelectorAll(`#holders .wrow[data-coin="${addr}"]`)) { el.classList.remove("fl-up", "fl-dn"); void el.offsetWidth; el.classList.add(dir > 0 ? "fl-up" : "fl-dn"); } }, 300 + Math.random() * 7000);
const hRow = (t, delta) => `<div class="wrow hm" data-coin="${t.address}">${avatar(t)}<span style="min-width:0"><span class="t">${esc(t.symbol)}<i>${esc(padName(t))}</i></span><span class="s">${usd(mcUsd(t))} MC</span></span><span class="a"><span class="hn">${num(t.holders)}</span> ${delta == null ? "" : `<span class="dl ${delta > 0 ? "u" : delta < 0 ? "d" : "z"}">${delta > 0 ? "+" : ""}${num(delta)}</span>`}</span></div>`;
async function hLoad(force) {
  clearTimeout(hTimer); if ($("holders").hidden || $("hmov").hidden) return;
  hPadChips();
  try {
    const [mv, since] = await Promise.all([rest(`rpc/es_holder_moves?p_minutes=${hWin}`), hSince ? Promise.resolve(hSince) : rest("rpc/es_holder_since").catch(() => null)]);
    if (since) hSince = since; const rows = (Array.isArray(mv) ? mv : []).map((r) => ({ r, t: byAddr.get((r.token || "").toLowerCase()) })).filter((x) => x.t && (!hPad || padName(x.t) === hPad));
    const mk = (list) => list.slice(0, 25).map(({ r, t }) => { t.holders = r.holders_now; const k = t.address, was = hPrev.get(k), dir = was != null && was !== r.delta ? Math.sign(r.delta - was) : 0; if (dir) hFlash(t.address, dir); return hRow(t, r.delta); }).join("");
    const up = rows.filter((x) => x.r.delta > 0).sort((p, q) => q.r.delta - p.r.delta), dn = rows.filter((x) => x.r.delta < 0).sort((p, q) => p.r.delta - q.r.delta);
    $("hup").innerHTML = mk(up) || `<div class="empty">No coin gained holders in this window yet.</div>`; $("hdn").innerHTML = mk(dn) || `<div class="empty">No coin lost holders in this window yet.</div>`;
    rows.forEach(({ r, t }) => hPrev.set(t.address, r.delta));
    const warm = hSince && Date.now() - Date.parse(hSince) < hWin * 60e3;
    $("hmov-sub").textContent = warm ? `Collecting data — history started ${ago(hSince)} ago, so this window is not full yet.` : mv === undefined ? "" : `Change in holder count over the last ${hWin === 1440 ? "24 hours" : hWin === 60 ? "hour" : hWin + " minutes"}. Updates live.`;
    if (!Array.isArray(mv)) $("hmov-sub").textContent = "Holder history is not switched on yet.";
  } catch { $("hup").innerHTML = `<div class="empty">Holder history is not switched on yet. Check back soon.</div>`; $("hdn").innerHTML = ""; }
  hTimer = setTimeout(hLoad, 6000);
}
async function hMost() {
  clearTimeout(hTimer); if ($("holders").hidden || $("hmostv").hidden) return; hPadChips();
  let r, mv; try { [r, mv] = await Promise.all([rest("ely_tokens?select=address,holders&order=holders.desc,address.asc&limit=150"), rest("rpc/es_holder_moves?p_minutes=15").catch(() => null)]); } catch { r = []; }
  const d15 = new Map((Array.isArray(mv) ? mv : []).map((m) => [(m.token || "").toLowerCase(), m.delta]));
  for (const x of r || []) { const t = byAddr.get((x.address || "").toLowerCase()); if (t && x.holders != null) t.holders = x.holders; }
  const list = tokens.filter((t) => t.holders != null && !quiet(t) && (!hPad || padName(t) === hPad)).sort((p, q) => q.holders - p.holders).slice(0, 50);
  $("hmostl").innerHTML = list.map((t) => { const was = hMostPrev.get(t.address), d = was != null && was !== t.holders ? Math.sign(t.holders - was) : 0; if (d) hFlash(t.address, d); return hRow(t, d15.size ? (d15.get(t.address.toLowerCase()) || 0) : null); }).join("") || `<div class="empty">No coins yet.</div>`;
  list.forEach((t) => hMostPrev.set(t.address, t.holders));
  hTimer = setTimeout(hMost, 5000);
}

/* ---------- chat: one public room, 160 chars, messages live 4 hours. The database does all the filtering and limiting (es_020_chat.sql). ---------- */
var chatRows = [], chatLast = 0, chatOn = true, chatT = 0, chatBarI = 0, chatSending = false;
const guestId = (() => { let g = store.get("es_guest", ""); if (!/^guest:[0-9a-f]{16}$/.test(g)) { g = "guest:" + [...crypto.getRandomValues(new Uint8Array(8))].map((x) => x.toString(16).padStart(2, "0")).join(""); store.set("es_guest", g); } return g; })();
const isGuest = (w) => w.startsWith("guest:"), who = (w) => (isGuest(w) ? `guest-${w.slice(6, 10)}` : short(w)), myId = () => (account ? account.toLowerCase() : guestId);
const chatMsg = (m) => `<div class="cm${m.wallet === myId() || (account && m.wallet === account.toLowerCase()) || m.wallet === guestId ? " me" : ""}" data-id="${m.id}"><span class="id" style="background:conic-gradient(from ${hue(m.wallet).length * 37 % 360}deg,${hue(m.wallet)},${hue(m.wallet + "x")},${hue(m.wallet)})"></span><span style="min-width:0"><span class="nm"${isGuest(m.wallet) ? "" : ` data-wallet="${m.wallet}"`}>${who(m.wallet)}<i>${ago(m.created_at)}</i></span><div class="tx">${esc(m.body)}</div></span></div>`;
async function chatPoll() {
  if (document.hidden) return;
  let r; try { r = await rest(`rpc/es_chat_list?p_after=${chatLast}`); } catch { return; }
  if (!r || typeof r !== "object") return; chatOn = r.on !== false; const rows = Array.isArray(r.rows) ? r.rows : [];
  if (!chatOn) { chatRows = []; chatLast = 0; }
  for (const m of rows) { if (m.id > chatLast) { chatRows.push(m); chatLast = m.id; } }
  const cut = Date.now() - 4 * 3600e3; chatRows = chatRows.filter((m) => Date.parse(m.created_at) > cut);
  const list = $("chat-list");
  if (!$("chat").hidden) {
    const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
    if (!chatOn) list.innerHTML = `<div class="empty">Chat is switched off for now.</div>`;
    else if (rows.length || !list.children.length) { list.innerHTML = chatRows.map(chatMsg).join("") || `<div class="empty">No messages yet — say gm.</div>`; if (atEnd || rows.length === chatRows.length) list.scrollTop = list.scrollHeight; }
    $("chat-go").disabled = !chatOn;
  }
  document.body.classList.toggle("has-chat", chatOn && chatRows.length > 0);
  { const seen = +(store.get("es_chat_seen", 0)), last = chatRows.length ? chatRows[chatRows.length - 1].id : 0; if (!$("chat").hidden) store.set("es_chat_seen", last); const n = chatOn && $("chat").hidden ? chatRows.filter((m) => m.id > seen && !(account && m.wallet === account.toLowerCase())).length : 0; }
}
function chatBar() { const t = $("chatbar-t"); if (!t || !chatRows.length) return; const m = chatRows[chatRows.length - 1 - (chatBarI++ % Math.min(3, chatRows.length))]; t.style.opacity = 0; setTimeout(() => { t.innerHTML = `<b>${short(m.wallet)}</b>${esc(m.body)}`; t.style.opacity = 1; }, 250); }
function chatOpen() { clearTimeout(chatT); const loop = async () => { if ($("chat").hidden) return; await chatPoll(); chatT = setTimeout(loop, 4000); }; $("chat-list").innerHTML = ""; chatRows = []; chatLast = 0; loop(); $("chat-msg").textContent = ""; setTimeout(() => $("chat-list").scrollTop = $("chat-list").scrollHeight, 400); }
$("chat-in").addEventListener("input", () => { $("chat-n").textContent = 160 - $("chat-in").value.length; });
$("chat-form").addEventListener("submit", async (e) => {
  e.preventDefault(); if (chatSending) return; const txt = $("chat-in").value.trim(); if (!txt) return;
  chatSending = true; $("chat-go").disabled = true; $("chat-msg").textContent = "";
  try {
    const r = await fetch(`${C.api}/rpc/es_chat_post`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ p_wallet: account || "", p_anon: guestId, p_text: txt }) }); const j = await r.json().catch(() => null);
    if (j && j.ok) { $("chat-in").value = ""; $("chat-n").textContent = 160; await chatPoll(); $("chat-list").scrollTop = $("chat-list").scrollHeight; } else { $("chat-msg").textContent = (j && j.error) || "Could not send. Try again."; if (j && j.need_wallet && !account) { try { await connect(); if (account) $("chat-msg").textContent = "Wallet connected — press Send again."; } catch {} } }
  } catch { $("chat-msg").textContent = "Could not send. Try again."; }
  chatSending = false; $("chat-go").disabled = !chatOn;
});
setTimeout(chatPoll, 3000); setInterval(() => { if (!$("chat") || $("chat").hidden) chatPoll(); }, 15000); 

/* chat on phones: size the message list once (open / keyboard / rotate). Never while the finger is scrolling it. */
(function chatFit() {
  const vv = window.visualViewport, list = $("chat-list"), inp = $("chat-in"); if (!list || !inp) return;
  let lastH = 0;
  const fit = (toEnd) => {
    if ($("chat").hidden || innerWidth > 760) { $("chat").style.removeProperty("--chl"); return; }
    const typing = document.body.classList.contains("typing");
    if (typing) scrollTo(0, 0);
    const h = vv ? vv.height : innerHeight, top = list.getBoundingClientRect().top - (vv ? vv.offsetTop : 0);
    const px = Math.max(110, Math.floor(h - top - 50 - 30 - (typing ? 10 : 66 + 8)));
    if (Math.abs(px - lastH) > 2) { lastH = px; $("chat").style.setProperty("--chl", px + "px"); }
    if (toEnd) list.scrollTop = list.scrollHeight;
  };
  const later = (toEnd) => { requestAnimationFrame(() => fit(toEnd)); setTimeout(() => fit(toEnd), 300); };
  inp.addEventListener("focus", () => { document.body.classList.add("typing"); later(true); });
  inp.addEventListener("blur", () => { document.body.classList.remove("typing"); later(false); });
  if (vv) vv.addEventListener("resize", () => { if (document.body.classList.contains("typing")) fit(true); });
  addEventListener("hashchange", () => later(true)); addEventListener("orientationchange", () => later(false)); later(true);
})();

/* Home: constant "market heat". Even between real trades the table keeps glowing: every fraction of a second one visible cell
   lights up green or red, with the chance of green = that coin's share of buys over the last 24h. No trade is claimed here
   (the BUY / SELL chips above appear only for real trades); this just shows which way each coin is leaning. */
(function ambient() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const SEL = [".c-mc b", ".c-v", ".c-ch .m", ".c-h", ".c-mc b", ".c-v"];
  setInterval(() => {
    const home = $("home") || document.querySelector("main:not([hidden])"); if (document.hidden || !document.querySelector(".hrow") || (home && home.hidden)) return;
    const vh = innerHeight, rows = [...document.querySelectorAll(".hrow")].filter((r) => { const b = r.getBoundingClientRect(); return b.bottom > 80 && b.top < vh - 60 && b.height > 0; });
    if (!rows.length) return;
    const n = Math.random() < 0.55 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const row = rows[Math.floor(Math.random() * rows.length)], t = byAddr.get(row.dataset.coin); if (!t) continue;
      const b = t.buys24 || 0, sl = t.sells24 || 0, p = (b + 1) / (b + sl + 2), dir = Math.random() < p ? 1 : -1;
      const el = row.querySelector(SEL[Math.floor(Math.random() * SEL.length)]); if (el && !/vf-(up|dn)/.test(el.className)) vflash(el, dir);
    }
    // the top strip and the Most traded box glow now and then too
    if (Math.random() < 0.25) { const els = [...document.querySelectorAll("#boards .bd:first-child .br em, .kline b")]; const el = els[Math.floor(Math.random() * els.length)]; if (el) vflash(el, Math.random() < 0.6 ? 1 : -1); }
  }, 330);
})();
document.addEventListener("animationend", (e) => { const c = e.target.classList; if (c && (c.contains("vf-up") || c.contains("vf-dn"))) c.remove("vf-up", "vf-dn"); }, true);
/* ---------- chain picker: same screens on every chain; picking one reloads the page on that chain's data ---------- */
(() => {
  try {
    const bar = document.querySelector(".bar-in"), conn = $("connect"); const ids = Object.keys(CHAINS).sort((a, b) => (b === "solana") - (a === "solana")); if (!bar || !conn || ids.length < 2) return;
    const q = new URLSearchParams(location.search); let saved = false; try { saved = localStorage.getItem("es-chain") === CHAIN_ID; } catch {}
    if (q.has("chain") && saved) { q.delete("chain"); history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash); }
    const wrap = document.createElement("div"); wrap.className = "csel";
    const item = (id) => `<a class="csel-i${id === CHAIN_ID ? " on" : ""}" href="/?chain=${id}" data-chain="${id}"><i style="background:${CHAINS[id].color || "#888"}"></i>${esc(CHAINS[id].name)}</a>`;
    wrap.innerHTML = `<button type="button" class="csel-b" id="chainbtn" aria-haspopup="true" aria-expanded="false"><i style="background:${C.color || "#888"}"></i><span>${esc(C.short || C.name)}</span><svg viewBox="0 0 24 24" width="12" height="12"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div class="csel-m" hidden>${ids.map(item).join("")}<div style="padding:4px 12px 6px;font-size:10px;opacity:.5">v125</div></div>`;
    bar.insertBefore(wrap, conn);
    const btn = wrap.querySelector(".csel-b"), menu = wrap.querySelector(".csel-m");
    const close = () => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); };
    let lastT = 0;
    btn.addEventListener("click", (e) => { e.stopPropagation(); if (!e.isTrusted || e.timeStamp - lastT < 400) return; lastT = e.timeStamp; menu.hidden = !menu.hidden; btn.setAttribute("aria-expanded", String(!menu.hidden)); });
    document.addEventListener("click", (e) => { if (!e.isTrusted || wrap.contains(e.target)) return; close(); });
    menu.addEventListener("click", (e) => { const b = e.target.closest("[data-chain]"); if (!b) return; const id = b.dataset.chain; if (id !== CHAIN_ID) { try { localStorage.setItem("es-chain", id); } catch {} /* the link itself does the switch (works without any script); this only saves the choice */ } else { e.preventDefault(); close(); } });
    // desktop: the chains live in the left column, the launchpads of the open chain unfold right under it
    { const side = $("side"), padside = $("padside"), h4 = padside && padside.previousElementSibling;
      if (side && padside && h4 && h4.tagName === "H4") {
        const box = document.createElement("div"); box.id = "chainside";
        for (const id of ids) {
          const on = id === CHAIN_ID, a = document.createElement("a");
          a.className = "cs" + (on ? " on" : ""); a.href = "/?chain=" + id; a.dataset.chain = id; a.setAttribute("aria-expanded", String(on));
          a.innerHTML = `<i style="background:${CHAINS[id].color || "#888"}"></i><span>${esc(CHAINS[id].name)}</span><svg viewBox="0 0 24 24" width="13" height="13"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
          box.appendChild(a);
          if (on) { const slot = document.createElement("div"); slot.className = "cs-pads"; slot.appendChild(padside); box.appendChild(slot); }
        }
        h4.textContent = "Chains"; side.insertBefore(h4, side.firstChild); side.insertBefore(box, h4.nextSibling);
        box.addEventListener("click", (e) => { const a = e.target.closest("a.cs"); if (!a) return; if (a.dataset.chain === CHAIN_ID) { e.preventDefault(); const sl = box.querySelector(".cs-pads"); if (sl) { sl.hidden = !sl.hidden; a.setAttribute("aria-expanded", String(!sl.hidden)); } } else { try { localStorage.setItem("es-chain", a.dataset.chain); } catch {} } });
        const cur = box.querySelector("a.cs.on"); if (cur) setTimeout(() => cur.scrollIntoView({ block: "nearest" }), 50);
      } }
    // the words that name the chain
    const h = document.querySelector(".htop h1"); if (h && h.firstChild && h.firstChild.nodeType === 3) h.firstChild.textContent = `${C.short || C.name} coins `;
    const hl = $("hype") && $("hype").previousSibling; if (hl && hl.nodeType === 3) hl.textContent = `${SYM} `;
    const fh = document.querySelector(".feed .fh span:last-child"); if (fh) fh.textContent = `${SYM} · wallet`;
  } catch {}
})();

// Visitor funnel: counts only (no wallet, no personal data). One count per browser session per step, read back on /ops.
;(() => {
  try {
    if (navigator.webdriver) return;
    const sent = new Set();
    const F = (step) => {
      try { const k = "esf-" + step; try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, "1"); } catch { if (sent.has(k)) return; sent.add(k); }
        fetch(`${C.api}/rpc/es_err_log`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ p_chain: "f-" + step, p_stage: "quote", p_msg: "funnel", p_wallet: "" }), keepalive: true }).catch(() => {}); } catch {}
    };
    const ua = navigator.userAgent || "";
    const mobile = /iphone|ipad|android/i.test(ua) || (navigator.maxTouchPoints > 1 && innerWidth < 900);
    let ref = ""; try { ref = new URL(document.referrer).hostname.replace(/^www\./, ""); } catch {}
    F("visit"); F(mobile ? "v-mob" : "v-desk");
    if (window.ethereum) F("v-wal");
    F(/(^|\.)(x|twitter)\.com$|^t\.co$/.test(ref) ? "v-x" : /google|bing|duckduckgo|yahoo/.test(ref) ? "v-srch" : ref && ref !== location.hostname ? "v-oth" : "v-dir");
    setTimeout(() => { if (!document.hidden) F("stay30"); }, 30000);
    setTimeout(() => { if (!document.hidden) F("stay120"); }, 120000);
    const onHash = () => { const h = location.hash.slice(1); if (/^coin/.test(h) || /[?&]t=|^0x/i.test(h)) F("coin"); if (/^launch$/.test(h)) F("lopen"); if (/^promote|^promo/.test(h)) F("promo"); };
    addEventListener("hashchange", onHash); onHash();
    document.addEventListener("click", (e) => {
      const t = e.target; if (!t || !t.closest) return;
      if (t.closest("#connect")) F("conclk");
      if (t.closest("#go")) { const g = document.getElementById("go"); F(/connect/i.test(g?.textContent || "") ? "gonowal" : g?.dataset.low === "1" ? "golow" : "go"); }
      const lm = t.closest("#launch button"); if (lm && /launch|create|deploy/i.test(lm.textContent || "") && !/connect/i.test(lm.textContent || "")) F("lclick");
      if (t.closest("#launch button") && /connect/i.test(t.closest("#launch button").textContent || "")) F("lconn");
    }, true);
    document.addEventListener("input", (e) => { if (e.target && e.target.id === "amt") F("amount"); }, true);
    addEventListener("es-account", () => F("walcon"));
    if (location.hash === "#launch") F("lopen");
    try { const st = document.createElement("style"); st.textContent = ':root[data-theme="light"] .nav a.navl.on,:root[data-theme="light"] .nav a.navl:hover{background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent!important}'; document.head.appendChild(st); } catch {}
  } catch {}
})();
