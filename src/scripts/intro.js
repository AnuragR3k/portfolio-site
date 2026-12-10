// RESPAWN intro: one scene per story beat, each wiping in over the last.
// Colour lives inside each scene (no full-screen flashes). Held at 12 fps ("on twos").
import { gsap } from 'gsap';

export function playIntro({ onDone }) {
  const root = document.getElementById('intro');
  if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) { root?.remove(); onDone(); return; }

  drawArt(root);
  const q = (s) => root.querySelector(s);
  const tl = gsap.timeline({ paused: true });
  const C = { ink: '#1d1a1a', lime: '#9bd655', orange: '#ec5b2c', paper: '#efeec2', mint: '#d9ec9a' };

  // wipe a scene in over the previous one, then hide the previous one
  const WIPE = 0.4;
  const from = { left: 'inset(0% 100% 0% 0%)', bottom: 'inset(100% 0% 0% 0%)' };
  let prev = null, z = 1;
  const scene = (id, at, colour, dir = 'left') => {
    const el = q('#' + id);
    el.style.background = colour;
    tl.set(el, { autoAlpha: 1, zIndex: ++z, clipPath: prev ? from[dir] : 'inset(0% 0% 0% 0%)' }, at);
    if (prev) {
      tl.to(el, { clipPath: 'inset(0% 0% 0% 0%)', duration: WIPE, ease: 'steps(5)' }, at);
      tl.set(prev, { autoAlpha: 0 }, at + WIPE + 0.01);
    }
    prev = el;
  };

  // 1. eyes, slow pan
  let t = 0;
  scene('i-face', t, C.ink);
  tl.fromTo('#i-face img', { x: '3vw' }, { x: '-3vw', duration: 1.7, ease: 'none' }, t);

  // 2. the gamer, headset on
  t += 1.3;
  scene('i-game', t, C.orange);
  tl.fromTo('#i-game img', { yPercent: 30 }, { yPercent: 0, duration: 0.5, ease: 'steps(5)' }, t + 0.1);

  // 3. traffic graph, crosshair locks on a spike
  t += 1.3;
  scene('i-wave', t, C.ink, 'bottom');
  tl.fromTo('#i-wave .trace', { x: '0vw' }, { x: '-45vw', duration: 1.7, ease: 'none' }, t)
    .fromTo('#i-wave .lock', { scale: 1.8, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.3, ease: 'steps(3)' }, t + 0.6);

  // 4. down the rabbit hole
  t += 1.3;
  scene('i-spiral', t, C.paper);
  tl.fromTo('#i-spiral .hole', { rotation: 0, scale: 0.8 }, { rotation: 120, scale: 1.25, duration: 1.6, ease: 'none' }, t);

  // 5. building things
  t += 1.2;
  scene('i-wire', t, C.mint, 'bottom');
  tl.fromTo('#i-wire .iw', { scale: 0, rotation: (i) => [-10, 8, 6, -8, 10][i] }, { scale: 1, rotation: (i) => [-4, 3, 2, -3, 6][i], duration: 0.2, stagger: 0.12, ease: 'steps(3)' }, t + 0.15);

  // 6. three print plates slide into register, then the real drawing
  t += 1.3;
  scene('i-plates', t, C.paper);
  tl.fromTo('#i-plates .pl', { x: (i) => ['-22vw', '22vw', '0vw'][i], y: (i) => ['2vh', '-2vh', '14vh'][i] },
    { x: (i) => ['-1vw', '0.8vw', '0vw'][i], y: (i) => ['0.5vh', '-0.4vh', '0vh'][i], duration: 1.0, ease: 'steps(7)' }, t + 0.15)
    .fromTo('#i-plates .real', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2, ease: 'steps(2)' }, t + 1.25);

  // 7. issue no.01, then fade into the book
  t += 1.7;
  scene('i-final', t, C.lime, 'bottom');
  tl.fromTo('#i-final img', { yPercent: 20 }, { yPercent: 0, duration: 0.4, ease: 'steps(5)' }, t + 0.1)
    .fromTo('#i-final .sub', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2, ease: 'steps(2)' }, t + 0.5)
    .to(root, { autoAlpha: 0, duration: 0.4 }, t + 1.5);

  // run it at 12 fps
  const end = tl.duration();
  let id = 0, t0 = 0, done = false;
  const finish = () => {
    if (done) return; done = true;
    clearInterval(id);
    root.remove();
    onDone();
  };
  const start = () => {
    if (done) return;
    t0 = performance.now();
    id = setInterval(() => {
      const s = (performance.now() - t0) / 1000;
      tl.time(Math.min(s, end));
      if (s >= end) finish();
    }, 1000 / 12);
  };
  tl.time(0);
  const imgs = [...root.querySelectorAll('img')].map((i) => i.decode().catch(() => {}));
  Promise.race([Promise.all([document.fonts.ready, ...imgs]), new Promise((r) => setTimeout(r, 2500))]).then(start);
  q('#iSkip').addEventListener('click', finish);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') finish(); }, { once: true });
  window.__intro = { end, seek: (s) => { clearInterval(id); id = 0; tl.time(s); }, finish };
}

// line art for the wave and spiral scenes
function drawArt(root) {
  {
    const svgT = root.querySelector('#i-wave .trace svg');
    if (svgT) {
      let grid = '';
      for (let x = 0; x <= 2600; x += 100) grid += `<path d="M${x} 0V900" stroke="#2f9a48" stroke-opacity=".45" stroke-width="2"/>`;
      for (let y = 0; y <= 900; y += 100) grid += `<path d="M0 ${y}H2600" stroke="#2f9a48" stroke-opacity=".45" stroke-width="2"/>`;
      const pts = [];
      let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let x = 0; x <= 2600; x += 26) {
        const spike = Math.abs(x - 1330) < 30 ? -330 : (rnd() < 0.12 ? -(80 + rnd() * 160) : (rnd() - 0.5) * 50);
        pts.push(`${x},${430 + spike}`);
      }
      svgT.innerHTML = grid + `<polyline points="${pts.join(' ')}" fill="none" stroke="#ec5b2c" stroke-width="8" transform="translate(8 6)"/><polyline points="${pts.join(' ')}" fill="none" stroke="#9bd655" stroke-width="7"/>`;
    }
  }

  {
    const hole = root.querySelector('#i-spiral .hole');
    if (hole) {
      const pts = [];
      for (let a = 0; a < Math.PI * 12; a += 0.06) { const r = 4 + a * 7.4; pts.push(`${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`); }
      const d = 'M' + pts.join(' L');
      hole.innerHTML = `<path d="${d}" fill="none" stroke="#ec5b2c" stroke-width="9" transform="translate(7 6)"/><path d="${d}" fill="none" stroke="#1d1a1a" stroke-width="7"/>`;
    }
  }
}
