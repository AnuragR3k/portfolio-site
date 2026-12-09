# portfolio-site

My personal portfolio: **Meet your next teammate.**

A scroll-driven comic built with [Astro](https://astro.build) and [GSAP](https://gsap.com):

1. The landing page: a charcoal wind-brush background with a boiling white ink bank (WebGL, `src/scripts/ink.js`), the title, and me standing in front of the smoke.
2. On scroll the ink rises and floods the page white.
3. I stand still on the blank page, a comic panel draws itself behind me, I walk into it, the room sketches itself in, and I sit down at my desk.
4. Four more panels follow, each drawing its outline, sketching itself in and playing as you scroll: reading logs, hunting alerts, building tools at night, and fixing hardware.

All drawing happens on one canvas (`src/scripts/sequence.js`); the scroll timeline is in `src/scripts/hero.js`.

## Run it

    bun install
    bun run dev      # http://localhost:4321

Tool versions are pinned in `.prototools` (bun 1.3.11, node 20.20.2).

## Notes

- Frames live in `public/media/seq/` (opening scene) and `public/media/panels/` (later panels); source art and clips are in `assets-src/`.
- Charles Rosie font: check its licence before publishing.
