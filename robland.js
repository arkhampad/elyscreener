// Robland banner: takes over the home banner slot (the old sasa banner is dropped) and sends visitors to robland.family.
const URL_ = "https://robland.family";
const CSS = `
.pbanner.rbk{border-color:color-mix(in srgb,#C8FF1A 40%,var(--line))}
.pbanner .rb{position:relative;display:flex;align-items:center;gap:14px;padding:12px 16px;text-decoration:none;color:#F2F7E4;overflow:hidden;background:radial-gradient(120% 220% at 0% 50%,#25310A 0%,#11170A 48%,#0A0D07 100%)}
.pbanner .rb::after{content:"";position:absolute;top:0;bottom:0;width:60px;left:-80px;background:linear-gradient(100deg,transparent,rgba(200,255,26,.16),transparent);animation:rbSh 4.5s ease-in-out infinite}
@keyframes rbSh{0%{left:-80px}55%,100%{left:110%}}
.pbanner .rb .rm{flex:none;width:56px;height:56px;border-radius:15px;display:block;box-shadow:0 0 0 1px rgba(200,255,26,.35),0 0 22px rgba(200,255,26,.28)}
.pbanner .rb .rt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.pbanner .rb small{font:700 9.5px var(--f);letter-spacing:.12em;color:#C8FF1A}
.pbanner .rb b{font:800 19px/1.15 var(--f);color:#fff}.pbanner .rb b em{font-style:normal;color:#C8FF1A}
.pbanner .rb .rs{font:500 12.5px var(--f);color:#B9C79A}.pbanner .rb .rs u{text-decoration:none;color:#C8FF1A;font-weight:800}
.pbanner .rb .rg{flex:none;background:#C8FF1A;color:#10150A;font:800 13.5px var(--f);padding:9px 14px;border-radius:999px;white-space:nowrap}
@media (max-width:560px){.pbanner .rb{gap:10px;padding:10px 12px}.pbanner .rb .rm{width:44px;height:44px;border-radius:12px}.pbanner .rb b{font-size:14px}.pbanner .rb .rs{font-size:11.5px}.pbanner .rb .rg{font-size:12px;padding:8px 11px}}
@media (prefers-reduced-motion:reduce){.pbanner .rb::after{animation:none}}
`;
const HTML = `<a class="rb" href="${URL_}" target="_blank" rel="noopener"><svg class="rm" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="24" fill="#0B0E06"/><path d="M33 78V24h20c10.5 0 17 5.2 17 13.6 0 6.4-3.8 10.8-9.6 12.6L72 78H59.5L50 52.5H44V78zM44 43.5h8.4c4.2 0 6.6-1.9 6.6-5s-2.4-5-6.6-5H44z" fill="#C8FF1A"/></svg><span class="rt"><small>ROBLAND · ROBINHOOD CHAIN</small><b>Launch it. Trade it. <em>Predict it.</em></b><span class="rs">Airdrop Season 1 is <u>live</u> on robland.family</span></span><span class="rg">Open →</span></a>`;
function mount() {
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  setInterval(() => {
    const el = document.getElementById("pbanner"); if (!el) return;
    if (el.querySelector('a[href*="sasapad.fun"]') || el.classList.contains("sasak")) { el.className = "pbanner rbk in"; el.innerHTML = HTML; el.hidden = false; }
  }, 300);
}
if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount); else mount();
