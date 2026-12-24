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
  right: [400, 0],
  lTop: [-400, -264],
  lBot: [-400, 212],
};
const look = (k, extra = {}) => ({ x: -F[k][0], y: -F[k][1], ...extra });
const spreadView = (extra = {}) => look('spread', { z: () => zFor(1700, 1040, 0.94), rotationX: 8, rotationY: 0, rotationZ: 0, ...extra });

// ---------------------------------------------------------------- timeline
gsap.set('#cover', { z: 3, transformOrigin: '0% 50%' });
gsap.set('#leaf1', { z: 2, transformOrigin: '0% 50%' });
gsap.set('#leaf2', { z: 1.5, transformOrigin: '0% 50%' });
gsap.set('#leaf3', { z: 1, transformOrigin: '0% 50%' });
gsap.set('#leaf4', { z: 0.5, transformOrigin: '0% 50%' });
gsap.set('#fleetSfx', { z: 130, rotation: -8, scale: 0, transformOrigin: '100% 100%' });
gsap.set('#askSfx', { z: 140, rotation: -7, scale: 0, transformOrigin: '100% 0%' });
gsap.set('#sbBars', { '--grow': 0 });
gsap.set('#endFig', { y: 60, opacity: 0 });
gsap.set('#phone', { rotation: -10 });
gsap.set('#sfx', { z: 150, rotation: -8, scale: 0 });
gsap.set('#whirr', { z: 140, rotation: -6, scale: 0, transformOrigin: '0% 100%' });
gsap.set('#bubble', { z: 120, rotation: -4, scale: 0, transformOrigin: '20% 100%' });
gsap.set('#cursor', { x: 96, y: -128 });
gsap.set('#click', { scale: 0, transformOrigin: '50% 100%' });
gsap.set('#stamp', { z: 90, rotation: -7, scale: 0 });
gsap.set('.cap', { z: 0 });

const clockEl = $('#clock');
const clk = { s: 0 };
const fmt = (t) => [t / 3600, (t / 60) % 60, t % 60].map((v) => String(Math.floor(v)).padStart(2, '0')).join(':');

// training panel: a loss curve that draws itself, and an epoch counter
const lossLine = document.querySelector('#loss .loss__line');
const lossGhost = document.querySelector('#loss .loss__ghost');
const epochEl = $('#epoch');
const epoch = { e: 1 };
const lossLen = { v: 1 };
{
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const x = 34 + i * 7;
    const loss = 0.14 + 0.86 * Math.exp(-i / 8) + (rnd() - 0.5) * 0.12 * Math.exp(-i / 30);
    pts.push(`${x.toFixed(1)} ${(128 - loss * 112).toFixed(1)}`);
  }
  const d = 'M' + pts.join(' L');
  lossLine.setAttribute('d', d);
  lossGhost.setAttribute('d', d);
}
const LOSS_LEN = lossLine.getTotalLength();
[lossLine, lossGhost].forEach((p) => { p.style.strokeDasharray = LOSS_LEN; p.style.strokeDashoffset = LOSS_LEN; });
const drawLoss = () => { [lossLine, lossGhost].forEach((p) => { p.style.strokeDashoffset = (LOSS_LEN * lossLen.v).toFixed(1); }); };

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
  // page 4 (spread 2 left): training a small model at home
  .to(cam, look('left', { z: () => zFor(728, 928, 0.86), rotationX: 0, rotationY: 6, duration: 1.0 }), 12.0)
  .fromTo(lossLen, { v: 1 }, { v: 0, duration: 0.9, ease: 'steps(14)', onUpdate: drawLoss }, 12.3)
  .fromTo(epoch, { e: 1 }, { e: 20, duration: 0.9, ease: 'steps(19)', onUpdate: () => { epochEl.textContent = `epoch ${Math.round(epoch.e)}/20`; } }, 12.3)
  .to('#aiFig', { z: 90, duration: 0.6, ease: 'steps(5)' }, 12.4)
  .to('#whirr', { scale: 1, duration: 0.35, ease: 'steps(3)' }, 12.7);
