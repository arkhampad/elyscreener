// GET /api/banner-file?h=<sha256>: an uploaded banner picture, cached at the edge for a year (the address is the picture's own hash).
export async function onRequestGet({ request, env, waitUntil }) {
  const u = new URL(request.url); const h = (u.searchParams.get("h") || "").toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(h)) return new Response("bad", { status: 400 });
  const cache = caches.default; const key = new Request(`${u.origin}/api/banner-file?h=${h}`);
  const hit = await cache.match(key); if (hit) return hit;
  let row = null;
  try {
    const r = await fetch(`${env.DB_URL}/rest/v1/ely_images?select=mime,data&hash=eq.${h}&limit=1`, { headers: { apikey: env.DB_KEY, authorization: `Bearer ${env.DB_KEY}` } });
    row = (await r.json())?.[0] ?? null;
  } catch {}
  if (!row || !/^image\/(png|webp|jpeg)$/.test(row.mime)) return new Response("not found", { status: 404, headers: { "cache-control": "public, max-age=30" } });
  const bin = Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0));
  const res = new Response(bin, { headers: { "content-type": row.mime, "cache-control": "public, max-age=31536000, immutable", "access-control-allow-origin": "*", "x-content-type-options": "nosniff" } });
  waitUntil(cache.put(key, res.clone())); return res;
}
