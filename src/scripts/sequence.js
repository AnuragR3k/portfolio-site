// The comic page, drawn on one canvas so he can stand in front of the panel,
// step into it, and so later panels can draw themselves in one after another.
//
// Main scene frames in /media/seq (0-based index):
//   0-26   him alone, standing (idle expressions). Transparent background,
//          cropped to a FIG.w x FIG.h box (scaled down for lg/sm).
//   27-43  the room drawing itself in around him (1280x720).
//   44-92  he walks to the desk, sits and types (1280x720).
// Later panels in /media/panels/<id>: 1-10 sketch-in, 11-58 the clip (1280x720).
export const SEQ = { count: 93, w: 1280, h: 720 };
export const PARTS = { idleEnd: 26, revealStart: 27, roomStart: 44 };
export const PANEL = { count: 58, reveal: 10 };
// id, and where he is in the frame (x, 1280 px space) at the start and end,
// kept in view on portrait screens
export const PANELS = [
  { id: 'logs', focus: [300, 640] },
  { id: 'hunt', focus: [600, 620] },
  { id: 'build', focus: [520, 560] },
  { id: 'fix', focus: [800, 760] },
];

// His figure in the idle frames (px of the 479x1238 source crop):
// top of hair, soles of shoes, centre of his chest.
export const FIG = { w: 479, h: 1238, top: 18, bottom: 1228, cx: 284.5 };
// The same, in the first room frame (px of the 1280x720 frame).
export const DESK = { top: 57, bottom: 695, cx: 391 };

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const smooth = (t) => t * t * (3 - 2 * t);
const pad = (n) => String(n).padStart(2, '0');

// Horizontal point of a main-scene room frame to keep in view on narrow screens.
function focus(i) {
  if (i <= PARTS.roomStart) return DESK.cx;
  return lerp(DESK.cx, 600, smooth(clamp01((i - PARTS.roomStart) / (SEQ.count - 1 - PARTS.roomStart))));
}

