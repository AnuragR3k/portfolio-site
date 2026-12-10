import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { initInk } from './ink.js';
import { initComic, SEQ, PARTS, PANEL, PANELS } from './sequence.js';

// Centre of his chest in the landing cut-out, as a share of its width
const CUT_CX = 254 / 462;

gsap.registerPlugin(ScrollTrigger);

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const bgState = { level: 0, paused: false };
const inkState = { level: 1, paused: false };
initInk(document.getElementById('bg'), 0, bgState);
initInk(document.getElementById('ink'), 1, inkState);
const comic = initComic(document.getElementById('comic'));
// one ink wipe per panel change: dark rises over the old panel, then the
// white ink floods back over it (0 = hidden, 1 = covering the screen)
const wipes = PANELS.map(() => ({ dark: 0, light: 0 }));
initInk(document.getElementById('wipe'), 2, {
  current: () => wipes.find((w) => w.dark > 0.001 && w.light < 0.999),
});
const cs = comic.state;
const char = document.querySelector('.char');

// The load animation and the scroll each own one part of the ink level.
// intro: 1 -> 0 (bank swells up on load). scroll: 0 -> -2.6 (ink floods the screen).
const lvl = { intro: 1, scroll: 0 };
const sync = () => { inkState.level = Math.min(1, lvl.intro + lvl.scroll); };
sync();

const parts = '.title > span > span';
gsap.set(parts, { yPercent: 110 });
gsap.set(['.bar', '.hint'], { autoAlpha: 0 });
gsap.set(char, { yPercent: 25, autoAlpha: 0 });
gsap.set('.panel--inset', { autoAlpha: 0, y: 40 });
gsap.set('.cap', { autoAlpha: 0 });
gsap.set('.cap span', { autoAlpha: 0, y: 8 });
document.documentElement.style.overflow = 'hidden';
window.scrollTo(0, 0);

document.fonts.load('1em "Charles Rosie"').finally(() => {
  const d = (s) => (reduce ? 0 : s);
  gsap.timeline({
    defaults: { ease: 'expo.out' },
    onComplete: () => { document.documentElement.style.overflow = ''; setupScroll(); },
  })
    .to(lvl, { intro: 0, duration: d(2.2), ease: 'power3.out', onUpdate: sync }, 0)
    .to(char, { yPercent: 0, autoAlpha: 1, duration: d(1.6) }, 0.4)
    .to(parts, { yPercent: 0, duration: d(1.3), stagger: 0.12 }, 0.35)
    .to(['.bar', '.hint'], { autoAlpha: 1, duration: d(0.8) }, 0.9);
});

// Transform that puts the landing cut-out exactly over the figure the comic
// canvas draws when he stands on the page, so the hand-over is invisible.
function matchStand() {
  const b = comic.standBox();
  const baseH = char.offsetHeight;
  const scale = b.h / baseH;
  const centre = char.offsetLeft + char.offsetWidth / 2;
  return {
    scale,
    x: b.cx - centre - char.offsetWidth * (CUT_CX - 0.5) * scale,
    y: b.bottom - (char.offsetTop + baseH),
  };
}

