// Launch a coin on Robinhood Chain through sasa's factory. Paid in USDG: the coin, its Uniswap pool and the creator's first buy happen in one transaction.
import { encodeFunctionData, parseAbi, parseUnits, formatUnits, getAddress } from "/viem.js";

const ABI = parseAbi([
  "function launch((string name, string symbol, string logo, string description, bytes32 launchKey, uint32[] eids, uint8 feeMode, uint256 firstBuy, uint256 minCoinsOut) l) returns (address coin, address seat)",
  "function launchesOpen() view returns (bool)",
  "function minFirstBuy() view returns (uint256)",
  "function raceFee() view returns (uint256)",
]);
const ERC20 = parseAbi(["function balanceOf(address) view returns (uint256)", "function allowance(address,address) view returns (uint256)", "function approve(address,uint256) returns (bool)"]);
const CHIPS = [2, 5, 10, 25];
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let H = null, built = false, busy = "", CFG = null, FAC = "", MIN_USD = 1, FEE_USD = 0.5, OPEN = true;
const S = { name: "", sym: "", desc: "", img: "", web: "", x: "", tg: "", usd: 5 };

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
const b64 = (s) => { const bytes = new TextEncoder().encode(s); let bin = ""; for (let i = 0; i < bytes.length; i += 0x2000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x2000)); return btoa(bin); };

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
function build() {
  const host = $("launch");
  host.innerHTML = `<div class="lc">
  <header class="lc-h"><div class="lc-on" id="lc-on">You are launching your coin on <b>${esc(CFG.name)}</b></div><h1>Launch a coin</h1><p>One tap. Your coin and its pool go live on ${esc(CFG.name)} together.</p></header>
  <section class="lc-card">
    <div class="lc-top">
      <label class="lc-img" id="lc-pic" title="Add a picture"><input id="lc-file" type="file" accept="image/png,image/jpeg,image/webp" hidden><span class="lc-ph"><b>+</b><small>Picture</small></span></label>
      <div class="lc-f"><input id="lc-name" maxlength="32" placeholder="Coin name" autocomplete="off" autocapitalize="words" enterkeyhint="next"><input id="lc-sym" maxlength="10" placeholder="TICKER" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="next"></div>
    </div>
    <textarea id="lc-desc" maxlength="200" rows="2" placeholder="Describe your coin. Required."></textarea>
    <button type="button" class="lc-ai" id="lc-ai"><span>✨</span> Create with AI</button>
  </section>
  <section class="lc-card lc-earn">
    <h2><span>Earn <span class="lc-g">30%</span> of every trade fee</span></h2>
    <p class="lc-hint">Your share of the trading fees goes to your wallet automatically. The coin's liquidity is locked, so it can't be pulled.</p>
  </section>
  <section class="lc-card">
    <h2>Your first buy</h2>
    <div class="lc-chips" id="lc-chips">${CHIPS.map((v) => `<button type="button" data-v="${v}">$${v}${v === MIN_USD ? "<small>min</small>" : ""}</button>`).join("")}<label class="lc-cust"><span>$</span><input id="lc-cust" inputmode="decimal" placeholder="Other" autocomplete="off"></label></div>
    <p class="lc-hint" id="lc-buy"></p>
  </section>
  <div class="lc-bar"><div class="lc-sum" id="lc-sum"></div><button type="button" class="lc-go" id="lc-go">Launch</button><p class="lc-msg" id="lc-msg" role="status"></p></div>
  </div>
  <div class="lc-done" id="lc-done" hidden></div>`;
  wire(); sync();
}

function sync() {
  const usd = S.usd;
  $("lc-chips").querySelectorAll("button").forEach((x) => x.classList.toggle("on", Number(x.dataset.v) === usd && !$("lc-cust").value));
  $("lc-buy").textContent = usd >= MIN_USD ? `$${usd} in USDG goes into the first buy. The coins are yours.` : `The first buy must be at least $${MIN_USD}.`;
  $("lc-sum").innerHTML = `<span>First buy <b>$${usd >= MIN_USD ? usd : "—"}</b></span>${FEE_USD ? `<span>Network fee <b>$${FEE_USD}</b></span>` : ""}<span class="lc-tot">Total <b>$${((usd >= MIN_USD ? usd : 0) + FEE_USD).toFixed(2).replace(/\.00$/, "")}</b><small>USDG${S._need ? "" : ""}</small></span>`;
  const go = $("lc-go"); go.disabled = !!busy; go.textContent = busy || (!OPEN ? "Opening soon" : !H.account() ? "Connect wallet" : "Launch coin");
}

