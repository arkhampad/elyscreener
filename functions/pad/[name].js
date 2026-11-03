import { page, db, hypeUsd, esc, usd, num, TOKEN_COLS, mcUsd, notFound, SITE } from "../_seo.js";
export async function onRequest({ request, env, params }) {
  const name = decodeURIComponent(String(params.name || "")); if (!/^[\w .-]{1,40}$/.test(name)) return notFound(request, env);
  let rows = []; try { rows = await db(env, `ely_tokens?select=${TOKEN_COLS}&launchpad=eq.${encodeURIComponent(name)}&order=vol24_hype.desc&limit=200`); } catch {}
  if (!rows.length) return notFound(request, env);
  const h = await hypeUsd(env); const vol = rows.reduce((s, t) => s + (t.vol24_hype || 0) * h, 0); const holders = rows.reduce((s, t) => s + (t.holders || 0), 0);
  const title = `${name} launchpad on Elysium — coins, volume, holders | ElyScreener`;
  const desc = `${name} is a launchpad on Elysium. ${rows.length}+ coins, ${usd(vol)} traded in 24h, ${num(holders)} holders. Live prices, charts, bot clusters and in-page swaps for every ${name} coin on ElyScreener.`;
  const body = `<h1>${esc(name)} — launchpad on Elysium</h1>
<p>${esc(name)} launches coins on Elysium, the Hyperliquid L2 by Kinetiq. ElyScreener tracks every ${esc(name)} coin live: price, market cap, holders, bot clusters, creator sells and smart-money buys.</p>
<p>Top ${esc(name)} coins by 24h volume:</p>
<ul>${rows.slice(0, 60).map((t) => `<li><a href="/coin/${t.address}">${esc(t.symbol)}</a> ${usd(mcUsd(t, h))}</li>`).join("")}</ul>
<ul><li><a href="/launchpads/">All Elysium launchpads</a></li><li><a href="/coins/">All Elysium coins</a></li><li><a href="/learn/elysium-launchpads-compared/">Elysium launchpads compared</a></li></ul>`;
  const jsonld = { "@context": "https://schema.org", "@type": "CollectionPage", name: title, url: `${SITE}/pad/${encodeURIComponent(name)}`, description: desc, isPartOf: { "@type": "WebSite", name: "ElyScreener", url: SITE } };
  return page(env, request, { title, desc, canonical: `/pad/${encodeURIComponent(name)}`, hash: `pad=${encodeURIComponent(name)}`, body, jsonld });
}
