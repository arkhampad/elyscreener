import { page, db, hypeUsd, esc, usd, num, SITE } from "../_seo.js";
export async function onRequest({ request, env }) {
  let rows = []; try { rows = await db(env, "ely_tokens?select=launchpad,vol24_hype,holders&limit=10000"); } catch {}
  const h = await hypeUsd(env); const m = new Map();
  for (const t of rows) { const n = t.launchpad || "Other"; const p = m.get(n) || { n, coins: 0, vol: 0, holders: 0 }; p.coins++; p.vol += (t.vol24_hype || 0) * h; p.holders += t.holders || 0; m.set(n, p); }
  const pads = [...m.values()].sort((a, b) => (a.n === "Other") - (b.n === "Other") || b.vol - a.vol);
  const title = "Elysium launchpads — every pad, ranked by live volume | ElyScreener";
  const desc = `All ${pads.filter((p) => p.n !== "Other").length} launchpads on Elysium ranked by 24h volume, coins and holders: ${pads.filter((p) => p.n !== "Other").slice(0, 6).map((p) => p.n).join(", ")}. Updated live.`;
  const body = `<h1>Launchpads on Elysium</h1><p>Every launchpad on Elysium (the Hyperliquid L2 by Kinetiq), ranked by what traded in the last 24 hours. Tap a pad for its coins.</p>
<ul>${pads.map((p) => `<li><a href="/pad/${encodeURIComponent(p.n)}">${esc(p.n)}</a> <small>${p.coins} coins · ${usd(p.vol)} 24h · ${num(p.holders)} holders</small></li>`).join("")}</ul>
<ul><li><a href="/coins/">All Elysium coins</a></li><li><a href="/learn/elysium-launchpads-compared/">Launchpads compared</a></li><li><a href="/learn/what-is-elysium/">What is Elysium?</a></li></ul>`;
  return page(env, request, { title, desc, canonical: "/launchpads/", hash: "launchpads", body, jsonld: { "@context": "https://schema.org", "@type": "CollectionPage", name: title, url: SITE + "/launchpads/" } });
}