lift('.pnl--model .pop2', 12.35);
capIn('.cap--model', 12.9);
// page 5 (spread 2 right): the 2:47 alert
tl.to(cam, look('right', { z: () => zFor(728, 928, 0.86), rotationX: 0, rotationY: -6, duration: 1.0 }), 13.9)
  .to('#phone', { z: 90, rotation: -14, duration: 0.6, ease: 'steps(4)' }, 14.3)
  .to('#sfx', { scale: 1, duration: 0.4, ease: 'steps(3)' }, 14.5);
capIn('.cap--phone', 14.6);
// back to the spread, lay everything flat, turn the page
tl.to(cam, spreadView({ duration: 1.2 }), 15.6);
flatten('.pnl--model .pop2', 15.6);
tl.to('#aiFig', { z: 0, duration: 0.35, ease: 'steps(3)' }, 15.6)
  .to('#phone', { z: 0, rotation: -10, duration: 0.35, ease: 'steps(3)' }, 15.6)
  .to('#whirr, #sfx', { scale: 0, duration: 0.3, ease: 'steps(2)' }, 15.6);
capOut('.cap--model, .cap--phone', 15.6);
tl.set('#leaf2', { z: 3.5 }, 16.85)
  .to('#leaf2', { rotationY: -180, duration: 1.4 }, 16.9)
  // page 6 (spread 3 left): the map
  .to(cam, look('left', { z: () => zFor(728, 928, 0.86), rotationX: 0, rotationY: 6, duration: 1.0 }), 18.6);
capIn('.cap--map', 19.3);
// page 7 (spread 3 right): close-up
tl.to(cam, look('right', { z: () => zFor(728, 928, 0.86), rotationX: 0, rotationY: -6, duration: 1.0 }), 20.5)
  .fromTo('#closeFig', { z: 0, x: 40 }, { z: 110, x: 0, duration: 0.6, ease: 'steps(5)' }, 20.9);
capIn('.cap--close', 21.2);
// back to the spread, lay everything flat, turn the page
tl.to(cam, spreadView({ duration: 1.2 }), 22.4)
  .to('#closeFig', { z: 0, duration: 0.35, ease: 'steps(3)' }, 22.4);
capOut('.cap--map, .cap--close', 22.4);
tl.set('#leaf3', { z: 4.5 }, 23.65)
  .to('#leaf3', { rotationY: -180, duration: 1.4 }, 23.7)
  // page 8 (spread 4 left): what can your coding agent load?
  .to(cam, look('left', { z: () => zFor(728, 928, 0.86), rotationX: 0, rotationY: 6, duration: 1.0 }), 25.4)
  .to('#askSfx', { scale: 1, duration: 0.35, ease: 'steps(3)' }, 26.3);
lift('.pnl--ask .pop2', 25.8);
capIn('.cap--ask', 26.4);
// page 9 (spread 4 right): Seesby, the answer to it
tl.to(cam, look('right', { z: () => zFor(728, 928, 0.86), rotationX: 0, rotationY: -6, duration: 1.0 }), 27.6)
  .fromTo('#eyesFig', { x: 60 }, { x: 0, duration: 0.8, ease: 'steps(7)' }, 27.7)
  .fromTo('#sbSpark', { rotation: -90, scale: 0 }, { rotation: 0, scale: 1, transformOrigin: '50% 50%', duration: 0.5, ease: 'steps(5)' }, 28.0)
  .to('#sbBars', { '--grow': 1, duration: 0.6, ease: 'steps(7)' }, 28.3);
lift('.pnl--seesby .pop2', 28.1);
capIn('.cap--seesby', 28.6);
// hold on the whole Seesby spread, question left and answer right, then lay it flat and turn the page
tl.to(cam, spreadView({ duration: 1.2 }), 30.0);
flatten('.pnl--ask .pop2, .pnl--seesby .pop2', 32.0);
tl.to('#askSfx', { scale: 0, duration: 0.3, ease: 'steps(2)' }, 32.0);
capOut('.cap--ask, .cap--seesby', 32.0);
tl.set('#leaf4', { z: 5.5 }, 32.45)
  .to('#leaf4', { rotationY: -180, duration: 1.4 }, 32.5)
  // page 10 (spread 5 left): the Seesby scan
  .to(cam, look('left', { z: () => zFor(728, 928, 0.86), rotationX: 0, rotationY: 6, duration: 1.0 }), 34.2);
