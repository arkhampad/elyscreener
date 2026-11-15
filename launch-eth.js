// Launch a coin on a native-coin chain (Robinhood: ETH, BNB Chain: BNB), paid in that coin (ElyScreener launcher). The coin, its pool and the first buy are created in one transaction.
// Optional promotions (verified tick, boost, banner) are paid right after the launch with the same wallet.
import { encodeFunctionData, parseAbi, getAddress } from "/viem.js";

const ABI = parseAbi([
  "function launch(string name, string symbol, string uri, address creator, uint256 minOut) payable returns (address coin, uint256 bought)",
  "function launchFee() view returns (uint256)",
  "function startMc() view returns (uint256)",
]);
const MIN_USD = 2;
// per chain (set in open() from ES.chains[chain].launch): the wrapped native coin, the launcher, the chain's name and coin, the first-buy chips
let WHYPE = "0x0bd7d308f8e1639fab988df18a8011f41eacad73", LAUNCHER = "0xbfDf97855cAe452339811a74789Bd167238C7a4a", CHAIN_NAME = "Robinhood Chain", SYM = "ETH", CHIPS = [0.001, 0.002, 0.005, 0.01], BORN = false;
function setChain(id) {
  const L = ((window.ES.chains || {})[id] || {}).launch || null;
  if (L) { WHYPE = L.wrapped; LAUNCHER = L.launcher; CHAIN_NAME = (window.ES.chains[id].name); SYM = window.ES.chains[id].symbol; CHIPS = L.chips; }
  if (!BORN || setChain.id !== id) { S.eth = CHIPS[1] || CHIPS[0]; BORN = true; setChain.id = id; }
}
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let H = null, launcher = "", built = false, busy = "";
const S = { name: "", sym: "", desc: "", img: "", web: "", x: "", tg: "", eth: 0.002, tick: false, boost: "", banner: false, bimg: "", burl: "", paid: {} };

/* ---------- picture: small square, kept under ~7 KB because it is stored on-chain inside the coin ---------- */
function shrink(src, size = 128) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      try {
        const side = Math.min(img.width, img.height); let out = "";
        for (const [px, q] of [[size, 0.72], [size, 0.55], [112, 0.5], [96, 0.5], [96, 0.38], [80, 0.35]]) {
          const cv = document.createElement("canvas"); cv.width = px; cv.height = px;
          cv.getContext("2d").drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, px, px);
          const w = cv.toDataURL("image/webp", q); out = w.startsWith("data:image/webp") ? w : cv.toDataURL("image/jpeg", q);
          if (out.length <= 7000) break;
        }
        res(out);
      } catch (e) { rej(e); }
    };
    img.onerror = () => rej(new Error("image"));
    img.src = src;
  });
}
/* a banner is 6:1: the picture is cropped to the middle and saved at 1200 x 200 */
function wide(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const W = 1200, Hh = 200, cv = document.createElement("canvas"); cv.width = W; cv.height = Hh; const g = cv.getContext("2d");
      const r = W / Hh; let sw = img.width, sh = img.width / r; if (sh > img.height) { sh = img.height; sw = sh * r; }
      g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, W, Hh);
      cv.toBlob((b) => (b ? res(b) : rej(new Error("image"))), "image/webp", 0.85);
    };
    img.onerror = () => rej(new Error("Couldn't read that picture."));
    img.src = src;
  });
}
const b64 = (s) => { const bytes = new TextEncoder().encode(s); let bin = ""; for (let i = 0; i < bytes.length; i += 0x2000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x2000)); return btoa(bin); };

async function findLauncher() { return (launcher = getAddress(LAUNCHER)); }

