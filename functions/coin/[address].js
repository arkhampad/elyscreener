import { page, db, hypeUsd, esc, usd, price, num, short, isAddr, TOKEN_COLS, mcUsd, notFound, SITE, quiet } from "../_seo.js";
export async function onRequest({ request, env, params }) {
  const a = String(params.address || "").toLowerCase(); if (!isAddr(a)) return notFound(request, env);
  let t; try { t = (await db(env, `ely_tokens?select=${TOKEN_COLS}&address=ilike.${a}&limit=1`))[0]; } catch {}
  if (!t) return notFound(request, env);
  const h = await hypeUsd(env); const pad = t.launchpad || "Other"; const p = (t.price_hype || 0) * h; const mc = mcUsd(t, h); const vol = (t.vol24_hype || 0) * h;
  let same = []; try { same = await db(env, `ely_tokens?select=address,symbol,name&launchpad=eq.${encodeURIComponent(pad)}&address=neq.${t.address}&order=vol24_hype.desc&limit=12`); } catch {}
  const title = `${t.symbol} (${t.name}) price, chart, holders — ${pad} on Elysium | ElyScreener`;
  const desc = `${t.symbol} on Elysium (${pad}): price ${price(p)}, market cap ${usd(mc)}, ${num(t.holders)} holders, ${usd(vol)} 24h volume. Live chart, bot clusters, creator activity, buy and sell on ElyScreener.`;
  const body = `<h1>${esc(t.symbol)} — ${esc(t.name)} on Elysium</h1>
<p>${esc(t.symbol)} is a coin launched on <a href="/pad/${encodeURIComponent(pad)}">${esc(pad)}</a>, an Elysium launchpad. Contract: <code>${t.address}</code>.</p>
<p>Price ${price(p)} · Market cap ${usd(mc)} · 24h volume ${usd(vol)} · ${num(t.holders)} holders · ${num((t.buys24 || 0) + (t.sells24 || 0))} trades today${t.top10_pct != null ? ` · top 10 wallets hold ${t.top10_pct.toFixed(1)}%` : ""}${t.created_at ? ` · launched ${t.created_at.slice(0, 10)}` : ""}.</p>
<p>ElyScreener shows ${esc(t.symbol)}'s live chart, holder bubble map, same-block bot clusters, creator sells and smart-money buys, and lets you buy or sell it with HYPE in one transaction.</p>
${same.length ? `<p>Other ${esc(pad)} coins:</p><ul>${same.map((s) => `<li><a href="/coin/${s.address}">${esc(s.symbol)}</a></li>`).join("")}</ul>` : ""}
<ul><li><a href="/pad/${encodeURIComponent(pad)}">All ${esc(pad)} coins</a></li><li><a href="/coins/">All Elysium coins</a></li><li><a href="/launchpads/">Elysium launchpads</a></li><li><a href="/learn/how-to-buy-coins-on-elysium/">How to buy on Elysium</a></li></ul>`;
  const jsonld = { "@context": "https://schema.org", "@type": "WebPage", name: title, url: `${SITE}/coin/${t.address}`, description: desc, isPartOf: { "@type": "WebSite", name: "ElyScreener", url: SITE }, about: { "@type": "Thing", name: `${t.symbol} (${t.name})`, identifier: t.address } };
  return page(env, request, { title, desc, canonical: `/coin/${t.address}`, hash: `coin=${t.address}`, body, jsonld, noindex: quiet(t) });
}
