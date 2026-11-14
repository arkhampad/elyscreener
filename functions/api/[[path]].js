// ElyScreener data proxy: the browser talks to elyscreener.com/api/..., this forwards to the data store.
// Read-only: only GET, only the REST and read-only RPC paths. Set DB_URL and DB_KEY in Cloudflare Pages → Settings → Environment variables.
// Big, shared lists are kept at the edge for a short while, so many visitors cost the database one query, not one each.
const TTL = [
  [/^ely_tokens$/, 30],
  [/^rpc\/es_safety$/, 300],
  [/^rpc\/es_pad_totals$/, 120],
  [/^rpc\/es_coin_pnl$/, 60],
  [/^rpc\/es_spark$/, 300],
  [/^rpc\/es_traders$/, 120],
  [/^rpc\/es_wallet_holdings$/, 120],
  [/^ely_meta$/, 60],
  [/^rpc\/es_(smart_buys|smart_wallets|dev_sells)$/, 60],
  [/^rpc\/es_promos$/, 30],
  [/^rpc\/es_pad_(daily|quality)$/, 300],
  // one coin's holders (Holders page, bubble maps): shared by every visitor for a minute
  [/^ely_balances$/, 60],
  [/^rpc\/es_order_status$/, 0],
  [/^rpc\/es_chat_list$/, 3],
];
export async function onRequest({ request, env, params, waitUntil }) {
  const path = (params.path || []).join("/");
  // the only write: a promotion order (it stays "pending" until the payment is checked on-chain)
  if (request.method === "POST" && path === "rpc/es_order_submit") {
    const body = await request.text(); if (body.length > 4000) return new Response("too big", { status: 413 });
    const r = await fetch(`${env.DB_URL}/rest/v1/rpc/es_order_submit`, { method: "POST", headers: { apikey: env.DB_KEY, Authorization: `Bearer ${env.DB_KEY}`, "content-type": "application/json", Accept: "application/json" }, body });
    return new Response(r.body, { status: r.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  }
  // swaps made on this site: only a transaction hash (and wallet) is stored, so /ops can tell which router fees came from here
  if (request.method === "POST" && path === "rpc/es_swap_log") {
    const raw = await request.text(); if (raw.length > 400) return new Response("too big", { status: 413 });
    let j; try { j = JSON.parse(raw); } catch { return new Response("bad", { status: 400 }); }
    if (!/^0x[0-9a-fA-F]{64}$/.test(String(j.p_tx || ""))) return new Response("bad", { status: 400 });
    const body = JSON.stringify({ p_tx: j.p_tx, p_wallet: String(j.p_wallet || "").slice(0, 42) });
    const r = await fetch(`${env.DB_URL}/rest/v1/rpc/es_swap_log`, { method: "POST", headers: { apikey: env.DB_KEY, Authorization: `Bearer ${env.DB_KEY}`, "content-type": "application/json", Accept: "application/json" }, body });
    return new Response(r.body, { status: r.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  }
  // swaps made through the best-price route on other chains: chain, hash, wallet, dollar size (the fee is 0.5% of it)
  if (request.method === "POST" && path === "rpc/es_xswap_log") {
    const raw = await request.text(); if (raw.length > 600) return new Response("too big", { status: 413 });
    let j; try { j = JSON.parse(raw); } catch { return new Response("bad", { status: 400 }); }
    const tx = String(j.p_tx || ""); if (!/^(0x[0-9a-fA-F]{64}|[1-9A-HJ-NP-Za-km-z]{60,100})$/.test(tx) || !/^[a-z0-9]{2,8}$/.test(String(j.p_chain || ""))) return new Response("bad", { status: 400 });
    const body = JSON.stringify({ p_chain: j.p_chain, p_tx: tx, p_wallet: String(j.p_wallet || "").slice(0, 64), p_usd: Math.min(Number(j.p_usd) || 0, 1e7), p_side: j.p_side === "sell" ? "sell" : "buy" });
    const r = await fetch(`${env.DB_URL}/rest/v1/rpc/es_xswap_log`, { method: "POST", headers: { apikey: env.DB_KEY, Authorization: `Bearer ${env.DB_KEY}`, "content-type": "application/json", Accept: "application/json" }, body });
    return new Response(r.body, { status: r.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  }
  // trade attempts and errors seen in the browser (chain, stage, short message): so /ops can show why a swap did not go through
  if (request.method === "POST" && path === "rpc/es_err_log") {
    const raw = await request.text(); if (raw.length > 700) return new Response("too big", { status: 413 });
    let j; try { j = JSON.parse(raw); } catch { return new Response("bad", { status: 400 }); }
    if (!/^(try|err|cancel|quote)$/.test(String(j.p_stage || ""))) return new Response("bad", { status: 400 });
    const body = JSON.stringify({ p_chain: String(j.p_chain || "").slice(0, 10), p_stage: j.p_stage, p_msg: String(j.p_msg || "").slice(0, 200), p_wallet: String(j.p_wallet || "").slice(0, 64) });
    const r = await fetch(`${env.DB_URL}/rest/v1/rpc/es_err_log`, { method: "POST", headers: { apikey: env.DB_KEY, Authorization: `Bearer ${env.DB_KEY}`, "content-type": "application/json", Accept: "application/json" }, body });
    return new Response(r.body, { status: r.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  }
  // chat: the browser sends wallet + text; the server adds the visitor's IP (never trusted from the browser) so the database can rate-limit per person
  if (request.method === "POST" && path === "rpc/es_chat_post") {
    const raw = await request.text(); if (raw.length > 1200) return new Response("too big", { status: 413 });
    let j; try { j = JSON.parse(raw); } catch { return new Response("bad", { status: 400 }); }
    const body = JSON.stringify({ p_wallet: String(j.p_wallet || "").slice(0, 60), p_text: String(j.p_text || "").slice(0, 400), p_anon: String(j.p_anon || "").slice(0, 40), p_ip: request.headers.get("cf-connecting-ip") || "" });
    const r = await fetch(`${env.DB_URL}/rest/v1/rpc/es_chat_post`, { method: "POST", headers: { apikey: env.DB_KEY, Authorization: `Bearer ${env.DB_KEY}`, "content-type": "application/json", Accept: "application/json" }, body });
    return new Response(r.body, { status: r.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  }
  if (request.method !== "GET") return new Response("read-only", { status: 405 });
  if (!/^(ely_tokens|ely_trades|ely_balances|ely_meta|rpc\/(ely_clusters|es_[a-z_]+))$/.test(path)) return new Response("not found", { status: 404 });
  const url = new URL(request.url);
  // the light 150-coin pulse the home page asks for every 8s: kept at the edge only a few seconds, so every visitor shares one query
  const ttl = path === "ely_tokens" && url.searchParams.get("limit") === "150" ? 3 : (TTL.find(([re]) => re.test(path)) || [, 5])[1];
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
