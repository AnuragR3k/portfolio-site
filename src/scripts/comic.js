// Comic-book prototype: the visitor reads a 3D comic as they scroll.
// Camera moves smoothly; pop-outs, SFX and loops move in held poses ("on twos").
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

gsap.registerPlugin(ScrollTrigger);

// always open on the cover: neither the browser nor ScrollTrigger restores the last scroll spot on reload
ScrollTrigger.clearScrollMemory('manual');
if (!location.hash) window.scrollTo(0, 0);

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lenis = reduce ? null : new Lenis({ lerp: 0.085, wheelMultiplier: 0.9 });
if (lenis) {
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}

const $ = (s) => document.querySelector(s);
const root = document.documentElement;
const cam = $('#cam');
const P = 1400; // must match .cb-stage perspective

// ---------------------------------------------------------------- fit + camera maths
let s = 0.7;
function fit() {
  s = Math.min((innerWidth * 0.92) / 860, (innerHeight * 0.86) / 1040);
  $('#fit').style.setProperty('--fit', s.toFixed(4));
}
fit();
addEventListener('resize', fit);

// z that makes a w x h world box fill `fill` of the viewport
const zFor = (w, h, fill = 0.9) => {
  const A = Math.min((innerWidth * fill) / w, (innerHeight * fill) / h);
  return Math.min((P - (s * P) / A) / s, (P / s) * 0.8);
};

// focus points, relative to the book centre
const F = {
  cover: [400, 0],
  spread: [0, 0],
  left: [-400, 0],
  rTop: [400, -264],
  rBot: [400, 212],
};
const look = (k, extra = {}) => ({ x: -F[k][0], y: -F[k][1], ...extra });
const spreadView = (extra = {}) => look('spread', { z: () => zFor(1700, 1040, 0.94), rotationX: 8, rotationY: 0, rotationZ: 0, ...extra });

// ---------------------------------------------------------------- timeline
gsap.set('#cover', { z: 3, transformOrigin: '0% 50%' });
gsap.set('#leaf1', { z: 2, transformOrigin: '0% 50%' });
gsap.set('#phone', { rotation: -10 });
gsap.set('#sfx', { z: 150, rotation: -8, scale: 0 });
gsap.set('#bubble', { z: 120, rotation: -4, scale: 0, transformOrigin: '20% 100%' });
gsap.set('#cursor', { x: 96, y: -128 });
gsap.set('#click', { scale: 0, transformOrigin: '50% 100%' });
gsap.set('#stamp', { z: 90, rotation: -7, scale: 0 });
gsap.set('.cap', { z: 0 });

const clockEl = $('#clock');
const clk = { s: 0 };
const fmt = (t) => [t / 3600, (t / 60) % 60, t % 60].map((v) => String(Math.floor(v)).padStart(2, '0')).join(':');

// lift a page's pop-outs off the paper, or lay them back down
const lift = (sel, at) => {
  document.querySelectorAll(sel).forEach((n, i) => {
    tl.to(n, { z: +n.dataset.z, rotation: +n.dataset.r, duration: 0.45, ease: 'steps(4)' }, at + i * 0.09);
  });
};
const flatten = (sel, at) => tl.to(sel, { z: 0, rotation: 0, duration: 0.35, ease: 'steps(3)' }, at);
const capIn = (sel, at) => tl.to(sel, { opacity: 1, z: 70, duration: 0.3, ease: 'steps(3)' }, at);
const capOut = (sel, at) => tl.to(sel, { opacity: 0, z: 0, duration: 0.3 }, at);

const tl = gsap.timeline({ defaults: { ease: 'power2.inOut' } });
// cover
tl.fromTo(cam,
  look('cover', { y: -30, z: () => zFor(800, 1000, 0.6), rotationX: 34, rotationZ: -10, rotationY: 0 }),
  look('cover', { z: () => zFor(800, 1000, 0.9), rotationX: 0, rotationZ: 0, duration: 1.2 }), 0)
  .to('#hint', { autoAlpha: 0, duration: 0.3 }, 0.15)
  .to('#coverFig', { z: 120, duration: 0.9, ease: 'steps(6)' }, 0.3)
  .to('#figShadow', { opacity: 0.55, duration: 0.6, ease: 'steps(4)' }, 0.45)
  .to('#coverFig', { z: 0, duration: 0.35, ease: 'steps(3)' }, 1.7)
  .to('#figShadow', { opacity: 0, duration: 0.3 }, 1.7)
  .to('#cover', { rotationY: -180, duration: 1.4 }, 1.9)
  .to(cam, spreadView({ duration: 1.4 }), 1.9)
  .set('#cover', { z: 1 }, 3.35)
  // page 1: twelve hours a day
  .to(cam, look('left', { z: () => zFor(728, 928, 0.86), rotationX: 0, rotationY: 6, duration: 1.0 }), 3.7)
  .to('#gameFig', { z: 90, duration: 0.6, ease: 'steps(5)' }, 4.0)
  .to(clk, { s: 12 * 3600, duration: 1.3, ease: 'steps(40)', onUpdate: () => { clockEl.textContent = fmt(clk.s); } }, 4.0)
  .to('#cursor', { x: 0, y: 0, duration: 0.6, ease: 'steps(6)' }, 4.0)
  .to('#click', { scale: 1, duration: 0.2, ease: 'steps(2)' }, 4.65)
  .to('#bubble', { scale: 1, duration: 0.35, ease: 'steps(3)' }, 4.7);