/* ---------- celebration: confetti and stars on a canvas that removes itself ---------- */
function celebrate() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cv = document.createElement("canvas"); cv.className = "lc-fx"; document.body.appendChild(cv);
  const dpr = Math.min(2, devicePixelRatio || 1), W = (cv.width = innerWidth * dpr), Ht = (cv.height = innerHeight * dpr), g = cv.getContext("2d");
  const cols = ["#FF4FA3", "#9B5CFF", "#4CC9FF", "#3DDC97", "#F5B53F", "#ffffff"]; const P = [];
  const burst = (cx, cy, n) => { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = (3 + Math.random() * 9) * dpr; P.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 5 * dpr, r: (3 + Math.random() * 5) * dpr, c: cols[(Math.random() * cols.length) | 0], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, star: Math.random() < 0.35, life: 0 }); } };
  burst(W / 2, Ht * 0.38, 110); setTimeout(() => burst(W * 0.2, Ht * 0.45, 60), 280); setTimeout(() => burst(W * 0.8, Ht * 0.45, 60), 520);
  const star = (r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r; const a = (i * Math.PI) / 5 - Math.PI / 2; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); };
  let t0 = performance.now();
  (function tick(now) {
    const el = now - t0; g.clearRect(0, 0, W, Ht);
    for (const p of P) { p.vy += 0.28 * dpr; p.vx *= 0.992; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life++; g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.globalAlpha = Math.max(0, 1 - el / 3600); g.fillStyle = p.c; if (p.star) star(p.r * 1.3); else g.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); g.restore(); }
    if (el < 3600) requestAnimationFrame(tick); else cv.remove();
  })(t0);
}

/* ---------- the page ---------- */
const plan = (id) => (H.plans || []).find((p) => p[0] === id);
const price = (id) => plan(id)?.[2] || 0;
const chosen = () => [...new Set([...(S.tick ? ["profile"] : []), ...(S.boost ? [S.boost] : []), ...(S.banner ? ["banner1"] : []), ...Object.keys(S.paid)])];
const PNAME = { profile: "Verified tick", boost12: "Boost 12h", boost24: "Boost 24h", boost72: "Boost 3 days", banner1: "Banner" };
function promoUsd() { return chosen().filter((id) => !S.paid[id]).reduce((a, id) => a + price(id), 0); }
const nativeUsd = () => { const p = Number(H.hypeUsd()); return p >= 300 && p <= 30000 ? p : 0; }; // ETH price, sanity-checked
const hypeFor = (usd) => (nativeUsd() > 0 ? usd / nativeUsd() : 0);

function build() {
  const host = $("launch");
  host.innerHTML = `<div class="lc">
  <header class="lc-h"><h1 id="lc-on">Launching your coin on <b>${CHAIN_NAME}</b></h1><p>One tap. Your coin and its pool go live on ${CHAIN_NAME} together.</p></header>
  <section class="lc-card">
    <div class="lc-top">
      <label class="lc-img" id="lc-pic" title="Add a picture"><input id="lc-file" type="file" accept="image/png,image/jpeg,image/webp" hidden><span class="lc-ph"><b>+</b><small>Picture</small></span></label>
      <div class="lc-f"><input id="lc-name" maxlength="32" placeholder="Coin name" autocomplete="off" autocapitalize="words" enterkeyhint="next"><input id="lc-sym" maxlength="10" placeholder="TICKER" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="next"></div>
    </div>
    <textarea id="lc-desc" maxlength="200" rows="2" placeholder="Describe your coin. Required."></textarea>
    <button type="button" class="lc-ai" id="lc-ai"><span>✨</span> Create with AI</button>
    <details class="lc-acc" id="lc-links"><summary><span>Links</span><small>Website · X · Telegram</small></summary>
      <div class="lc-in"><input id="lc-web" placeholder="Website (https://)" inputmode="url" autocapitalize="none" autocomplete="off"><input id="lc-x" placeholder="X (https://x.com/…)" inputmode="url" autocapitalize="none" autocomplete="off"><input id="lc-tg" placeholder="Telegram (https://t.me/…)" inputmode="url" autocapitalize="none" autocomplete="off"></div>
    </details>
  </section>
  <section class="lc-card lc-earn">
    <h2><span>Earn up to <span class="lc-g">60%</span> of every trade fee</span></h2>
    <div class="lc-steps"><div><b>20%</b><small>to start</small></div><i>→</i><div><b>50%</b><small>above $25K</small></div><i>→</i><div><b>60%</b><small>above $100K</small></div></div>
    <p class="lc-hint">Keep your coin above <b>$25K</b> market cap for 1 hour and your share jumps to <b>50%</b>. Reach <b>$100K</b> and it becomes <b>60%</b>. Paid to your wallet automatically, nothing to claim.</p>
  </section>
  <section class="lc-card">
    <h2>Your first buy</h2>
    <div class="lc-chips" id="lc-chips">${CHIPS.map((v) => `<button type="button" data-v="${v}">${v} ${SYM}</button>`).join("")}<label class="lc-cust"><span>${SYM}</span><input id="lc-cust" inputmode="decimal" placeholder="Other amount" autocomplete="off"></label></div>
    <p class="lc-hint" id="lc-buy"></p>
  </section>
  <div class="lc-bar"><div class="lc-sum" id="lc-sum"></div><button type="button" class="lc-go" id="lc-go">Launch</button><p class="lc-msg" id="lc-msg" role="status"></p></div>
  </div>
  <div class="lc-done" id="lc-done" hidden></div>`;
  wire(); sync();
}