function msg(t, bad = true) { const m = $("lc-msg"); if (m) { m.textContent = t || ""; m.classList.toggle("bad", !!t && bad); } }

function wire() {
  const v = (id) => $(id).value.trim();
  $("lc-name").oninput = () => (S.name = v("lc-name"));
  $("lc-sym").oninput = (e) => { e.target.value = e.target.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase(); S.sym = e.target.value; };
  $("lc-desc").oninput = () => (S.desc = v("lc-desc"));
  $("lc-chips").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; $("lc-cust").value = ""; S.usd = Number(b.dataset.v); sync(); };
  $("lc-cust").oninput = (e) => { const n = Number(String(e.target.value).replace(",", ".")); S.usd = isFinite(n) ? n : 0; sync(); };
  $("lc-file").onchange = async (e) => {
    const f = e.target.files?.[0]; if (!f) return; if (!/^image\/(png|jpe?g|webp)$/.test(f.type)) return msg("Use a PNG, JPG or WebP picture.");
    if (f.size > 10e6) return msg("That picture is over 10 MB.");
    const u = URL.createObjectURL(f); try { setImg(await shrink(u)); msg(""); } catch { msg("Couldn't read that picture."); } finally { URL.revokeObjectURL(u); e.target.value = ""; }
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
    const r = await fetch(`${H.api.replace(/\/api$/, "")}/api/ai-idea`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: H.account() || "", avoid: avoid.slice(-30), chain: CFG.name }) });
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
  try { gas = ((await H.pub.estimateGas({ account: from, ...tx })) * 14n) / 10n; } catch {}
  if (gas < 3_500_000n) gas = 7_000_000n; // creating a coin, its pool and the first buy is a heavy transaction
  return H.eth().request({ method: "eth_sendTransaction", params: [{ from, to: tx.to, data: tx.data, value: tx.value ? "0x" + tx.value.toString(16) : undefined, gas: "0x" + gas.toString(16) }] });
}