capIn('.cap--game', 4.9);
// page 2: research
tl.to(cam, look('rTop', { z: () => zFor(728, 400, 0.8), rotationX: 0, rotationY: -3, duration: 1.0 }), 5.6);
lift('.pnl--research .pop2', 5.95);
capIn('.cap--research', 6.3);
// page 3: building
tl.to(cam, look('rBot', { z: () => zFor(728, 504, 0.82), rotationX: -2, rotationY: -2, duration: 1.0 }), 7.3);
lift('.pnl--build .pop2', 7.65);
capIn('.cap--build', 8.1);
// back to the spread, lay everything flat, turn the page
tl.to(cam, spreadView({ duration: 1.2 }), 9.0);
flatten('.pop2', 9.0);
tl.to('#gameFig', { z: 0, duration: 0.35, ease: 'steps(3)' }, 9.0)
  .to('#bubble', { scale: 0, duration: 0.3, ease: 'steps(2)' }, 9.0)
  .to('#click', { scale: 0, duration: 0.2, ease: 'steps(2)' }, 9.0);
capOut('.cap--game, .cap--research, .cap--build', 9.0);
tl.to('#leaf1', { rotationY: -180, duration: 1.4 }, 10.3)
  .set('#leaf1', { z: 2.5 }, 11.75)
  // page 4: the 2:47 alert
  .to(cam, look('left', { z: () => zFor(728, 928, 0.86), rotationX: 0, rotationY: 6, duration: 1.0 }), 12.0)
  .to('#phone', { z: 90, rotation: -14, duration: 0.6, ease: 'steps(4)' }, 12.4)
  .to('#sfx', { scale: 1, duration: 0.4, ease: 'steps(3)' }, 12.6);
capIn('.cap--phone', 12.7);
// page 5: the map
tl.to(cam, look('rTop', { z: () => zFor(728, 400, 0.8), rotationY: -3, duration: 1.0 }), 13.9);
capIn('.cap--map', 14.6);
// page 6: close-up
tl.to(cam, look('rBot', { z: () => zFor(728, 504, 0.82), rotationY: -2, rotationX: -2, duration: 1.0 }), 15.8)
  .fromTo('#closeFig', { z: 0, x: 40 }, { z: 110, x: 0, duration: 0.6, ease: 'steps(5)' }, 16.2);
capIn('.cap--close', 16.5);
// pull back
tl.to(cam, spreadView({ rotationX: 10, duration: 1.2 }), 17.7)
  .to('#stamp', { scale: 1, duration: 0.4, ease: 'steps(3)' }, 18.9)
  .to({}, { duration: 0.6 });

ScrollTrigger.create({
  trigger: '#cb',
  start: 'top top',
  end: () => '+=' + Math.round(tl.duration() * innerHeight * 0.9),
  pin: true,
  scrub: lenis ? 0.4 : 0.8,
  animation: tl,
  invalidateOnRefresh: true,
});

// ---------------------------------------------------------------- rabbit-hole spiral
{
  const sp = $('#spiral');
  const pts = [];
  for (let a = 0; a < Math.PI * 9; a += 0.08) { const r = 6 + a * 6.4; pts.push([560 + r * Math.cos(a), 205 + r * Math.sin(a) * 0.82]); }
  const d = 'M' + pts.map((q) => q.map((v) => v.toFixed(1)).join(' ')).join(' L');
  sp.innerHTML = `<path d="${d}" fill="none" stroke="#ec5b2c" stroke-width="6" transform="translate(6 5)"/><path d="${d}" fill="none" stroke="#1d1a1a" stroke-width="4"/>`;
}

