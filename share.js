// "Share · #N Trending" on a coin page: draws a 1600×900 card in the browser and hands it to the
// phone's share sheet (X app, Telegram…) with a ready post tagging @elyscreener. On a computer it
// saves the card and opens the X composer with the text, so the coin's team only has to attach it.

const W = 1600, H = 900;
const INK = "#F4F2FF", MUT = "#A9A6C9", DIM = "#6E6A90", UP = "#2BD9A0", DOWN = "#FF5C7A";
const SAFE_C = { Safe: UP, Caution: "#FFC24B", Risky: DOWN };

function grad(ctx, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, "#FF4FA3"); g.addColorStop(0.55, "#9B5CFF"); g.addColorStop(1, "#4CC9FF");
  return g;
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function loadImg(src) {
  return new Promise((res) => {
    if (!src) return res(null);
    const i = new Image(); i.crossOrigin = "anonymous"; i.referrerPolicy = "no-referrer";
    const t = setTimeout(() => res(null), 4000);
    i.onload = () => { clearTimeout(t); res(i); }; i.onerror = () => { clearTimeout(t); res(null); };
    i.src = src;
  });
}

/** d: { symbol, name, pad, rank, mc, change, holders, vol, safety, image } → PNG Blob */
export async function trendingCard(d) {
  try { await document.fonts.ready; } catch {}
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");
  // ground
  const bg = ctx.createRadialGradient(W * 0.18, 0, 0, W * 0.18, 0, W * 1.1);
  bg.addColorStop(0, "#2a1650"); bg.addColorStop(0.55, "#140f2a"); bg.addColorStop(1, "#0B0A14");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = grad(ctx, 0, 0, W, 0); ctx.globalAlpha = 0.35; ctx.lineWidth = 3; ctx.strokeRect(1.5, 1.5, W - 3, H - 3); ctx.globalAlpha = 1;
  // brand
  const s = 54, g = s * 0.09, h = (s - 2 * g) / 3, ws = [1, 0.72, 0.88];
  ctx.fillStyle = grad(ctx, 80, 70, 134, 124);
  ws.forEach((w, i) => { rr(ctx, 80, 70 + i * (h + g), s * w, h, s * 0.11); ctx.fill(); });
  ctx.fillStyle = "#0B0A14"; ctx.beginPath(); ctx.arc(80 + s * 0.87, 70 + h / 2, h * 0.22, 0, Math.PI * 2); ctx.fill();
  ctx.font = "800 40px Inter, system-ui, sans-serif"; ctx.textBaseline = "alphabetic";
  ctx.fillStyle = INK; ctx.fillText("Ely", 150, 112);
  const ew = ctx.measureText("Ely").width; ctx.fillStyle = grad(ctx, 150 + ew, 0, 150 + ew + 170, 0); ctx.fillText("Screener", 150 + ew, 112);
  // rank badge, top right
  const tag = `#${d.rank} TRENDING ON ELYSIUM`;
  ctx.font = "800 22px Inter, system-ui, sans-serif";
  const tw = ctx.measureText(tag).width + 76;
  ctx.fillStyle = grad(ctx, W - 80 - tw, 0, W - 80, 0); rr(ctx, W - 80 - tw, 64, tw, 56, 28); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.textAlign = "right"; ctx.fillText(tag, W - 118, 100); ctx.textAlign = "left";
  // coin
  const img = await loadImg(d.image);
  ctx.save(); ctx.beginPath(); ctx.arc(150, 260, 70, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
  ctx.fillStyle = grad(ctx, 80, 190, 220, 330); ctx.fillRect(80, 190, 140, 140);
  if (img) { try { ctx.drawImage(img, 80, 190, 140, 140); } catch {} }
  else { ctx.fillStyle = "#fff"; ctx.font = "800 64px Inter, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText(String(d.symbol || "?").slice(0, 1).toUpperCase(), 150, 283); ctx.textAlign = "left"; }
  ctx.restore();
  ctx.fillStyle = INK; ctx.font = "800 66px Inter, system-ui, sans-serif"; ctx.fillText(`$${String(d.symbol).slice(0, 12)}`, 250, 262);
  ctx.fillStyle = MUT; ctx.font = "500 28px Inter, system-ui, sans-serif"; ctx.fillText(`${String(d.name || "").slice(0, 26)} · ${d.pad}`, 252, 306);
  // the big number: the rank
  ctx.font = "900 250px Inter, system-ui, sans-serif"; ctx.fillStyle = grad(ctx, 80, 380, 600, 640);
  ctx.fillText(`#${d.rank}`, 70, 600);
  ctx.fillStyle = MUT; ctx.font = "600 30px Inter, system-ui, sans-serif"; ctx.fillText("trending on Elysium right now", 84, 652);
  // stats, right side
  const stats = [["MARKET CAP", d.mc, INK], ["24H CHANGE", d.change == null ? "—" : `${d.change >= 0 ? "+" : "−"}${Math.abs(d.change).toFixed(1)}%`, d.change == null ? INK : d.change >= 0 ? UP : DOWN], ["HOLDERS", d.holders, INK], ["24H VOLUME", d.vol, INK]];
  if (d.safety) stats.push(["SAFETY", d.safety, SAFE_C[d.safety] || INK]);
  stats.forEach(([k, v, c], i) => {
    const x = 900 + (i % 2) * 340, y = 240 + Math.floor(i / 2) * 150;
    ctx.fillStyle = DIM; ctx.font = "700 22px Inter, system-ui, sans-serif"; ctx.fillText(k, x, y);
    ctx.fillStyle = c; ctx.font = "800 54px Inter, system-ui, sans-serif"; ctx.fillText(v, x, y + 62);
  });
  // footer
  ctx.fillStyle = "#FF4FA3"; ctx.font = "600 28px Inter, system-ui, sans-serif"; ctx.fillText("elyscreener.com", 80, H - 58);
  ctx.fillStyle = DIM; ctx.font = "500 24px Inter, system-ui, sans-serif"; ctx.textAlign = "right"; ctx.fillText("Elysium’s live screener", W - 80, H - 58); ctx.textAlign = "left";
  return new Promise((res) => cv.toBlob((b) => res(b), "image/png"));
}

export function shareText(d, url) {
  const lines = d.rank <= 10
    ? [`$${d.symbol} is #${d.rank} trending on Elysium right now 📈`, "", `${d.holders} holders, ${d.mc} mc. tracked live on @elyscreener`]
    : [`$${d.symbol} is trending on Elysium 📈 #${d.rank} on @elyscreener`, "", `${d.holders} holders, ${d.mc} mc`];
  return { text: lines.join("\n"), url };
}

/** Phone: share sheet with the image. Computer: save the image + open the X composer. */
export async function shareTrending(d, url, toast = () => {}) {
  const { text } = shareText(d, url);
  let blob = null;
  try { blob = await trendingCard(d); } catch {}
  const file = blob ? new File([blob], `${d.symbol}-trending-elyscreener.png`, { type: "image/png" }) : null;
  try {
    if (file && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: `${text}\n\n${url}` }); return; }
  } catch (e) { if (e?.name === "AbortError") return; }
  if (blob) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    toast("Card saved. Attach it to your post on X.");
  }
  window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, "_blank", "noopener");
}


