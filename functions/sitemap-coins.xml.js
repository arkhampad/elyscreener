import { db, quiet } from "./_seo.js";
export async function onRequest({ request, env }) {
  const o = new URL(request.url).origin; let rows = [], off = 0;
  try { for (let i = 0; i < 40; i++) { const p = await db(env, `ely_tokens?select=address,launchpad,created_at,last_trade_at,buys24,sells24,holders&order=created_at.desc.nullslast,address.asc&limit=1000&offset=${off}`); rows = rows.concat(p); if (p.length < 1000) break; off += 1000; } } catch {}
  // only coins people actually trade: never-traded spam coins would make Google think less of the whole site
  rows = rows.filter((r) => !quiet(r));
  const pads = [...new Set(rows.map((r) => r.launchpad || "Other"))];
  const u = (loc, mod, pr) => `<url><loc>${loc}</loc>${mod ? `<lastmod>${mod.slice(0, 10)}</lastmod>` : ""}<priority>${pr}</priority></url>`;
  const x = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${u(o + "/coins/", null, "0.9")}\n${u(o + "/launchpads/", null, "0.9")}\n${u(o + "/compare/", null, "0.9")}\n${pads.map((p) => u(`${o}/pad/${encodeURIComponent(p)}`, null, "0.8")).join("\n")}\n${rows.map((r) => u(`${o}/coin/${r.address}`, r.last_trade_at || r.created_at, "0.6")).join("\n")}\n</urlset>`;
  return new Response(x, { headers: { "content-type": "application/xml", "cache-control": "public, max-age=1800" } });
}