// ---------------------------------------------------------------- print offset on fast scroll
let ca = 0;
gsap.ticker.add(() => {
  const v = lenis ? Math.abs(lenis.velocity) : 0;
  const next = ca + (Math.min(v * 0.5, 9) - ca) * 0.18;
  if (Math.abs(next - ca) > 0.02 || (next < 0.05 && ca !== 0)) {
    ca = next < 0.05 ? 0 : next;
    root.style.setProperty('--ca', ca.toFixed(2));
  }
});

// ---------------------------------------------------------------- network map
const NS = 'http://www.w3.org/2000/svg';
const svg = $('#map svg');
const N = [[70, 70], [210, 50], [360, 95], [520, 60], [655, 115], [110, 200], [265, 185], [440, 205], [610, 235], [380, 300], [540, 320], [670, 330]];
const E = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [1, 6], [2, 6], [2, 7], [3, 7], [4, 8], [5, 6], [6, 7], [7, 8], [6, 9], [7, 9], [9, 10], [7, 10], [10, 11], [8, 11]];
const ROUTE = [0, 1, 6, 7, 3, 4, 8, 11, 10, 9, 6, 5, 0];
const el = (tag, attrs, parent = svg) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent.appendChild(e);
  return e;
};
const gEdges = el('g', {});
for (const [a, b] of E) {
  el('line', { x1: N[a][0] + 5, y1: N[a][1] + 4, x2: N[b][0] + 5, y2: N[b][1] + 4, stroke: '#9bd655', 'stroke-width': 6 }, gEdges);
  el('line', { x1: N[a][0], y1: N[a][1], x2: N[b][0], y2: N[b][1], stroke: '#1d1a1a', 'stroke-width': 3 }, gEdges);
}
const trail = el('polyline', { points: '', fill: 'none', stroke: '#ec5b2c', 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-dasharray': '1 12' });
const tint = [], box = [];
N.forEach(([x, y], i) => {
  tint[i] = el('rect', { x: x - 22 + 6, y: y - 22 + 5, width: 44, height: 44, fill: '#9bd655' });
  box[i] = el('rect', { x: x - 22, y: y - 22, width: 44, height: 44, fill: 'none', stroke: '#1d1a1a', 'stroke-width': 4 });
  el('line', { x1: x - 12, y1: y - 6, x2: x + 12, y2: y - 6, stroke: '#1d1a1a', 'stroke-width': 3 });
  el('line', { x1: x - 12, y1: y + 4, x2: x + 4, y2: y + 4, stroke: '#1d1a1a', 'stroke-width': 3 });
});
for (const [i, t] of [[0, 'api'], [11, 'db']]) {
  const tx = el('text', { x: N[i][0], y: N[i][1] + 44, 'text-anchor': 'middle', 'font-family': 'Bangers, Impact, sans-serif', 'font-size': 21, 'letter-spacing': 1, fill: '#1d1a1a' });
  tx.textContent = t;
}
const dotGhost = el('circle', { r: 12, fill: '#ec5b2c' });
const dot = el('circle', { r: 11, fill: '#1d1a1a' });

let hop = 0, frame = 0, seen = [ROUTE[0]];
function mapStep() {
  const HOLD = 6;
  if (hop >= ROUTE.length - 1) {
    if (++frame > HOLD * 2) { hop = 0; frame = 0; seen = [ROUTE[0]]; tint.forEach((t) => t.setAttribute('fill', '#9bd655')); }
    return;
  }
  const a = N[ROUTE[hop]], b = N[ROUTE[hop + 1]];
  const t = Math.min(frame / (HOLD - 1), 1);
  const e = t * t * (3 - 2 * t);
  const x = a[0] + (b[0] - a[0]) * e, y = a[1] + (b[1] - a[1]) * e;
  dot.setAttribute('cx', x); dot.setAttribute('cy', y);
  dotGhost.setAttribute('cx', x + 5); dotGhost.setAttribute('cy', y - 4);
  trail.setAttribute('points', [...seen.map((i) => N[i]), [x, y]].map((p) => p.join(',')).join(' '));
  if (++frame >= HOLD) {
    frame = 0; hop++;
    seen.push(ROUTE[hop]);
    tint[ROUTE[hop]].setAttribute('fill', '#ec5b2c');
  }
}

// ---------------------------------------------------------------- buzz lines + line boil
const buzz = $('#buzz');
const buzzPaths = Array.from({ length: 6 }, () => el('path', { fill: 'none', stroke: '#1d1a1a', 'stroke-width': 7, 'stroke-linecap': 'round' }, buzz));
let tick = 0;
function buzzStep() {
  const on = tick % 3 !== 2;
  buzzPaths.forEach((p, i) => {
    const side = i < 3 ? -1 : 1, k = i % 3;
    const x = 364 + side * (215 + k * 34) + (Math.random() - 0.5) * 8;
    const y = 300 + k * 120 + (Math.random() - 0.5) * 14;
    const len = 70 - k * 12;
    p.setAttribute('d', `M ${x} ${y} q ${side * 16} ${len / 2} 0 ${len}`);
    p.style.opacity = on ? 1 : 0;
  });
}
const boil = [
  ['#phone', 3], ['#sfx', 4], ['#coverFig', 1.2], ['#closeFig', 1.5], ['.pnl--close .lyr--bg', 1.5], ['#cursor', 2], ['#gameFig', 1.5], ['#bubble', 2],
].map(([sel, amp]) => [document.querySelector(sel), amp]);
// the pop-out boxes shiver on twos too, like the character's lines
document.querySelectorAll('.pop2').forEach((node) => boil.push([node, 1.6]));
function boilStep() {
  for (const [node, amp] of boil) {
    if (!node) continue;
    node.style.translate = `${((Math.random() - 0.5) * amp).toFixed(1)}px ${((Math.random() - 0.5) * amp).toFixed(1)}px`;
  }
}

// 12 fps loop: everything drawn "on twos"
if (!reduce) {
  let id = 0;
  const run = () => { tick++; mapStep(); buzzStep(); if (tick % 2 === 0) boilStep(); };
  const start = () => { if (!id) id = setInterval(run, 1000 / 12); };
  const stop = () => { clearInterval(id); id = 0; };
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  start();
} else {
  mapStep(); buzzStep();
}

// ---------------------------------------------------------------- project cards: ask first, then open the repo on GitHub
{
  const dlg = $('#gh');
  if (dlg) {
    const title = $('#ghTitle'), desc = $('#ghDesc'), path = $('#ghPath'), go = $('#ghGo');
    let opener = null;
    document.querySelectorAll('.card--link').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // modified clicks open the link straight away
        e.preventDefault();
        opener = card;
        title.textContent = card.dataset.project;
        desc.textContent = card.dataset.desc || '';
        desc.hidden = !card.dataset.desc;
        go.href = card.href;
        path.textContent = card.href.replace(/^https:\/\//, '');
        lenis?.stop();
        dlg.showModal();
        if (!reduce) gsap.fromTo(dlg, { scale: 0.9, rotation: -3 }, { scale: 1, rotation: -1, duration: 0.25, ease: 'steps(3)' });
      });
    });
    go.addEventListener('click', () => dlg.close());
    $('#ghNo').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // click on the dimmed page
    dlg.addEventListener('close', () => { lenis?.start(); opener?.focus({ preventScroll: true }); });
  }
}

