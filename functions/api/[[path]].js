// ElyScreener data proxy: the browser talks to elyscreener.com/api/..., this forwards to the data store.
// Read-only: only GET, only the REST and read-only RPC paths. Set DB_URL and DB_KEY in Cloudflare Pages → Settings → Environment variables.
export async function onRequest({ request, env, params }) {
  if (request.method !== "GET") return new Response("read-only", { status: 405 });
  const path = (params.path || []).join("/");
  if (!/^(ely_tokens|ely_trades|ely_balances|ely_meta|rpc\/(ely_clusters|es_[a-z_]+))$/.test(path)) return new Response("not found", { status: 404 });
  const url = new URL(request.url);
  const target = `${env.DB_URL}/rest/v1/${path}${url.search}`;
  const r = await fetch(target, { headers: { apikey: env.DB_KEY, Authorization: `Bearer ${env.DB_KEY}`, Accept: "application/json" }, cf: { cacheTtl: 5, cacheEverything: true } });
  const h = new Headers({ "content-type": "application/json", "cache-control": "public, max-age=5", "access-control-allow-origin": "*" });
  return new Response(r.body, { status: r.status, headers: h });
}
