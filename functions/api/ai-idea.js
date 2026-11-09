// POST /api/ai-idea { address?, avoid? } -> { name, ticker, description, picture }
// The coin idea comes from our AI service. The browser only ever talks to this site.
const UP = "https://arkhampad.com/api";
export async function onRequestPost({ request }) {
  let b = {}; try { b = await request.json(); } catch {}
  const body = JSON.stringify({ address: String(b.address || "").slice(0, 42), avoid: Array.isArray(b.avoid) ? b.avoid.slice(0, 30).map((x) => String(x).slice(0, 40)) : [] });
  try {
    const r = await fetch(`${UP}/ely-idea`, { method: "POST", headers: { "content-type": "application/json" }, body, signal: AbortSignal.timeout(20000) });
    const t = await r.text();
    return new Response(t, { status: r.ok ? 200 : 503, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  } catch { return new Response(JSON.stringify({ error: "AI is busy. Try again in a few seconds." }), { status: 503, headers: { "content-type": "application/json" } }); }
}