function drawPromo() {
  const b = (id) => plan(id);
  $("lc-pro").innerHTML = `
  <label class="lc-opt ${S.tick ? "on" : ""}" data-k="tick"><input type="checkbox" ${S.tick ? "checked" : ""}><span class="lc-ck"></span><span class="lc-ot"><b>✔ Verified tick</b><small>Blue tick and your links on the coin page</small></span><em>$${price("profile")}</em></label>
  <div class="lc-opt lc-boost ${S.boost ? "on" : ""}"><span class="lc-ot"><b>🚀 Boost to the top</b><small>Pinned above the trending list</small></span>
    <div class="lc-seg" id="lc-boost">${[["", "None"], ["boost12", "12h"], ["boost24", "24h"], ["boost72", "3 days"]].map(([id, l]) => `<button type="button" data-b="${id}" class="${S.boost === id ? "on" : ""}">${l}${id ? `<small>$${price(id)}</small>` : ""}${id === "boost24" ? `<i>Most popular</i>` : ""}</button>`).join("")}</div></div>
  <label class="lc-opt ${S.banner ? "on" : ""}" data-k="banner"><input type="checkbox" ${S.banner ? "checked" : ""}><span class="lc-ck"></span><span class="lc-ot"><b>🖼 Banner</b><small>24 hours on the home page</small></span><em>$${price("banner1")}</em></label>
  <div class="lc-in" id="lc-bf" ${S.banner ? "" : "hidden"}>
    <label class="lc-up" id="lc-bpick"><input id="lc-bfile" type="file" accept="image/png,image/jpeg,image/webp" hidden>${S.bimg ? `<img src="${esc(S.bimg)}" alt="Banner preview">` : `<span><b>+</b> Upload your banner</span><small>Wide picture, 1200 × 200 looks best</small>`}</label>
    <p class="lc-hint" id="lc-bmsg">Clicking the banner opens your coin page.</p></div>`;
}

const usdOf = (eth) => eth * nativeUsd();
const fmtEth = (n) => (n >= 1 ? n.toFixed(3) : String(Number(n.toPrecision(3))));
const minEth = () => (nativeUsd() ? Math.ceil((MIN_USD / nativeUsd()) * 1000) / 1000 : 0.001);
function sync() {
  const eth = S.eth, ok = eth > 0 && usdOf(eth) >= MIN_USD;
  $("lc-chips").querySelectorAll("button").forEach((x) => x.classList.toggle("on", Number(x.dataset.v) === eth && !$("lc-cust").value));
  $("lc-buy").textContent = ok ? `${fmtEth(eth)} ${SYM} goes into the first buy. The coins are yours.` : `The first buy must be at least ${fmtEth(minEth())} ${SYM}.`;
  $("lc-sum").innerHTML = `<span>First buy <b>${eth > 0 ? fmtEth(eth) + " " + SYM : "—"}</b></span><span class="lc-tot">Total <b>${ok ? fmtEth(eth) + " " + SYM : "—"}</b><small>1 wallet confirmation + network fee</small></span>`;
  const go = $("lc-go"); go.disabled = !!busy; go.textContent = busy || (!launcher ? "Opening soon" : !H.account() ? "Connect wallet" : "Launch coin");
}

function msg(t, bad = true) { const m = $("lc-msg"); if (m) { m.textContent = t || ""; m.classList.toggle("bad", !!t && bad); } }

