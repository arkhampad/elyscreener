// The embeddable chart. The "Chart by ElyScreener" bar is part of this page, so a site that embeds it can't remove it.
import { createChart, ColorType } from "/lw.js";
const $ = (id) => document.getElementById(id);
const a = (new URLSearchParams(location.search).get("c") || "").toLowerCase();
const api = (p) => fetch(`/api/${p}`).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
const usd = (n) => (n == null || !isFinite(n) ? "—" : n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}K` : `$${n.toFixed(2)}`);
const fp = (v) => { if (!(v > 0)) return ""; if (v >= 1) return "$" + v.toFixed(4); const z = Math.max(0, Math.floor(-Math.log10(v))); return "$" + v.toFixed(Math.min(12, z + 4)); };
(async () => {
  if (!/^0x[0-9a-f]{40}$/.test(a)) { $("e").textContent = "Add ?c=<coin address> to the chart link."; return; }
  $("by").href = `https://elyscreener.com/#coin=${a}`;
  try {
    const [[t], meta, tr] = await Promise.all([
      api(`ely_tokens?select=symbol,name,image,launchpad,mcap_hype,mcap_usd,change24&address=eq.${a}&limit=1`),
      api("ely_meta?select=v&k=eq.hype_usd&limit=1").catch(() => []),
      api(`ely_trades?select=at,price_hype,hype&token=eq.${a}&order=at.desc&limit=1000`),
    ]);
    const v = meta?.[0]?.v; const hu = typeof v === "number" ? v : Number(v?.usd ?? v?.price ?? v) || 0;
    if (!t) { $("e").textContent = "Coin not found on Elysium."; return; }
    $("sym").textContent = t.symbol; $("pad").textContent = t.launchpad || ""; document.title = `${t.symbol} chart by ElyScreener`;
    $("av").innerHTML = t.image ? `<img src="${t.image}" alt="">` : t.symbol.slice(0, 2);
    $("mc").textContent = usd(t.mcap_usd ?? (t.mcap_hype || 0) * hu);
    const ch = t.change24; $("ch").className = ch >= 0 ? "up" : "dn"; $("ch").textContent = ch == null ? "" : `${ch >= 0 ? "+" : ""}${ch.toFixed(1)}%`;
    const pts = tr.filter((x) => x.price_hype > 0).reverse(); if (!pts.length) { $("e").textContent = "No trades yet."; return; }
    const span = Date.parse(pts[pts.length - 1].at) - Date.parse(pts[0].at); const step = span > 3 * 86400e3 ? 3600 : span > 86400e3 ? 900 : 300;
    const cs = []; for (const x of pts) { const ts = Math.floor(Date.parse(x.at) / 1000 / step) * step, p = x.price_hype * hu; const c = cs[cs.length - 1]; if (c && c.time === ts) { c.high = Math.max(c.high, p); c.low = Math.min(c.low, p); c.close = p; } else cs.push({ time: ts, open: c ? c.close : p, high: p, low: p, close: p }); }
    $("e").remove();
    const chart = createChart($("c"), { autoSize: true, layout: { background: { type: ColorType.Solid, color: "#0B0A14" }, textColor: "#A9A6C9", fontFamily: "JetBrains Mono, monospace", fontSize: 11 }, grid: { vertLines: { color: "rgba(255,255,255,.04)" }, horzLines: { color: "rgba(255,255,255,.05)" } }, rightPriceScale: { borderColor: "rgba(255,255,255,.1)" }, timeScale: { borderColor: "rgba(255,255,255,.1)", timeVisible: true }, localization: { locale: "en-US", priceFormatter: fp } });
    chart.addCandlestickSeries({ upColor: "#3DDC97", downColor: "#FF5C5C", borderVisible: false, wickUpColor: "#3DDC97", wickDownColor: "#FF5C5C", priceFormat: { type: "custom", minMove: 1e-12, formatter: fp } }).setData(cs);
    chart.timeScale().fitContent();
  } catch { $("e").textContent = "Chart unavailable right now."; }
})();