// ---------------------------------------------------------------- hover: the book leans toward the cursor
// It turns about the point the camera is looking at, so zoomed-in panels lean in place.
{
  const tiltEl = $('#tilt');
  const stage = $('#cb');
  const TILT = 5; // degrees with the cursor at the edge of the screen
  let tx = 0, ty = 0, cx = 0, cy = 0, lastKey = '';
  if (!reduce && tiltEl) {
    stage.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      tx = (e.clientX / innerWidth) * 2 - 1;
      ty = (e.clientY / innerHeight) * 2 - 1;
    });
    stage.addEventListener('pointerleave', () => { tx = 0; ty = 0; });
    gsap.ticker.add((time, dtMs) => {
      const k = 1 - Math.exp(-Math.min(dtMs, 50) / 1000 * 6);
      cx += (tx - cx) * k;
      cy += (ty - cy) * k;
      if (Math.abs(cx) < 0.0005 && Math.abs(cy) < 0.0005 && tx === 0 && ty === 0) { cx = 0; cy = 0; }
      const z = gsap.getProperty(cam, 'z');
      const key = `${cx.toFixed(4)}|${cy.toFixed(4)}|${Math.round(z)}`;
      if (key === lastKey) return;
      lastKey = key;
      tiltEl.style.transform = `translateZ(${z.toFixed(1)}px) rotateX(${(-cy * TILT).toFixed(2)}deg) rotateY(${(cx * TILT).toFixed(2)}deg) translateZ(${(-z).toFixed(1)}px)`;
      stage.style.setProperty('--sx', cx.toFixed(3));
      stage.style.setProperty('--sy', cy.toFixed(3));
      stage.style.setProperty('--so', Math.min(Math.hypot(cx, cy) * 0.16, 0.16).toFixed(3));
    });
  }
}
