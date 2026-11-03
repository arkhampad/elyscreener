import { page, db, hypeUsd, esc, usd, num, SITE } from "../_seo.js";
export async function onRequest({ request, env }) {
  const h = await hypeUsd(env); let rows = [], q7 = [], q30 = [];
  try { [rows, q7, q30] = await Promise.all([db(env, "ely_tokens?select=launchpad,vol24_hype,holders,buys24,sells24,created_at&limit=10000"), db(env, "rpc/es_pad_quality?p_days=7"), db(env, "rpc/es_pad_quality?p_days=30")]); } catch {}
  const m = new Map(); const day = Date.now() - 86400e3;
  for (const t of rows) { const n = t.launchpad || "Other"; const p = m.get(n) || { n, coins: 0, vol: 0, holders: 0, tx: 0, today: 0 }; p.coins++; p.vol += (t.vol24_hype || 0) * h; p.holders += t.holders || 0; p.tx += (t.buys24 || 0) + (t.sells24 || 0); if (t.created_at && Date.parse(t.created_at) > day) p.today++; m.set(n, p); }
  const pads = [...m.values()].filter((p) => p.n !== "Other").sort((a, b) => b.vol - a.vol); const other = m.get("Other");
  const q = (arr, n) => arr.find((x) => x.launchpad === n) || {};
  const pc = (v) => (v == null ? "—" : `${Math.round(v)}%`);
  const total = pads.reduce((s, p) => s + p.vol, 0) + (other?.vol || 0);
  const now = new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC";
  const title = "Elysium launchpads compared — live data, every pad | ElyScreener";
  const desc = `${pads.map((p) => p.n).join(", ")} compared on live on-chain data: 24h volume, coins launched, how many are still trading a day later, how often creators sell, holders. Updated continuously.`;
  const row = (p) => { const a = q(q7, p.n), b = q(q30, p.n); return `<tr><td><a href="/pad/${encodeURIComponent(p.n)}">${esc(p.n)}</a></td><td>${usd(p.vol)}</td><td>${Math.round((p.vol / Math.max(1, total)) * 100)}%</td><td>${p.coins}</td><td>${p.today}</td><td>${a.launched ?? "—"}</td><td>${pc(a.alive_pct)}</td><td>${pc(a.dev_sold_pct)}</td><td>${a.med_holders != null ? Math.round(a.med_holders) : "—"}</td><td>${b.launched ?? "—"}</td><td>${pc(b.alive_pct)}</td><td>${num(p.holders)}</td></tr>`; };
  const body = `<h1>Elysium launchpads compared</h1>
<p>Live comparison of every launchpad on Elysium (the Hyperliquid L2 by Kinetiq), built from on-chain trades and balances, not self-reported numbers. Snapshot ${now}. Total 24h volume across all pads: <b>${usd(total)}</b>.</p>
<div style="overflow-x:auto"><table class="cmp"><thead><tr><th>Launchpad</th><th>Volume 24h</th><th>Share</th><th>Coins</th><th>New today</th><th>Launched 7d</th><th>Alive after 24h (7d)</th><th>Creator sold (7d)</th><th>Median holders (7d)</th><th>Launched 30d</th><th>Alive after 24h (30d)</th><th>Holders total</th></tr></thead><tbody>${pads.map(row).join("")}${other ? row(other).replace(`<a href="/pad/Other">Other</a>`, "Other (no listed pad)") : ""}</tbody></table></div>
<h2>How to read this</h2>
<p><b>Alive after 24h</b> is the share of a pad's coins, launched between one and seven days ago, that still had at least one trade in the last 24 hours. Low numbers mean most coins on that pad are abandoned within a day. <b>Creator sold</b> is the share of coins whose creator wallet sold at least once — a rough measure of how often creators cash out on that pad. <b>Median holders</b> is the typical holder count of a coin launched there this week. Volume share is the pad's slice of all Elysium launchpad volume in the last 24 hours.</p>
<p>These numbers change every few minutes. Every coin behind them has its own page with a live chart, holder bubble map, bot-cluster detection and creator history, and can be bought or sold with HYPE from the same screen.</p>
<ul>${pads.map((p) => `<li><a href="/pad/${encodeURIComponent(p.n)}">${esc(p.n)} coins</a></li>`).join("")}<li><a href="/coins/">All Elysium coins</a></li><li><a href="/learn/elysium-launchpads-compared/">Launchpads compared — the guide</a></li><li><a href="/learn/bot-clusters-explained/">Bot clusters explained</a></li></ul>`;
  const jsonld = { "@context": "https://schema.org", "@type": "Dataset", name: "Elysium launchpads compared (live)", description: desc, url: `${SITE}/compare/`, creator: { "@type": "Organization", name: "ElyScreener", url: SITE }, temporalCoverage: now, isAccessibleForFree: true, license: "https://creativecommons.org/licenses/by/4.0/" };
  return page(env, request, { title, desc, canonical: "/compare/", hash: "launchpads", body, jsonld, keep: true });
}
