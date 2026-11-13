// ElyScreener data proxy, Robinhood Chain tables (rh_*): the browser talks to elyscreener.com/api/..., this forwards to the data store.
// Read-only: only GET, only the REST and read-only RPC paths. Set DB_URL and DB_KEY in Cloudflare Pages → Settings → Environment variables.
// Big, shared lists are kept at the edge for a short while, so many visitors cost the database one query, not one each.
const TTL = [
  [/^(rh|bnb|base|arb|mon|arc|hyp|sol|eth|pol|op|avax|linea|sonic|bera|uni)_tokens$/, 30],
  [/^rpc\/es_safety$/, 300],
  [/^rpc\/es_pad_totals$/, 120],
  [/^rpc\/es_coin_pnl$/, 60],
  [/^rpc\/es_spark$/, 300],
  [/^rpc\/es_traders$/, 120],
  [/^rpc\/es_wallet_holdings$/, 120],
  [/^(rh|bnb|base|arb|mon|arc|hyp|sol|eth|pol|op|avax|linea|sonic|bera|uni)_meta$/, 60],
  [/^rpc\/es_(smart_buys|smart_wallets|dev_sells)$/, 60],
  [/^rpc\/es_promos$/, 30],
  [/^rpc\/es_pad_(daily|quality)$/, 300],
  // one coin's holders (Holders page, bubble maps): shared by every visitor for a minute
  [/^(rh|bnb|base|arb|mon|arc|hyp|sol|eth|pol|op|avax|linea|sonic|bera|uni)_balances$/, 60],
  [/^rpc\/es_order_status$/, 0],
  [/^rpc\/es_chat_list$/, 3],
];
export async function onRequest({ request, env, params, waitUntil }) {
  const path = (params.path || []).join("/");
  if (request.method !== "GET") return new Response("read-only", { status: 405 });
  if (!/^(rh|bnb|base|arb|mon|arc|hyp|sol|eth|pol|op|avax|linea|sonic|bera|uni)_(tokens|trades|balances|meta)$/.test(path)) return new Response("not found", { status: 404 });
  const url = new URL(request.url);
  // the light 150-coin pulse the home page asks for every 8s: kept at the edge only a few seconds, so every visitor shares one query
  const ttl = /^(rh|bnb|base|arb|mon|arc|hyp|sol|eth|pol|op|avax|linea|sonic|bera|uni)_tokens$/.test(path) && url.searchParams.get("limit") === "150" ? 3 : (TTL.find(([re]) => re.test(path)) || [, 5])[1];
  const cache = caches.default;
  const key = new Request(url.toString(), { method: "GET" });
  const hit = await cache.match(key);
  if (hit && ttl) return hit;
  // if the database is slow or down, serve the last good copy of this exact query (kept up to a day) instead of an error, so the site never looks empty
  const staleKey = new Request(url.toString() + (url.search ? "&" : "?") + "__stale=1", { method: "GET" });
  let r, body;
  try {
    r = await fetch(`${env.DB_URL}/rest/v1/${path}${url.search}`, { headers: { apikey: env.DB_KEY, Authorization: `Bearer ${env.DB_KEY}`, Accept: "application/json" }, signal: AbortSignal.timeout(9000) });
    body = await r.arrayBuffer();
  } catch { r = null; }
  if (!r || !r.ok) {
    const old = await cache.match(staleKey);
    if (old) return new Response(old.body, { status: 200, headers: { "content-type": "application/json", "cache-control": "public, max-age=5", "access-control-allow-origin": "*", "x-es-stale": "1" } });
    return new Response(r ? body : "upstream timeout", { status: r ? r.status : 504, headers: { "content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*" } });
  }
  const res = new Response(body, { status: r.status, headers: { "content-type": "application/json", "cache-control": `public, max-age=${ttl}`, "access-control-allow-origin": "*" } });
  if (ttl) waitUntil(cache.put(key, res.clone()));
  waitUntil(cache.put(staleKey, new Response(body, { status: 200, headers: { "content-type": "application/json", "cache-control": "public, max-age=86400" } })));
  return res;
}
