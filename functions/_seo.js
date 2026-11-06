// Server-rendered pages for search engines and AI crawlers. The app takes over in the browser (hash route set below).
export const SITE = "https://elyscreener.com";
export const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const usd = (n) => (n == null || !isFinite(n) ? "—" : n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}K` : `$${n.toFixed(n >= 1 ? 2 : 4)}`);
export const price = (p) => (!(p > 0) ? "—" : p >= 1 ? `$${p.toFixed(p >= 100 ? 2 : 4)}` : `$${Number(p.toPrecision(4))}`);
export const num = (n) => (n == null ? "—" : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)}K` : Math.round(n).toLocaleString("en-US"));
export const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");
export const isAddr = (a) => /^0x[0-9a-fA-F]{40}$/.test(a || "");

export async function db(env, path) {
  const r = await fetch(`${env.DB_URL}/rest/v1/${path}`, { headers: { apikey: env.DB_KEY, Authorization: `Bearer ${env.DB_KEY}`, Accept: "application/json" }, cf: { cacheTtl: 60, cacheEverything: true } });
  if (!r.ok) throw new Error(`db ${r.status}`); return r.json();
}
export async function hypeUsd(env) { try { const r = await db(env, "ely_meta?select=v&k=eq.hype_usd&limit=1"); const v = r?.[0]?.v; return typeof v === "number" ? v : Number(v?.usd ?? v?.price ?? v) || 0; } catch { return 0; } }
export const TOKEN_COLS = "address,name,symbol,launchpad,venue,creator,created_at,price_hype,mcap_usd,mcap_hype,vol24_hype,buys24,sells24,change24,holders,top10_pct,image";
export const mcUsd = (t, h) => t.mcap_usd ?? (t.mcap_hype != null ? t.mcap_hype * h : null);
/** Same rule as the site's lists (app.js quiet()): older than 2 h, no trades in 24 h, at most 2 holders. */
export const quiet = (t) => !!t.created_at && Date.now() - Date.parse(t.created_at) > 2 * 3600e3 && ((t.buys24 || 0) + (t.sells24 || 0)) === 0 && (t.holders || 0) <= 2;

/** Wrap the app shell: new head tags + a visible SEO block + the hash route the app will open. */
export async function page(env, request, { title, desc, canonical, hash, body, jsonld, noindex, keep }) {
  const shell = await (await env.ASSETS.fetch(new URL("/", request.url))).text();
  let html = shell
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(desc)}">`)
    .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(title)}">`)
    .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(desc)}">`)
    .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${SITE}${canonical}">`)
    .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${SITE}${canonical}">`);
  if (!/rel="canonical"/.test(html)) html = html.replace("</head>", `<link rel="canonical" href="${SITE}${canonical}">\n</head>`);
  const extra = `${noindex ? '<meta name="robots" content="noindex,follow">\n' : ""}${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>\n` : ""}<script>location.hash="${hash}";</script>\n`;
  html = html.replace("</head>", extra + "</head>");
  html = html.replace('<main id="home"', `<section class="wrap seo" id="${keep ? "seo-keep" : "seo"}">${body}</section>\n<main id="home"`);
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=120" } });
}
export const notFound = (request, env) => env.ASSETS.fetch(new URL("/", request.url));
