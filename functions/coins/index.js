import { page, db, hypeUsd, esc, usd, num, mcUsd, SITE } from "../_seo.js";
const PER = 200;
export async function onRequest({ request, env }) {
  const url = new URL(request.url); const pg = Math.max(1, Math.min(500, parseInt(url.searchParams.get("page") || "1", 10) || 1));
  let rows = []; try { rows = await db(env, `ely_tokens?select=address,symbol,name,launchpad,mcap_usd,mcap_hype,holders&order=vol24_hype.desc,address.asc&limit=${PER}&offset=${(pg - 1) * PER}`); } catch {}
  const h = await hypeUsd(env);
  const title = pg === 1 ? "All coins on Elysium — every launchpad, live | ElyScreener" : `All coins on Elysium — page ${pg} | ElyScreener`;
  const desc = "Every coin launched on Elysium across Boxa, ElysPump, Kleos, Ascend, ArkhamPad and more — price, market cap, holders, bot clusters and in-page swaps.";
  const body = `<h1>All coins on Elysium${pg > 1 ? ` — page ${pg}` : ""}</h1><p>Every coin ElyScreener tracks on Elysium, ordered by 24h volume. Each page shows live price, chart, holders, bot clusters and creator activity.</p>
<ul>${rows.map((t) => `<li><a href="/coin/${t.address}">${esc(t.symbol)}</a> <small>${esc(t.launchpad || "Other")} · ${usd(mcUsd(t, h))} · ${num(t.holders)} holders</small></li>`).join("")}</ul>
<p>${pg > 1 ? `<a href="/coins/?page=${pg - 1}">← Previous</a> · ` : ""}${rows.length === PER ? `<a href="/coins/?page=${pg + 1}">Next page →</a>` : ""} · <a href="/launchpads/">Launchpads</a></p>`;
  const canonical = pg === 1 ? "/coins/" : `/coins/?page=${pg}`;
  return page(env, request, { title, desc, canonical, hash: "coins", body, jsonld: { "@context": "https://schema.org", "@type": "CollectionPage", name: title, url: SITE + canonical } });
}
