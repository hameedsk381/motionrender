---
name: ove-animejs
description: Use Anime.js 5 inside a MotionRender video.tsx, driven by the frame instead of its own clock. Use for staggered letters and words, SVG line drawing, shape morphing, moving along a path and Anime.js timelines, or when adapting an Anime.js animation from a website into a video. For GSAP, Motion and other libraries read `mr guide libraries`; for readable type choreography without a library use ove-kinetic-type.
---

# Anime.js in a video

A video is drawn one frame at a time, several frames at once and out of order. Anime.js normally plays by itself on the real clock, so a website example copied as it is gives a frozen picture and no error. The rule: **build one timeline with `autoplay: false`, and seek it to the frame, in milliseconds.**

Install it beside the video: `npm install animejs@5.1.0` (MIT). If a parent folder already has React, do not install a second copy.

You may not need it. `springValue`, `stagger` and `interpolate` from `motionrender/react` cover plain moves. Reach for Anime.js for morphs, motion paths, split text and long timelines with overlaps.

## Values: `useTimeline`

Best when you draw from numbers. The timeline changes a plain object; you put its values in your markup.

```tsx
import { createTimeline } from 'animejs';
import { useTimeline } from 'motionrender/react';

const s = useTimeline({ x: 0, turn: 0 }, s => createTimeline({ autoplay: false })
  .add(s, { x: 700, duration: 1500, ease: 'outBack(1.7)' })
  .add(s, { turn: 180, duration: 1000 }, 300), { unit: 'ms' });
// <div style={{ transform: `translateX(${s.x}px) rotate(${s.turn}deg)` }} />
```

## Elements: one small hook

Letters, lines and paths need the real elements, which exist only after the first draw. Put this in the video:

```tsx
import { useLayoutEffect, useRef } from 'react';
import { createTimeline, splitText, stagger, svg, type Timeline } from 'animejs';
import { useCurrentFrame, useVideoConfig } from 'motionrender/react';

/** Builds the paused timeline once, on the elements inside the returned ref, and seeks it to every frame. */
function useAnime(build: (root: HTMLDivElement) => Timeline) {
  const frame = useCurrentFrame(), { fps } = useVideoConfig();
  const root = useRef<HTMLDivElement>(null), timeline = useRef<Timeline | null>(null);
  useLayoutEffect(() => {
    timeline.current ??= build(root.current!);
    timeline.current.seek((frame / fps) * 1000);
  }, [frame, fps]);
  return root;
}
```

It must be `useLayoutEffect`: the frame is captured right after it. Look elements up inside `root`, never with a selector over the whole page.

```tsx
const root = useAnime(root => {
  const find = (name: string) => root.querySelector<SVGPathElement>(name)!;
  const { chars } = splitText(root.querySelector<HTMLElement>('.title')!, { chars: true });
  return createTimeline({ autoplay: false })
    // letters rise one after another
    .add(chars, { translateY: [90, 0], opacity: [0, 1], duration: 500, ease: 'outCubic', delay: stagger(50) }, 0)
    // a line draws itself
    .add(svg.createDrawable(find('.line')), { draw: ['0 0', '0 1'], duration: 1200, ease: 'inOutQuad' }, 200)
    // one shape becomes another; the target path is in the page, inside <defs>
    .add(find('.shape'), { d: svg.morphTo(find('.target')), duration: 900, ease: 'inOutCubic' }, 400)
    // an object follows a path and turns with it
    .add(find('.rider'), { ...svg.createMotionPath(find('.road')), duration: 1800, ease: 'inOutSine' }, 0);
});
return <AbsoluteFill><div ref={root}>
  <h1 className="title">Follow the frame</h1>
  <svg viewBox="0 0 960 300">
    <defs><path className="target" d="M60 60 H160 V160 H60 Z" /></defs>
    <path className="line" d="M20 250 C 260 120 520 330 940 230" fill="none" stroke="#ffd23f" strokeWidth={8} />
    <path className="shape" d="M110 50 L170 160 L50 160 Z" fill="#e4572e" />
    <path className="road" d="M300 150 C 460 20 640 240 900 90" fill="none" stroke="#5b6b7a" strokeWidth={4} />
    <path className="rider" d="M-26 -16 L26 0 L-26 16 Z" fill="#36c5ff" />
  </svg>
</div></AbsoluteFill>;
```

## Changing a website example

| In the example | In a video |
|---|---|
| `animate(target, {…})` | `createTimeline({ autoplay: false }).add(target, {…}, startMs)` |
| `loop: true` | `<Loop>` from `motionrender/react`, or work the repeat out from the frame |
| `onScroll`, `createDraggable`, hover, click | Leave out: nobody scrolls or clicks a video. Give the move a time instead |
| `onUpdate`, `onComplete` that start something | Put that something on the timeline: a frame may be drawn without the ones before it |
| `random()` in a value | `random('name')` from `motionrender/react`, or `createSeededRandom` |
| `waapi.animate` | `.add()` on the timeline |
| `duration: 1500` | Still milliseconds: at 30 fps that is 45 frames |

## Pitfalls that were seen

- **A colour with an ease that overshoots** (`outBack`, `outElastic`) turns into `rgba(NaN, …)` and the colour is lost. Use `linear` or an `inOut…` ease for colours.
- **Two owners of one property.** If React sets `transform` or `d` from the frame and Anime.js does too, the last one wins. Let Anime.js own what it moves, and keep that element's own markup the same on every frame.
- **Split text belongs to Anime.js.** Do not change that text from React afterwards.

## Check that it moves

```bash
mr still video.tsx --frame 10 --output a.png
mr still video.tsx --frame 40 --output b.png
```

The two must differ, and each must look the same as that frame in the finished render. Then `mr make video.tsx` as usual.

Checked with animejs 5.1.0: every example on this page was rendered. The list of what Anime.js offers was read in [animejs-skills](https://github.com/BowTiedSwan/animejs-skills) (its README says MIT), which covers websites and version 4; no text or code was copied. The full documentation is at [animejs.com](https://animejs.com/documentation).
