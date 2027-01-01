# libraries: use them, but the frame is the clock

A video is drawn one frame at a time from the frame number. Any npm package is bundled into the video (`import { line } from 'd3-shape'` just works), but a library only behaves if it takes its time from `useCurrentFrame()` instead of from a clock of its own.

## What was tried (MotionRender 0.12.3, real packages, a still at two or three frames each)

| Library | Result | How to use it |
|---|---|---|
| `d3-shape`, other pure d3 modules | Works fully | Compute the path or scale in the component, drive the draw-on from the frame |
| `recharts` 3 | Works with its own animation off | Pass `isAnimationActive={false}` to every series and reveal the data from the frame (`data.slice(0, n)`) |
| `framer-motion` 14 | Its own `animate` / `transition` never moves: no error, no warning in the picture | Use `useMotionValue` and set it from the frame (`x.set(frame * 10)`), or skip it and use `springValue` |
| `gsap` 3 | Works through `useTimeline` | `const s = useTimeline({ x: 0, r: 0 }, s => gsap.timeline({ paused: true }).to(s, { x: 900, duration: 2 }))` (from `motionrender/react`) seeks the timeline to the frame; read `s.x`, `s.r` |
| `animejs` 5 | Works through `useTimeline`, in milliseconds | `const s = useTimeline({ x: 0, r: 0 }, s => createTimeline({ autoplay: false }).add(s, { x: 700, duration: 1500, ease: 'outBack(1.7)' }).add(s, { r: 180, duration: 1000 }, 300), { unit: 'ms' })`; read `s.x`, `s.r`. For letters (`stagger`) and line drawing (`svg.createDrawable`), see below; morphs, motion paths and split text are in the `ove-animejs` skill. Do not give a colour an ease that overshoots (`outBack`, `outElastic`): it comes out as `rgba(NaN, …)` and the colour is lost |
| `motion` 15, its plain functions | Work: they take a time and return a value | `import { spring, keyframes, interpolate, backOut } from 'motion'`; make the generator once, `const g = useMemo(() => spring({ keyframes: [0, 700], stiffness: 120, damping: 12 }), [])`, then `g.next((frame / fps) * 1000).value`. `interpolate([0, 1500], ['#ff5a36', '#36c5ff'])(ms)` mixes colours too |
| `motion` 15, `animate()` | Does not follow the frame, even paused with its `time` set: a still showed no movement and the full render showed the wrong place | Use the plain functions above |
| `lucide-react` | Works fully | Pictures for scenes: `<Rocket size={240} strokeWidth={1.5} />`; animate the wrapper with `springValue` |
| `@dicebear/core` + `@dicebear/collection` | Works (seeded, so the same seed is the same face every render) | Install the two at the same major version (`@dicebear/core@9` with `@dicebear/collection@9`: the latest core and collection did not match); `createAvatar(style, { seed }).toString()` into `dangerouslySetInnerHTML` |
| `@react-three/fiber` 9 + `three` | A plain `<Canvas>` drew nothing; works through `ThreeCanvas` | `import { ThreeCanvas, useThreeTime } from 'motionrender/three'` (install `@react-three/fiber` and `three` next to the video). `<ThreeCanvas camera={...}>` fills its box, draws once per frame and holds the frame until it is drawn; `useThreeTime()` gives `{ frame, seconds }` inside it, and `useFrame`'s clock is set to the same time |
| a `.glb` 3D model (Sculta, Blender) | Works, with no library at all | `import { Model } from 'motionrender/react'` and `<Model src="assets/part.glb" studio={1} yaw={turn} tilt={12} />`: the engine draws it, turned, tipped, zoomed and moved by values from the frame (or `spin` for a steady turntable), under (or over, `layer="front"`) your elements. Needs no `three` and no `--allow-code`; see the `ove-3d-models` skill. A model that must follow a value computed from the frame needs `ThreeCanvas` instead |
| `shiki` 4 | Works | `codeToHtml` is async: `delayRender()` before, `continueRender()` when the HTML is in state; a themed block uses many colours, so expect the review's text-colour warning |
| `katex` | Works | `katex.renderToString(String.raw\`...\`, { displayMode: true })` and import `katex/dist/katex.min.css`. Older builds of `mr make` report its hidden screen-reader copy as clipped text; that report is wrong |

Not tried yet, so do not assume: lottie-react, react-spring, Theatre.js, Mermaid, CSS `@keyframes`. Render one still at two frames (`mr still video.tsx --frame 10`, then `--frame 60`) before building a scene on one of them.

`animejs` was tried at 5.1.0 and `motion` at 15.1.0, each at three frames, as stills and in a full render: the pictures matched.

To let Anime.js move real elements (letters, an SVG line), build the paused timeline after they exist and seek it in `useLayoutEffect`:

```tsx
const frame = useCurrentFrame(), { fps } = useVideoConfig(), box = useRef<HTMLDivElement>(null), timeline = useRef<ReturnType<typeof createTimeline> | null>(null);
useLayoutEffect(() => {
  timeline.current ??= createTimeline({ autoplay: false })
    .add(box.current!.querySelectorAll('.letter'), { translateY: [90, 0], opacity: [0, 1], duration: 500, delay: stagger(70) })
    .add(svg.createDrawable(box.current!.querySelector('path')!), { draw: ['0 0', '0 1'], duration: 1200 }, 200);
  timeline.current.seek((frame / fps) * 1000);
}, [frame, fps]);
```

## Rules

1. **One copy of React.** The build uses a single react and react-dom for the whole video, so a copy in the video's folder, or in a library's own, is fine. What cannot be joined is a library with React built into its file: the build stops and says "two copies of React". Use another build of that library, one that asks for react as a peer.
2. **Pure is safe.** Math, colour, scale, path, geometry and formatting libraries (d3 modules, chroma-js, culori, date-fns with a fixed date) are fine. `Date.now()` and `Math.random()` are not repeatable: use `random('seed')` and compute dates from `frame / fps`.
3. **Own animation is off or sought.** A library that animates by itself (timers, `requestAnimationFrame`, transitions) shows its first state in every frame. Turn the animation off and give it the state for this frame, or, if it has a timeline, seek the timeline from the frame.
4. **Async work waits.** Loading data, fonts, a highlighter or a canvas that is not ready on first render: `const handle = delayRender('label')`, then `continueRender(handle)` when it is ready. The frame is drawn once every handle is released.
5. **Check the picture, not the build.** A video that builds and passes the review can still have a library that never moved. `mr make` warns when the bundle contains a library known to animate on its own clock; for anything else, compare two stills.