function setupScroll() {
  const draw = () => comic.render();
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none', onUpdate: draw } });

  // 1. title leaves, the white ink rises and floods the screen while he
  //    grows to full height in the middle of the page
  tl.to(parts, { yPercent: -110, stagger: 0.04, duration: 0.5, ease: 'power2.in' }, 0)
    .to('.hint', { autoAlpha: 0, duration: 0.2 }, 0)
    .to(char, {
      scale: () => matchStand().scale,
      x: () => matchStand().x,
      y: () => matchStand().y,
      duration: 1.1,
      ease: 'power2.inOut',
    }, 0)
    .to(lvl, { scroll: -2.6, duration: 1, ease: 'power2.in', onUpdate: sync }, 0)
    .set('.page', { autoAlpha: 1 }, 0.98)
    .to(char, { autoAlpha: 0, duration: 0.15 }, 1.15)
    // 2. he stands still on the blank page: yawns, rubs his eye, smirks
    .to(cs, { fig: PARTS.idleEnd, duration: 1.8 }, 1.3)
    .to('.cap--one', { autoAlpha: 1, duration: 0.15 }, 1.3)
    .to('.cap--one span', { autoAlpha: 1, y: 0, stagger: 0.12, duration: 0.25 }, 1.35)
    .to('.panel--face', { autoAlpha: 1, y: 0, duration: 0.35, ease: 'power3.out' }, 2.0)
    .to('.panel--face', { yPercent: -10, duration: 1.6 }, 2.0)
    .to(['.cap--one', '.panel--face'], { autoAlpha: 0, duration: 0.25 }, 3.35)
    // 3. a comic panel draws itself behind him, then keeps swaying a little
    .to(cs, { border: 1, duration: 0.6, ease: 'power2.inOut' }, 3.1)
    .to(cs, { drift: 1, duration: 5.2 }, 3.1)
    // 4. he walks into the panel, to his spot in the room
    .to(cs, { glide: 1, duration: 0.9, ease: 'power1.inOut' }, 3.6)
    .to(cs, { figAlpha: 0, duration: 0.12 }, 4.5)
    .to(cs, { roomAlpha: 1, duration: 0.12 }, 4.5)
    // 5. the room sketches itself in around him
    .to(cs, { room: PARTS.roomStart, duration: 1.0 }, 4.62)
    // 6. walks to the desk, sits, types
    .to(cs, { room: SEQ.count - 1, duration: 2.3 }, 5.62)
    .to('.panel--hands', { autoAlpha: 1, y: 0, duration: 0.35, ease: 'power3.out' }, 7.0)
    .to('.panel--hands', { yPercent: -10, duration: 1.3 }, 7.0)
    .to('.cap--two', { autoAlpha: 1, duration: 0.15 }, 7.15)
    .to('.cap--two span', { autoAlpha: 1, y: 0, stagger: 0.12, duration: 0.25 }, 7.2);

  // 7. later panels: charcoal ink clouds rise over the last panel, white ink
  //    floods back like on the landing, then the next outline draws itself,
  //    the drawing sketches in and the clip plays as you scroll
  // wipe timings in timeline units (one unit is about one screen of scroll)
  const DARK = 0.75, GAP = 0.08, LIGHT = 0.92;
  const WIPE = DARK + GAP + LIGHT;
  let T = 8.1;
  PANELS.forEach((p, k) => {
    const s = cs.panels[k];
    const w = wipes[k];
    tl.to(w, { dark: 1, duration: DARK, ease: 'power1.in' }, T)
      .to(w, { light: 1, duration: LIGHT, ease: 'power1.inOut' }, T + DARK + GAP);
    // the old panel goes away while it is hidden under the dark ink
    if (k === 0) {
      tl.to(cs, { out: 1, duration: 0.01 }, T + DARK)
        .to(['.panel--hands', '.cap--two'], { autoAlpha: 0, duration: 0.3 }, T + DARK * 0.55);
    } else {
      const prev = PANELS[k - 1].id;
      tl.to(cs.panels[k - 1], { out: 1, duration: 0.01 }, T + DARK)
        .to([`.inset-${prev}`, `.cap-${prev}`], { autoAlpha: 0, duration: 0.3 }, T + DARK * 0.55);
    }
    const U = T + WIPE;
    tl.to(s, { drift: 1, duration: 3.2 }, U)
      .to(s, { border: 1, duration: 0.5, ease: 'power2.inOut' }, U + 0.15)
      .to(s, { show: 1, duration: 0.01 }, U + 0.55)
      .to(s, { frame: PANEL.reveal - 1, duration: 0.5 }, U + 0.55)
      .to(s, { frame: PANEL.count - 1, duration: 1.6 }, U + 1.05)
      .to(`.inset-${p.id}`, { autoAlpha: 1, y: 0, duration: 0.35, ease: 'power3.out' }, U + 0.9)
      .to(`.inset-${p.id}`, { yPercent: -10, duration: 1.6 }, U + 0.9)
      .to(`.cap-${p.id}`, { autoAlpha: 1, duration: 0.15 }, U + 1.0)
      .to(`.cap-${p.id} span`, { autoAlpha: 1, y: 0, stagger: 0.12, duration: 0.25 }, U + 1.05);
    T += 2.7 + WIPE;
  });
  tl.to({}, { duration: 0.5 });

  // about one screen of scrolling per unit of timeline
  ScrollTrigger.create({
    animation: tl,
    trigger: '#hero',
    start: 'top top',
    end: `+=${Math.round(tl.duration() * 100)}%`,
    pin: true,
    scrub: 0.6,
    invalidateOnRefresh: true,
  });

  tl.eventCallback('onUpdate', () => {
    const t = tl.time();
    // once the page covers everything, stop drawing the ink layers
    bgState.paused = inkState.paused = t > 1.35;
    // the top bar goes back to its light look while dark ink covers the page
    const dark = wipes.some((w) => w.dark > 0.85 && w.light < 0.7);
    document.body.classList.toggle('on-paper', t > 1.0 && !dark);
  });
}
