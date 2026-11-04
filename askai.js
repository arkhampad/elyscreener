// Ask AI mascot behaviour: eyes look around / follow the finger, and every few seconds it does
// something (wave, hop, nod, happy eyes, surprised eyes). Works for any number of .aai elements.
export function mountMascot(el, { follow = true } = {}) {
  el.innerHTML = `<div class="shadow"></div><div class="rig">
    <img class="lay" src="/assets/aai/body.webp" alt="" draggable="false">
    <img class="lay hl" src="/assets/aai/handL.webp" alt="" draggable="false">
    <img class="lay hr" src="/assets/aai/handR.webp" alt="" draggable="false">
    <div class="head"><img class="lay" src="/assets/aai/head.webp" alt="" draggable="false">
      <div class="rays"></div><div class="bulb"></div>
      <div class="eyes"><i class="eye l"></i><i class="eye r"></i></div></div><div class="dots"><i></i><i></i><i></i></div></div>`;
  const eyes = el.querySelector(".eyes");
  const look = (x, y) => (eyes.style.transform = `translate(${x * 5.2}%, ${y * 3.6}%)`);
  let lastPointer = 0;
  const spots = [[0, 0], [-1, -0.4], [1, -0.6], [0.8, 0.7], [-0.8, 0.6], [0, -1], [1, 0], [-1, 0.2]];
  setInterval(() => { if (Date.now() - lastPointer < 2500) return; const [x, y] = spots[(Math.random() * spots.length) | 0]; look(x, y); }, 1300);
  if (follow) addEventListener("pointermove", (e) => {
    const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height * 0.4;
    const dx = e.clientX - cx, dy = e.clientY - cy, d = Math.hypot(dx, dy) || 1;
    lastPointer = Date.now(); look(Math.max(-1, Math.min(1, dx / Math.max(d, 160))), Math.max(-1, Math.min(1, dy / Math.max(d, 160))));
  }, { passive: true });
  const acts = ["wave", "think", "hop", "happy", "nod", "think", "wow", "wave", "happy"];
  const dur = { wave: 2300, hop: 1350, happy: 1600, nod: 1900, wow: 1400, think: 3050 };
  let i = 0;
  el._act = (a) => act(a);
  const act = (a) => { el.classList.add(a); setTimeout(() => el.classList.remove(a), dur[a]); };
  setTimeout(function tick() { if (!document.hidden) act(acts[i++ % acts.length]); setTimeout(tick, 3200 + Math.random() * 1800); }, 1500);
  return { act };
}
