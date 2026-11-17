// /api/ops-data: everything /ops shows, read-only, put together at the edge and kept for 60 seconds.
// Uses the same DB_URL / DB_KEY as the data proxy. Nothing here writes.
export async function onRequestGet({ request, env, waitUntil }) {
  const cache = caches.default;
  const ckey = new Request(new URL(request.url).origin + "/api/ops-data?c=1", { method: "GET" });
  const hit = await cache.match(ckey);
  if (hit) return hit;
  const H = { apikey: env.DB_KEY, Authorization: "Bearer " + env.DB_KEY, Accept: "application/json", "content-type": "application/json" };
  const B = env.DB_URL + "/rest/v1/";
  const get = async (p) => {
    try { const r = await fetch(B + p, { headers: H, signal: AbortSignal.timeout(9000) }); return r.ok ? await r.json() : null; } catch (e) { return null; }
  };
  const rpc = async (n) => {
    try { const r = await fetch(B + "rpc/" + n, { method: "POST", headers: H, body: "{}", signal: AbortSignal.timeout(9000) }); return r.ok ? await r.json() : null; } catch (e) { return null; }
  };
  const [rev, xs, errs] = await Promise.all([rpc("ap_es_revenue"), rpc("es_xswaps_summary"), rpc("es_err_summary")]);

  // every swap the site reported on Elysium: the hash is looked up in the trade table (wallet, coin, side, size, time)
  const hashes = (rev && Array.isArray(rev.swaps) ? rev.swaps : []).filter((h) => /^0x[0-9a-fA-F]{64}$/.test(String(h))).slice(0, 400);
  let trades = [];
  for (let i = 0; i < hashes.length; i += 40) {
    const part = await get("ely_trades?select=tx,token,trader,side,hype,amount,at,block&tx=in.(" + hashes.slice(i, i + 40).join(",") + ")");
    if (part) trades = trades.concat(part);
  }
  const toks = [...new Set(trades.map((t) => t.token))];
  const names = {};
  for (let i = 0; i < toks.length; i += 40) {
    const part = await get("ely_tokens?select=address,symbol,name&address=in.(" + toks.slice(i, i + 40).join(",") + ")");
    if (part) for (const t of part) names[t.address] = t.symbol;
  }
  const swaps = trades.map((t) => ({ tx: t.tx, who: t.trader, coin: names[t.token] || "", token: t.token, side: t.side, hype: t.hype, at: t.at }));
  swaps.sort((a, b) => (a.at < b.at ? 1 : -1));

  // coins made on elyscreener.com (every chain that has a launcher)
  const launches = [];
  for (const [chain, pfx] of [["ely", "ely_"], ["bnb", "bnb_"], ["base", "base_"], ["rh", "rh_"]]) {
    const rows = await get(pfx + "tokens?select=address,name,symbol,creator,created_at,mcap_usd,holders,buys24,sells24,launchpad&launchpad=eq.ElyScreener&order=created_at.desc&limit=300");
    if (rows) for (const r of rows) launches.push({ chain, address: r.address, name: r.name, symbol: r.symbol, creator: r.creator, at: r.created_at, mc: r.mcap_usd, holders: r.holders, buys: r.buys24, sells: r.sells24 });
  }

  // all Elysium trades in the last 24 hours (bots and people), to put the site's share in proportion
  let ely24 = null;
  try {
    const since = new Date(Date.now() - 86400000).toISOString();
    const r = await fetch(B + "ely_trades?select=id&at=gte." + since, { headers: { ...H, Prefer: "count=exact", Range: "0-0" }, signal: AbortSignal.timeout(9000) });
    const n = Number((r.headers.get("content-range") || "").split("/")[1]);
    if (Number.isFinite(n)) ely24 = n;
  } catch (e) { /* shown as unknown */ }

  const body = JSON.stringify({ t: Date.now(), rev: rev || null, xs: xs || null, errs: errs || null, swaps, launches, ely24 });
  const res = new Response(body, { status: 200, headers: { "content-type": "application/json", "cache-control": "public, max-age=60" } });
  waitUntil(cache.put(ckey, res.clone()));
  return res;
}