const rnd32 = () => "0x" + [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
async function go() {
  if (busy) return; msg("");
  if (!OPEN) { msg("Launching on " + CFG.name + " opens very soon."); return; }
  if (!H.account()) { try { await H.connect(); } catch {} sync(); return; }
  const name = S.name.trim(), sym = S.sym.trim().toUpperCase(), desc = S.desc.trim();
  if (!name) return msg("Give your coin a name."); if (sym.length < 2) return msg("Add a ticker (2 to 10 letters or numbers)."); if (!desc) return msg("Add a short description."); if (!S.img) return msg("Add a picture, or tap Create with AI.");
  if (!(S.usd >= MIN_USD)) return msg(`The first buy must be at least $${MIN_USD}.`);
  busy = "Confirm in your wallet…"; sync();
  try {
    await H.ensureChain();
    const first = parseUnits(String(S.usd), CFG.dollar.decimals), need = first + parseUnits(String(FEE_USD), CFG.dollar.decimals);
    const usdc = getAddress(CFG.dollar.token), me = H.account();
    const [bal, allow] = await Promise.all([H.pub.readContract({ address: usdc, abi: ERC20, functionName: "balanceOf", args: [me] }), H.pub.readContract({ address: usdc, abi: ERC20, functionName: "allowance", args: [me, FAC] })]);
    if (bal < need) { busy = ""; sync(); return msg(`Not enough USDG on ${CFG.name}: you need $${Number(formatUnits(need, CFG.dollar.decimals)).toFixed(2)}. Lower the first buy or add USDG.`); }
    if (allow < need) { busy = "Approve USDG in your wallet…"; sync(); const ah = await sendTx({ to: usdc, data: encodeFunctionData({ abi: ERC20, functionName: "approve", args: [FAC, (1n << 256n) - 1n] }) }); busy = "Approving…"; sync(); await H.pub.waitForTransactionReceipt({ hash: ah, timeout: 120000 }); }
    busy = "Confirm the launch in your wallet…"; sync();
    const l = { name, symbol: sym, logo: S.img, description: desc, launchKey: rnd32(), eids: [CFG.eid], feeMode: 0, firstBuy: first, minCoinsOut: 0n };
    const hash = await sendTx({ to: FAC, data: encodeFunctionData({ abi: ABI, functionName: "launch", args: [l] }) });
    busy = "Creating your coin…"; sync();
    const rc = await H.pub.waitForTransactionReceipt({ hash, timeout: 150_000 });
    if (rc.status !== "success") throw new Error("failed");
    // the factory's Launched event is the only log of the factory with four topics: coin id, coin and seat are indexed
    const lg = rc.logs.find((x) => x.address.toLowerCase() === FAC.toLowerCase() && x.topics.length === 4);
    if (!lg) throw new Error("no coin");
    const coinAddr = getAddress("0x" + lg.topics[2].slice(26));
    const sa = CFG.sasa[0];
    H.addToken({ address: coinAddr.toLowerCase(), name, symbol: sym, decimals: 18, supply: (10n ** 27n).toString(), image: S.img, launchpad: "sasa", venue: "v4", hooks: sa.hook.toLowerCase(), manager: null, whype: "0x0000000000000000000000000000000000000000", token_is0: false, pool: "0x" + "0".repeat(64), creator: me.toLowerCase(), created_at: new Date().toISOString(), startMc: H.hypeUsd() > 0 ? 3000 / H.hypeUsd() : 0 });
    busy = ""; sync(); H.haptic?.(true); celebrate(); Object.assign(S, { name: "", sym: "", desc: "", img: "", usd: 5 }); await finish(coinAddr, name, sym);
  } catch (e) { window.esErr?.("launch", e);
    busy = ""; sync(); const m = String(e?.message || "");
    if (/reject|denied|cancel|4001/i.test(m)) return msg("Cancelled. Nothing was sent.");
    if (/insufficient funds/i.test(m)) return msg(`Not enough ${CFG.symbol} on ${CFG.name} for the network fee.`);
    if (/nonce/i.test(m)) return msg("Your wallet was out of sync for a moment. Nothing was sent. Press Launch again.");
    msg("The launch did not go through. Nothing was lost. " + String(e?.shortMessage || m).split("\n")[0].slice(0, 110));
  }
}

async function finish(coin, name, sym) {
  built = false;
  const d = $("lc-done"); $("launch").querySelector(".lc").hidden = true; d.hidden = false;
  const url = `https://elyscreener.com/?chain=robinhood#coin=${coin}`;
  const share = `https://x.com/intent/post?text=${encodeURIComponent(`I just launched $${sym} on ${CFG.name}. Come take a look.`)}&url=${encodeURIComponent(url)}`;
  d.innerHTML = `<div class="lc-ok"><div class="lc-badge">🎉</div><h1>${esc(name)} is live</h1><p>$${esc(sym)} is trading on ${esc(CFG.name)} right now. You hold the first buy.</p>
    <code>${esc(coin)}</code>
    <div class="lc-ca"><button type="button" id="lc-copy">Copy address</button><a href="${share}" target="_blank" rel="noopener">Share on X</a></div>
    <a class="lc-view" href="#coin=${coin}">Open ${esc(sym)} →</a></div>`;
  $("lc-copy").onclick = () => { navigator.clipboard?.writeText(coin).then(() => ($("lc-copy").textContent = "Copied ✓")).catch(() => {}); };
}

export async function open(hooks) {
  H = hooks; CFG = window.ES; CFG = { ...CFG, ...(CFG.chains?.[hooks.chain] || {}) };
  FAC = getAddress(CFG.sasa[0].factory);
  try {
    const [o, mn, rf] = await Promise.all(["launchesOpen", "minFirstBuy", "raceFee"].map((f) => H.pub.readContract({ address: FAC, abi: ABI, functionName: f })));
    OPEN = !!o; MIN_USD = Number(mn) / 10 ** CFG.dollar.decimals; FEE_USD = Number(rf) / 10 ** CFG.dollar.decimals;
  } catch { OPEN = true; }
  if (S.usd < MIN_USD) S.usd = Math.max(MIN_USD, 5);
  if (!built || !$("launch").querySelector(".lc")) { built = true; build(); }
  const lc = $("launch").querySelector(".lc"); if (lc) lc.hidden = false; const dn = $("lc-done"); if (dn) dn.hidden = true;
  sync();
  if (!open.w) { open.w = true; addEventListener("es-account", () => { if (!$("launch").hidden) sync(); }); }
}