function wire() {
  const v = (id) => $(id).value.trim();
  $("lc-name").oninput = () => (S.name = v("lc-name"));
  $("lc-sym").oninput = (e) => { e.target.value = e.target.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase(); S.sym = e.target.value; };
  $("lc-desc").oninput = () => (S.desc = v("lc-desc"));
  $("lc-web").oninput = () => (S.web = v("lc-web")); $("lc-x").oninput = () => (S.x = v("lc-x")); $("lc-tg").oninput = () => (S.tg = v("lc-tg"));
  $("lc-chips").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; $("lc-cust").value = ""; S.eth = Number(b.dataset.v); sync(); };
  $("lc-cust").oninput = (e) => { const n = Number(String(e.target.value).replace(",", ".")); S.eth = isFinite(n) && n > 0 ? n : 0; sync(); };
  $("lc-file").onchange = async (e) => {
    const f = e.target.files?.[0]; if (!f) return; if (!/^image\/(png|jpe?g|webp)$/.test(f.type)) return msg("Use a PNG, JPG or WebP picture.");
    if (f.size > 10e6) return msg("That picture is over 10 MB.");
    const u = URL.createObjectURL(f); try { setImg(await shrink(u)); msg(""); } catch { msg("Couldn't read that picture."); } finally { URL.revokeObjectURL(u); e.target.value = ""; }
  };
  ($("lc-pro") || {}).onclick = (e) => {
    const o = e.target.closest(".lc-opt[data-k]"); const bs = e.target.closest("[data-b]");
    if (bs) { S.boost = bs.dataset.b; drawPromo(); sync(); return; }
    if (o) { e.preventDefault(); const k = o.dataset.k; if (k === "tick") S.tick = !S.tick; else S.banner = !S.banner; drawPromo(); sync(); }
  };
  ($("lc-pro") || {}).onchange = async (e) => {
    if (e.target.id !== "lc-bfile") return; const f = e.target.files?.[0]; if (!f) return; const m = $("lc-bmsg");
    if (!/^image\/(png|jpe?g|webp)$/.test(f.type)) { m.textContent = "Use a PNG, JPG or WebP picture."; return; }
    m.textContent = "Uploading…";
    try {
      const u = URL.createObjectURL(f); let blob;
      try { blob = await wide(u); } finally { URL.revokeObjectURL(u); }
      const r = await fetch("/api/banner-upload", { method: "POST", headers: { "content-type": blob.type }, body: blob }); const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.url) throw new Error(j.error || "Couldn't upload the picture. Try again.");
      S.bimg = j.url; drawPromo(); sync();
    } catch (err) { window.esErr?.("launch upload", err); m.textContent = err?.message || "Couldn't upload the picture."; }
  };
  $("lc-ai").onclick = ai; $("lc-go").onclick = go;
}

function setImg(u) { S.img = u; const p = $("lc-pic"); p.classList.toggle("has", !!u); p.querySelector("img")?.remove(); if (u) { const i = new Image(); i.alt = ""; i.src = u; p.prepend(i); } }

/* ---------- AI: a coin idea and its picture ---------- */
let aiBusy = false, avoid = [];
async function ai() {
  if (aiBusy) return; aiBusy = true; const b = $("lc-ai"); const old = b.innerHTML; b.disabled = true; msg("");
  try {
    b.innerHTML = `<span>✨</span> Thinking of a coin…`;
    const r = await fetch(`${H.api.replace(/\/api$/, "")}/api/ai-idea`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: H.account() || "", avoid: avoid.slice(-30), chain: CHAIN_NAME }) });
    const j = await r.json().catch(() => ({})); if (!r.ok || !j.name) throw new Error(j.error || "AI is busy. Try again in a few seconds.");
    avoid.push(j.name); $("lc-name").value = S.name = j.name; $("lc-sym").value = S.sym = String(j.ticker || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase(); $("lc-desc").value = S.desc = j.description || "";
    b.innerHTML = `<span>🎨</span> Drawing the logo…`;
    const ir = await fetch(`/api/ai-image`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: j.name, description: j.description || "", picture: j.picture || "" }) });
    if (ir.ok && (ir.headers.get("content-type") || "").startsWith("image/")) { const blob = await ir.blob(); const u = URL.createObjectURL(blob); try { setImg(await shrink(u)); } finally { URL.revokeObjectURL(u); } }
    else { const ij = await ir.json().catch(() => ({})); if (ij.dataUrl) setImg(await shrink(ij.dataUrl)); else msg("The idea is ready. The logo could not be drawn, add your own picture."); }
  } catch (e) { window.esErr?.("launch ai", e); msg(e?.message || "AI is busy. Try again in a few seconds."); }
  b.innerHTML = old; b.disabled = false; aiBusy = false;
}

/* ---------- launch ---------- */
async function sendTx(tx) {
  const from = H.account(); let gas = 0n;
  try { gas = ((await H.pub.estimateGas({ account: from, ...tx })) * 13n) / 10n; } catch {}
  if (gas < 3_500_000n) gas = 7_000_000n; // creating a coin, its pool and the first buy is a heavy transaction
  return H.eth().request({ method: "eth_sendTransaction", params: [{ from, to: tx.to, data: tx.data, value: tx.value ? "0x" + tx.value.toString(16) : undefined, gas: "0x" + gas.toString(16) }] });
}

