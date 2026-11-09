// POST /api/ai-image { name, description, picture } -> the logo as an image (or { dataUrl })
const UP = "https://arkhampad.com/api";
export async function onRequestPost({ request }) {
  let b = {}; try { b = await request.json(); } catch {}
  const body = JSON.stringify({ name: String(b.name || "").slice(0, 40), description: String(b.description || "").slice(0, 200), picture: String(b.picture || "").slice(0, 300) });
  try {
    const r = await fetch(`${UP}/image`, { method: "POST", headers: { "content-type": "application/json" }, body, signal: AbortSignal.timeout(45000) });
    if (!r.ok) return new Response(JSON.stringify({ error: "Couldn't draw a logo right now." }), { status: 503, headers: { "content-type": "application/json" } });
    return new Response(r.body, { status: 200, headers: { "content-type": r.headers.get("content-type") || "image/jpeg", "cache-control": "no-store" } });
  } catch { return new Response(JSON.stringify({ error: "Couldn't draw a logo right now." }), { status: 503, headers: { "content-type": "application/json" } }); }
}
