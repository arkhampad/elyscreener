import { page, esc, short, isAddr, notFound, SITE } from "../_seo.js";
export async function onRequest({ request, env, params }) {
  const a = String(params.address || "").toLowerCase(); if (!isAddr(a)) return notFound(request, env);
  const title = `Wallet ${short(a)} on Elysium — trades, positions, PnL | ElyScreener`;
  const desc = `Every Elysium trade of wallet ${a}: coins bought and sold, open positions, realised and unrealised profit across all launchpads.`;
  const body = `<h1>Wallet ${esc(a)}</h1><p>Elysium trading history for this address: coins, buys, sells and profit, across every launchpad tracked by ElyScreener.</p><ul><li><a href="/coins/">All Elysium coins</a></li><li><a href="/launchpads/">Launchpads</a></li></ul>`;
  return page(env, request, { title, desc, canonical: `/wallet/${a}`, hash: `wallet=${a}`, body, noindex: true, jsonld: { "@context": "https://schema.org", "@type": "WebPage", name: title, url: `${SITE}/wallet/${a}` } });
}