async function go() {
  if (busy) return; msg("");
  if (!launcher) { msg("Launching opens very soon."); return; }
  if (!H.account()) { try { await H.connect(); } catch {} sync(); return; }
  const name = S.name.trim(), sym = S.sym.trim().toUpperCase(), desc = S.desc.trim();
  if (!name) return msg("Give your coin a name."); if (sym.length < 2) return msg("Add a ticker (2 to 10 letters or numbers)."); if (!desc) return msg("Add a short description."); if (!S.img) return msg("Add a picture, or tap Create with AI.");
  if (!nativeUsd()) return msg(`Loading the ${SYM} price. Try again in a moment.`);
  if (!(usdOf(S.eth) >= MIN_USD)) return msg(`The first buy must be at least ${fmtEth(minEth())} ${SYM}.`);
  for (const [k, l] of [["web", "website"], ["x", "X"], ["tg", "Telegram"]]) if (S[k] && !/^https:\/\//i.test(S[k])) return msg(`The ${l} link must start with https://`);
  if (S.banner && !/^https:\/\//i.test(S.bimg)) return msg("Upload your banner picture or switch the banner off.");
  if (!nativeUsd()) return msg(`Loading the ${SYM} price. Try again in a moment.`);
  busy = "Confirm in your wallet…"; sync();
  try {
    await H.ensureChain();
    const fee = await H.pub.readContract({ address: launcher, abi: ABI, functionName: "launchFee" }).catch(() => 0n);
    const buyWei = BigInt(Math.round(S.eth * 1e9)) * 10n ** 9n;
    const bal = await H.pub.getBalance({ address: H.account() });
    const toPay = chosen().filter((id) => !S.paid[id]);
    const promoWei = toPay.reduce((a, id) => a + BigInt(Math.ceil((price(id) / H.hypeUsd()) * 1.01 * 1e6)) * 10n ** 12n, 0n);
    if (fee + buyWei + promoWei + 5n * 10n ** 14n > bal) { busy = ""; sync(); return msg(`Not enough ${SYM} on ${CHAIN_NAME} for the first buy and the network fee. Lower the first buy or add ${SYM}.`); }
    // the promotions are paid first, in the same flow. If the launch is then cancelled, those payments are remembered and are not asked for again
    for (let i = 0; i < toPay.length; i++) { busy = `Confirm payment ${i + 1} of ${toPay.length + 1}…`; sync(); S.paid[toPay[i]] = await H.payHash(toPay[i]); }
    busy = toPay.length ? `Confirm the launch (${toPay.length + 1} of ${toPay.length + 1})…` : "Confirm in your wallet…"; sync();
    const meta = { name, symbol: sym, description: desc, image: S.img, website: S.web || undefined, twitter: S.x || undefined, telegram: S.tg || undefined, createdOn: "https://elyscreener.com", chain: CHAIN_NAME };
    const uri = `data:application/json;base64,${b64(JSON.stringify(meta))}`;
    const data = encodeFunctionData({ abi: ABI, functionName: "launch", args: [name, sym, uri, H.account(), 0n] });
    const hash = await sendTx({ to: launcher, data, value: fee + buyWei });
    busy = "Creating your coin…"; sync();
    const rc = await H.pub.waitForTransactionReceipt({ hash, timeout: 150_000 });
    if (rc.status !== "success") throw new Error("failed");
    // the launcher's own log is the only one with three topics: coin and creator are indexed, the pool is the first word of the data
    const lg = rc.logs.find((l) => l.address.toLowerCase() === launcher.toLowerCase() && l.topics.length === 3);
    if (!lg) throw new Error("no coin");
    const coinAddr = getAddress("0x" + lg.topics[1].slice(26)), poolAddr = "0x" + lg.data.slice(26, 66);
    const smc = await H.pub.readContract({ address: launcher, abi: ABI, functionName: "startMc" }).catch(() => 0n);
    const ev = { coin: coinAddr, pool: poolAddr };
    H.addToken({ address: ev.coin.toLowerCase(), name, symbol: sym, decimals: 18, supply: (10n ** 27n).toString(), image: S.img, uri, launchpad: "ElyScreener", venue: "v3", whype: WHYPE, token_is0: ev.coin.toLowerCase() < WHYPE, pool: ev.pool.toLowerCase(), creator: H.account().toLowerCase(), created_at: new Date().toISOString(), startMc: Number(smc) / 1e18 });
    busy = ""; sync(); H.haptic?.(true); celebrate(); const keep = { ...S, paid: { ...S.paid } }; Object.assign(S, { name: "", sym: "", desc: "", img: "", web: "", x: "", tg: "", eth: 0.002, tick: false, boost: "", banner: false, bimg: "", burl: "", paid: {} }); await finish(ev.coin, name, sym, keep);
  } catch (e) { window.esErr?.("launch", e);
    busy = ""; sync(); const m = String(e?.message || "");
    if (/reject|denied|cancel|4001/i.test(m)) return msg("Cancelled. Nothing was sent.");
    if (/insufficient/i.test(m)) return msg(`Not enough ${SYM} on ${CHAIN_NAME} for the first buy and the network fee.`);
    if (/nonce/i.test(m)) return msg("Your wallet was out of sync for a moment. Nothing was sent. Press Launch again.");
    msg("The launch did not go through. Nothing was lost. " + String(e?.shortMessage || m).split("\n")[0].slice(0, 110));
  }
}

/* ---------- success screen + optional promotions ---------- */
async function finish(coin, name, sym, S) {
  built = false;
  const d = $("lc-done"); $("launch").querySelector(".lc").hidden = true; d.hidden = false;
  const url = `https://elyscreener.com/#coin=${coin}`;
  const data = { profile: { website: S.web, x: S.x, telegram: S.tg, about: S.desc.slice(0, 280) }, banner1: { image: S.bimg, url, title: `${name} is live on ${CHAIN_NAME}`.slice(0, 60) } };
  const todo = Object.keys(S.paid);
  const share = `https://x.com/intent/post?text=${encodeURIComponent(`I just launched $${sym} on ${CHAIN_NAME}. Come take a look.`)}&url=${encodeURIComponent(url)}`;
  const st = todo.map(() => "");
  const draw = () => {
    d.innerHTML = `<div class="lc-ok"><div class="lc-badge">🎉</div><h1>${esc(name)} is live</h1><p>$${esc(sym)} is trading on ${CHAIN_NAME} right now. You hold the first buy.</p>
      <code>${esc(coin)}</code>
      <div class="lc-ca"><button type="button" id="lc-copy">Copy address</button><a href="${share}" target="_blank" rel="noopener">Share on X</a></div>
      ${todo.length ? `<div class="lc-todo"><h2>Your promotion</h2>${todo.map((id, i) => `<div class="lc-t ${st[i] || ""}"><span>${st[i] === "ok" ? "✓" : st[i] === "bad" ? "!" : "…"}</span><b>${PNAME[id] || id}</b><em>${st[i] === "ok" ? "paid, going live" : st[i] === "bad" ? "not saved" : "saving"}</em></div>`).join("")}${st.some((x) => x === "bad") ? `<button type="button" class="lc-go" id="lc-retry">Try again</button>` : `<p class="lc-hint">Each one goes live as soon as the payment is confirmed on-chain, usually within a minute.</p>`}</div>` : ""}
      <a class="lc-view" href="#coin=${coin}">Open ${esc(sym)} →</a></div>`;
    $("lc-copy").onclick = () => { navigator.clipboard?.writeText(coin).then(() => ($("lc-copy").textContent = "Copied ✓")).catch(() => {}); };
    const r = $("lc-retry"); if (r) r.onclick = run;
  };
  async function run() {
    for (let i = 0; i < todo.length; i++) {
      if (st[i] === "ok") continue; st[i] = ""; draw();
      try { await H.submitOrder(todo[i], coin, S.paid[todo[i]], data[todo[i]] || {}); st[i] = "ok"; } catch (e) { window.esErr?.("promo order", e); st[i] = "bad"; }
      draw();
    }
  }
  draw(); if (todo.length) run();
}

export async function open(hooks) {
  setChain(hooks.chain); H = hooks; launcher = await findLauncher();
  if (!built || !$("launch").querySelector(".lc")) { built = true; build(); }
  const lc = $("launch").querySelector(".lc"); if (lc) lc.hidden = false; const dn = $("lc-done"); if (dn) dn.hidden = true;
  sync();
  if (!open.w) { open.w = true; addEventListener("es-account", () => { if (!$("launch").hidden) sync(); }); }
}