/* ---------- launchpad race card: "#N launchpad on Elysium" ---------- */
/** d: { name, rank, of, vol, coins, today, tx, color } → PNG Blob */
export async function padCard(d) {
  try { await document.fonts.ready; } catch {}
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");
  const bg = ctx.createRadialGradient(W * 0.18, 0, 0, W * 0.18, 0, W * 1.1);
  bg.addColorStop(0, "#2a1650"); bg.addColorStop(0.55, "#140f2a"); bg.addColorStop(1, "#0B0A14");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = grad(ctx, 0, 0, W, 0); ctx.globalAlpha = 0.35; ctx.lineWidth = 3; ctx.strokeRect(1.5, 1.5, W - 3, H - 3); ctx.globalAlpha = 1;
  const s = 54, g = s * 0.09, h = (s - 2 * g) / 3, ws = [1, 0.72, 0.88];
  ctx.fillStyle = grad(ctx, 80, 70, 134, 124);
  ws.forEach((w, i) => { rr(ctx, 80, 70 + i * (h + g), s * w, h, s * 0.11); ctx.fill(); });
  ctx.fillStyle = "#0B0A14"; ctx.beginPath(); ctx.arc(80 + s * 0.87, 70 + h / 2, h * 0.22, 0, Math.PI * 2); ctx.fill();
  ctx.font = "800 40px Inter, system-ui, sans-serif"; ctx.textBaseline = "alphabetic";
  ctx.fillStyle = INK; ctx.fillText("Ely", 150, 112);
  const ew = ctx.measureText("Ely").width; ctx.fillStyle = grad(ctx, 150 + ew, 0, 150 + ew + 170, 0); ctx.fillText("Screener", 150 + ew, 112);
  const tag = "LAUNCHPAD RACE · ELYSIUM";
  ctx.font = "800 22px Inter, system-ui, sans-serif";
  const tw = ctx.measureText(tag).width + 76;
  ctx.fillStyle = grad(ctx, W - 80 - tw, 0, W - 80, 0); rr(ctx, W - 80 - tw, 64, tw, 56, 28); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.textAlign = "right"; ctx.fillText(tag, W - 118, 100); ctx.textAlign = "left";
  ctx.fillStyle = d.color || "#9B5CFF"; ctx.beginPath(); ctx.arc(110, 262, 38, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#0B0A14"; ctx.font = "800 30px Inter, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText(String(d.name).slice(0, 2).toUpperCase(), 110, 273); ctx.textAlign = "left";
  ctx.fillStyle = INK; ctx.font = "800 70px Inter, system-ui, sans-serif"; ctx.fillText(String(d.name).slice(0, 16), 170, 284);
  ctx.font = "900 250px Inter, system-ui, sans-serif"; ctx.fillStyle = grad(ctx, 80, 380, 600, 640);
  ctx.fillText(`#${d.rank}`, 70, 600);
  ctx.fillStyle = MUT; ctx.font = "600 30px Inter, system-ui, sans-serif"; ctx.fillText(`of ${d.of} launchpads on Elysium, by 24h volume`, 84, 652);
  const stats = [["24H VOLUME", d.vol, INK], ["COINS", d.coins, INK], ["NEW TODAY", d.today, UP], ["TRADES 24H", d.tx, INK]];
  stats.forEach(([k, v, c], i) => {
    const x = 900 + (i % 2) * 340, y = 240 + Math.floor(i / 2) * 150;
    ctx.fillStyle = DIM; ctx.font = "700 22px Inter, system-ui, sans-serif"; ctx.fillText(k, x, y);
    ctx.fillStyle = c; ctx.font = "800 54px Inter, system-ui, sans-serif"; ctx.fillText(v, x, y + 62);
  });
  ctx.fillStyle = "#FF4FA3"; ctx.font = "600 28px Inter, system-ui, sans-serif"; ctx.fillText("elyscreener.com/launchpads", 80, H - 58);
  ctx.fillStyle = DIM; ctx.font = "500 24px Inter, system-ui, sans-serif"; ctx.textAlign = "right"; ctx.fillText("Elysium’s live screener", W - 80, H - 58); ctx.textAlign = "left";
  return new Promise((res) => cv.toBlob((b) => res(b), "image/png"));
}

export async function sharePad(d, url, toast = () => {}) {
  const text = d.rank === 1
    ? `${d.name} is #1 launchpad on Elysium right now 🏆\n\n${d.vol} traded in 24h, ${d.coins} coins. live on @elyscreener`
    : `${d.name} is #${d.rank} of ${d.of} launchpads on Elysium by 24h volume\n\n${d.vol} traded, ${d.coins} coins. live on @elyscreener`;
  let blob = null;
  try { blob = await padCard(d); } catch {}
  const file = blob ? new File([blob], `${d.name}-launchpad-race.png`, { type: "image/png" }) : null;
  try {
    if (file && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: `${text}\n\n${url}` }); return; }
  } catch (e) { if (e?.name === "AbortError") return; }
  if (blob) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    toast("Card saved. Attach it to your post on X.");
  }
  window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, "_blank", "noopener");
}
