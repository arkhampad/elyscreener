// ElyScreener market-data doorway: the browser asks elyscreener.com/api/gt/..., this asks GeckoTerminal and keeps the answer at the edge for a short while,
// so every visitor shares one request instead of each using their own allowance (the free limit is a few calls a second, which made charts open late).
// Only GET, only pool lists, one pool's candles and one pool's trades. If GeckoTerminal is busy, the last good copy is served instead of an error.
const OK = /^networks\/[a-z0-9_-]+\/(pools|trending_pools|new_pools|pools\/[A-Za-z0-9]{32,66}\/(ohlcv\/(minute|hour|day)|trades))$/;
const head = { "content-type": "application/json", "access-control-allow-origin": "*" };
export async function onRequest({ request, params }) {
  if (request.method !== "GET") return new Response("read-only", { status: 405 });
  const path = (params.path || []).join("/");
  if (!OK.test(path)) return new Response("not found", { status: 404 });
  const url = new URL(request.url);
  const ttl = /ohlcv/.test(path) ? 40 : /trades/.test(path) ? 12 : 900;
  const cache = caches.default;
  const key = new Request(url.toString(), { method: "GET" });
  const hit = await cache.match(key);
  if (hit) return hit;
  const staleKey = new Request(url.toString() + "&__stale=1", { method: "GET" });
  let r = null, body = null;
  try {
    r = await fetch(`https://api.geckoterminal.com/api/v2/${path}${url.search}`, { headers: { accept: "application/json;version=20230302" }, signal: AbortSignal.timeout(8000) });
    if (r.ok) body = await r.arrayBuffer();
  } catch {}
  if (body) {
    const fresh = new Response(body, { status: 200, headers: { ...head, "cache-control": `public, max-age=${ttl}` } });
    const old = new Response(body, { status: 200, headers: { ...head, "cache-control": "public, max-age=86400", "x-at": String(Date.now()) } });
    try { await Promise.all([cache.put(key, fresh.clone()), cache.put(staleKey, old)]); } catch {}
    return fresh;
  }
  const s = await cache.match(staleKey);
  if (s) { const age = Math.max(0, Math.round((Date.now() - Number(s.headers.get("x-at") || 0)) / 1000)); return new Response(s.body, { status: 200, headers: { ...head, "cache-control": "public, max-age=5", "x-stale": "1", "x-age": String(age), "access-control-expose-headers": "x-stale, x-age" } }); }
  return new Response(JSON.stringify({ error: "market data is busy" }), { status: r ? r.status : 502, headers: { ...head, "cache-control": "no-store" } });
}
