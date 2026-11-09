// POST /api/banner-upload (body: the picture's bytes: png, webp or jpeg, up to 1.5 MB) -> { url }
// Banner pictures for promotions. Stored in our database and served, cached, by /api/banner-file.
const MAX = 1_500_000;
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store" } });
function kind(b) {
  if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) return "image/webp";
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  return null;
}
export async function onRequestPost({ request, env }) {
  if (!env.DB_URL || !env.DB_KEY) return json({ error: "Uploads are not set up yet." }, 503);
  const len = Number(request.headers.get("content-length") || 0);
  if (len > MAX) return json({ error: "That picture is over 1.5 MB." }, 413);
  const buf = new Uint8Array(await request.arrayBuffer());
  if (!buf.length || buf.length > MAX) return json({ error: "That picture is over 1.5 MB." }, 413);
  const mime = kind(buf); if (!mime) return json({ error: "Use a PNG, JPG or WebP picture." }, 400);
  const h = { apikey: env.DB_KEY, authorization: `Bearer ${env.DB_KEY}`, "content-type": "application/json" };
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  try {
    const r = await fetch(`${env.DB_URL}/rest/v1/rpc/ely_ai_take`, { method: "POST", headers: h, body: JSON.stringify({ p_key: `bu:${ip}` }) });
    if (r.ok && Number(await r.json()) > 20) return json({ error: "Too many uploads today. Try again tomorrow." }, 429);
  } catch {}
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map((x) => x.toString(16).padStart(2, "0")).join("");
  let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  const r = await fetch(`${env.DB_URL}/rest/v1/rpc/ely_img_put`, { method: "POST", headers: h, body: JSON.stringify({ p_hash: hash, p_mime: mime, p_data: btoa(bin) }) });
  if (!r.ok || (await r.json()) !== true) return json({ error: "Couldn't save the picture. Try again." }, 502);
  return json({ url: `https://elyscreener.com/api/banner-file?h=${hash}` });
}