lift('.pnl--fleet .pop2', 34.6);
// the scan catches the risky robots one by one
const caught = { n: 0 };
const riskyBots = document.querySelectorAll('.bot--risky');
tl.to(caught, { n: riskyBots.length, duration: 0.9, ease: `steps(${riskyBots.length})`, onUpdate: () => riskyBots.forEach((b, i) => b.classList.toggle('is-caught', i < Math.round(caught.n))) }, 34.8)
  .to('#fleetSfx', { scale: 1, duration: 0.35, ease: 'steps(3)' }, 35.6);
capIn('.cap--fleet', 35.3);
// page 11 (spread 5 right): next issue
tl.to(cam, look('right', { z: () => zFor(728, 928, 0.86), rotationX: 0, rotationY: -6, duration: 1.0 }), 36.9)
  .to('#endFig', { y: 0, opacity: 1, z: 60, duration: 0.6, ease: 'steps(5)' }, 37.2);
lift('.pnl--end .pop2', 37.25);
capIn('.cap--end', 37.6);
// pull back
tl.to(cam, spreadView({ rotationX: 10, duration: 1.2 }), 38.7)
  .to('#stamp', { scale: 1, duration: 0.4, ease: 'steps(3)' }, 39.7)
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
const N = [[70, 141], [210, 95], [360, 198], [520, 118], [655, 244], [110, 440], [265, 406], [440, 452], [610, 520], [380, 670], [540, 716], [670, 739]];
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
const R = 32; // half a box
N.forEach(([x, y], i) => {
  tint[i] = el('rect', { x: x - R + 7, y: y - R + 6, width: R * 2, height: R * 2, fill: '#9bd655' });
  box[i] = el('rect', { x: x - R, y: y - R, width: R * 2, height: R * 2, fill: 'none', stroke: '#1d1a1a', 'stroke-width': 5 });
  el('line', { x1: x - 18, y1: y - 8, x2: x + 18, y2: y - 8, stroke: '#1d1a1a', 'stroke-width': 4 });
  el('line', { x1: x - 18, y1: y + 6, x2: x + 6, y2: y + 6, stroke: '#1d1a1a', 'stroke-width': 4 });
});
for (const [i, t] of [[0, 'api'], [11, 'db']]) {
  const tx = el('text', { x: N[i][0], y: N[i][1] + R + 32, 'text-anchor': 'middle', 'font-family': 'Bangers, Impact, sans-serif', 'font-size': 30, 'letter-spacing': 1, fill: '#1d1a1a' });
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
  ['#phone', 3], ['#sfx', 4], ['#whirr', 3], ['#aiFig', 1.5], ['#endFig', 1.2], ['#eyesFig', 1.5], ['#askSfx', 3], ['#sbSpark', 2], ['#fleetSfx', 3], ['#coverFig', 1.2], ['#closeFig', 1.5], ['.pnl--close .lyr--bg', 1.5], ['#cursor', 2], ['#gameFig', 1.5], ['#bubble', 2],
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

// ---------------------------------------------------------------- the comic store behind the book
// The wall and the counter sit at different depths: they slide a little against the cursor and the
// camera's pan, and lean in when the camera dives into a page. Smooth, small moves only.
{
  const wall = $('#storeWall'), front = $('#storeFront'), links = $('#storeLinks'), stage = $('#cb');
  // the counter signs are only clickable while the closed cover is showing; after that the open book covers them
  if (links) gsap.ticker.add(() => links.classList.toggle('is-off', tl.time() > 1.85));
  if (!reduce && wall && front) {
    let tx = 0, ty = 0, mx = 0, my = 0, last = '';
    stage.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      tx = (e.clientX / innerWidth) * 2 - 1;
      ty = (e.clientY / innerHeight) * 2 - 1;
    });
    stage.addEventListener('pointerleave', () => { tx = 0; ty = 0; });
    gsap.ticker.add((time, dtMs) => {
      const k = 1 - Math.exp(-Math.min(dtMs, 50) / 1000 * 4);
      mx += (tx - mx) * k;
      my += (ty - my) * k;
      const zNear = zFor(728, 928, 0.86), zFar = zFor(1700, 1040, 0.94);
      const dive = Math.min(Math.max((gsap.getProperty(cam, 'z') - zFar) / (zNear - zFar), 0), 1);
      const px = gsap.getProperty(cam, 'x') / 400; // -1 (right page) .. 1 (left page)
      const key = `${mx.toFixed(3)}|${my.toFixed(3)}|${dive.toFixed(3)}|${px.toFixed(3)}`;
      if (key === last) return;
      last = key;
      wall.style.transform = `translate3d(${(-mx * 10 + px * 10).toFixed(1)}px, ${(-my * 6).toFixed(1)}px, 0) scale(${(1 + dive * 0.035).toFixed(4)})`;
      front.style.transform = `translate3d(${(-mx * 24 + px * 26).toFixed(1)}px, ${(-my * 10 + dive * 46).toFixed(1)}px, 0) scale(${(1 + dive * 0.07).toFixed(4)})`;
      if (links) links.style.transform = front.style.transform;
    });
  }
}