export function initComic(canvas) {
  // fill the page even if the stylesheet is late or stale
  Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block' });
  const ctx = canvas.getContext('2d');
  const size = window.innerWidth > 900 ? 'lg' : 'sm';
  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; draw(); });
  };

  // Load in story order, a few at a time, so the first scene is ready first.
  const queue = [];
  let active = 0;
  const pump = () => {
    while (active < 6 && queue.length) {
      const [img, src] = queue.shift();
      active++;
      img.onload = img.onerror = () => { active--; schedule(); pump(); };
      img.src = src;
    }
  };
  const make = (src) => { const img = new Image(); img.decoding = 'async'; queue.push([img, src]); return img; };
  const frames = Array.from({ length: SEQ.count }, (_, i) => make(`/media/seq/${size}-${pad(i + 1)}.webp`));
  const panelFrames = PANELS.map((p) => Array.from({ length: PANEL.count }, (_, i) => make(`/media/panels/${p.id}/${size}-${pad(i + 1)}.webp`)));
  pump();

  // Everything the scroll timeline animates.
  const state = {
    fig: 0, // idle frame (0-26)
    figAlpha: 1,
    glide: 0, // 0 = standing on the page, 1 = at his spot inside the panel
    room: PARTS.revealStart, // room frame (27-92)
    roomAlpha: 0,
    border: 0, // how much of the panel outline is drawn (0-1)
    drift: 0, // slow sway of the panel's corners (0-1)
    out: 0, // 0-1: the main panel slides up and away
    panels: PANELS.map(() => ({ frame: 0, show: 0, border: 0, drift: 0, out: 0 })),
  };

  let W = 0, H = 0, dpr = 1, L = null;

  // Frame placement: covers the panel with a little spare all round (so the
  // swaying outline never shows an edge), keeps feet clear of the bottom
  // border, and keeps the focus point fx in view on portrait screens.
  function fit(p, fx) {
    const s = Math.max((p.w * 1.06) / SEQ.w, (p.h * 1.06) / SEQ.h);
    const w = SEQ.w * s, h = SEQ.h * s;
    const bx = p.x - p.w * 0.03, bw = p.w * 1.06;
    const x = bx + Math.min(0, Math.max(bw - w, bw / 2 - fx * s));
    const y = p.y + p.h * 0.985 - h;
    return { x, y, w, h, s };
  }

  function layout() {
    const portrait = W / H < 1;
    let pw, ph, pcy;
    if (portrait) { pw = W * 0.9; ph = Math.min(H * 0.6, pw * 1.4); pcy = H * 0.5; }
    else { pw = Math.min(W * 0.84, H * 0.8 * 16 / 9); ph = pw * 9 / 16; pcy = H * 0.53; }
    const panel = { x: (W - pw) / 2, y: pcy - ph / 2, w: pw, h: ph };
    const stand = { cx: W / 2, bottom: H * (portrait ? 0.93 : 0.965), h: H * (portrait ? 0.56 : 0.84) };
    const f = fit(panel, focus(PARTS.revealStart));
    const desk = { cx: f.x + DESK.cx * f.s, bottom: f.y + DESK.bottom * f.s, h: (DESK.bottom - DESK.top) * f.s };
    L = { panel, stand, desk };
  }

  // The panel outline: four corners that drift a little as you scroll,
  // like a page held at a slight, changing angle.
  function quad(p, d) {
    const a = Math.sin(d * Math.PI * 1.5), b = Math.sin(d * Math.PI * 1.1 + 0.9), c = Math.cos(d * Math.PI * 0.9);
    const pt = (u, v) => [p.x + p.w * u, p.y + p.h * v];
    return [
      pt(0.006 + 0.016 * a, 0.022 - 0.02 * b),
      pt(0.994 - 0.008 * c, 0.004 + 0.018 * a),
      pt(0.99 - 0.012 * a, 0.968 - 0.01 * c),
      pt(0.012 + 0.01 * b, 0.962 + 0.012 * b),
    ];
  }

  // nearest frame in list[lo..hi] that has finished loading
  function loaded(list, i, lo, hi) {
    const ok = (k) => list[k].complete && list[k].naturalWidth;
    for (let k = i; k >= lo; k--) if (ok(k)) return list[k];
    for (let k = i + 1; k <= hi; k++) if (ok(k)) return list[k];
    return null;
  }

  // One panel: picture clipped to the outline, then the outline itself
  // (drawn like a pen going round from the top-left corner).
  function drawPanel(q, img, f, imgAlpha, border, alpha, dy) {
    if (alpha <= 0) return;
    ctx.save();
    ctx.translate(0, dy);
    if (img && imgAlpha > 0) {
      ctx.save();
      ctx.beginPath();
      q.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.clip();
      ctx.globalAlpha = alpha * imgAlpha;
      ctx.drawImage(img, f.x, f.y, f.w, f.h);
      ctx.restore();
    }
    if (border > 0) {
      const pts = [...q, q[0]];
      const lens = pts.slice(1).map((p, k) => Math.hypot(p[0] - pts[k][0], p[1] - pts[k][1]));
      let left = lens.reduce((a, b) => a + b, 0) * Math.min(1, border);
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let k = 0; k < 4 && left > 0; k++) {
        const t = Math.min(1, left / lens[k]);
        ctx.lineTo(lerp(pts[k][0], pts[k + 1][0], t), lerp(pts[k][1], pts[k + 1][1], t));
        left -= lens[k];
      }
      if (border >= 1) ctx.closePath();
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3;
      ctx.lineJoin = 'miter';
      ctx.lineCap = 'square';
      ctx.strokeStyle = '#1d1d1d';
      ctx.stroke();
    }
    ctx.restore();
  }

  function figBox() {
    const g = state.glide;
    const box = { cx: lerp(L.stand.cx, L.desk.cx, g), bottom: lerp(L.stand.bottom, L.desk.bottom, g), h: lerp(L.stand.h, L.desk.h, g) };
    // four steps: bob up and lean a touch while he moves
    const step = g > 0 && g < 1 ? Math.sin(Math.PI * 4 * g) : 0;
    box.lift = Math.abs(step) * box.h * 0.016;
    box.lean = step * 0.012;
    return box;
  }

  function draw() {
    if (!L) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#f3f1ec';
    ctx.fillRect(0, 0, W, H);
    const lift = (o) => -smooth(clamp01(o)) * H * 0.14;

    // main scene: the room
    if (state.out < 1) {
      const i = Math.round(state.room);
      drawPanel(quad(L.panel, state.drift), loaded(frames, i, PARTS.revealStart, SEQ.count - 1), fit(L.panel, focus(i)),
        state.roomAlpha, state.border, 1 - state.out, lift(state.out));
    }

    // later panels
    state.panels.forEach((s, k) => {
      if (s.border <= 0 || s.out >= 1) return;
      const i = Math.round(s.frame);
      const [f0, f1] = PANELS[k].focus;
      drawPanel(quad(L.panel, s.drift + 0.37 * (k + 1)), loaded(panelFrames[k], i, 0, PANEL.count - 1),
        fit(L.panel, lerp(f0, f1, i / (PANEL.count - 1))), s.show, s.border, 1 - s.out, lift(s.out));
    });

    // him: in front of the page / panel, until he has stepped in
    if (state.figAlpha > 0) {
      const img = loaded(frames, Math.round(state.fig), 0, PARTS.idleEnd);
      if (img) {
        const b = figBox();
        const s = b.h / (FIG.bottom - FIG.top);
        ctx.save();
        ctx.globalAlpha = state.figAlpha;
        ctx.translate(b.cx, b.bottom - b.lift);
        ctx.rotate(b.lean);
        ctx.drawImage(img, -FIG.cx * s, -FIG.bottom * s, FIG.w * s, FIG.h * s);
        ctx.restore();
      }
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    layout();
    draw();
  }
  resize();
  window.addEventListener('resize', resize);

  return {
    state,
    render: schedule,
    // where he stands on the page (page px): chest centre x, soles y, height
    standBox() {
      if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize();
      return L.stand;
    },
  };
}