// ---------------------------------------------------------------- temporary loading screen
// Counts the comic's images and fonts as they arrive, fills the bar on twos, then wipes away to the cover.
{
  const box = $('#loader');
  if (box) {
    const fill = $('#loaderFill'), pct = $('#loaderPct'), dots = box.querySelectorAll('.loader__dots i');
    root.style.overflow = 'hidden';
    lenis?.stop();
    const bgs = ['/comic/store-wall.webp', '/comic/store-front.webp', '/comic/page.webp', '/comic/wear-cover.webp', '/comic/wear-game.webp', '/comic/wear-leaf.webp', '/comic/wear-phone.webp', '/comic/wear-right.webp', '/comic/wear-call.webp', '/comic/wear-map.webp', '/comic/wear-ask.webp', '/comic/wear-seesby.webp', '/comic/wear-focus.webp', '/comic/wear-fleet.webp'];
    const jobs = [
      ...[...document.querySelectorAll('.cb img')].map((img) => (img.complete ? Promise.resolve() : new Promise((ok) => { img.addEventListener('load', ok, { once: true }); img.addEventListener('error', ok, { once: true }); }))),
      ...bgs.map((src) => new Promise((ok) => { const im = new Image(); im.onload = im.onerror = ok; im.src = src; })),
      document.fonts ? document.fonts.ready : Promise.resolve(),
    ];
    let done = 0, shown = 0, tick = 0, finished = false;
    jobs.forEach((j) => j.then(() => { done++; }));
    const started = performance.now();
    const MIN_MS = 900, MAX_MS = 12000; // always show briefly; never block the page for long
    const step = () => {
      const target = Math.min(done / jobs.length, (performance.now() - started) / MIN_MS);
      shown = Math.min(1, Math.max(shown, Math.min(target, shown + 0.12)));
      fill.style.width = (shown * 100).toFixed(1) + '%';
      pct.textContent = Math.round(shown * 100) + '%';
      tick++;
      dots.forEach((d, i) => d.classList.toggle('on', i < (Math.floor(tick / 3) % 4)));
      if (!finished && (shown >= 1 || performance.now() - started > MAX_MS)) finish();
    };
    const id = setInterval(step, 1000 / 12);
    const finish = () => {
      finished = true;
      clearInterval(id);
      fill.style.width = '100%'; pct.textContent = '100%';
      box.classList.add('is-done');
      const unlock = () => { box.remove(); root.style.overflow = ''; lenis?.start(); ScrollTrigger.refresh(); };
      if (reduce) { unlock(); return; }
      gsap.timeline({ delay: 0.25, onComplete: unlock })
        .to(box, { clipPath: 'inset(0% 0% 100% 0%)', duration: 0.45, ease: 'steps(5)' });
    };
    step();
  }
}
