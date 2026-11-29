---
name: ove-react-video
description: Design and build high-end motion graphics videos using React, TypeScript (TSX), Flexbox, spring physics, and @ove/react components. Use whenever the user wants to build a video with React, improve design quality, or create SaaS launch reels, kinetic typography, bento grids, or UI explainers.
---

# Designing Videos with React (`@ove/react`)

MotionRender lets you build complete, broadcast-quality motion graphics videos as pure React components. 
Instead of computing manual pixel coordinates in JSON, you write modern **TSX with Flexbox, CSS Grid, spring physics, designed palettes and live media**.

---

## 1. Quick Starter (`video.tsx`)

Every React video is a default export component that accepts `props`, accompanied by an exported `config`:

```tsx
import { 
  AbsoluteFill, 
  Sequence, 
  useCurrentFrame, 
  useVideoConfig,
  springValue,
  KineticText,
  GlassCard,
  Badge,
  NumberTicker,
  Backdrop,
  palette,
  Audio
} from 'motionrender/react';

export const config = {
  id: 'saas-launch',
  width: 1920,
  height: 1080,
  fps: 30,
  durationInFrames: 180, // 6 seconds at 30 fps
  background: '#0a0e17',
  props: {
    title: 'The Future of Video Production',
    stat: 99.9,
  }
};

export default function Video({ title, stat }: typeof config.props) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const p = palette('midnight-signal');   // p.bg, p.surface, p.text, p.textMuted, p.accent, p.onAccent, p.ramps.brand[500] ... (mr palette lists the presets)

  return (
    <AbsoluteFill style={{ color: p.text, fontFamily: 'Inter, system-ui, sans-serif' }}>
      {/* 1. The ground: a tinted dark, two soft glows from the palette, a vignette and fine grain */}
      <Backdrop palette={p} />

      {/* 2. Scene 1: Kinetic Headline (Frames 0 to 90) */}
      <Sequence from={0} durationInFrames={90}>
        <Audio src="sfx:whoosh" volume={0.5} />
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', gap: 24, padding: 80 }}>
          <Badge dotColor={p.accent} delay={4}>NEXT GEN ENGINE</Badge>
          <h1 style={{ fontFamily: '"Space Grotesk", sans-serif', fontSize: 96, fontWeight: 700, lineHeight: 1.15, letterSpacing: '-0.03em', margin: 0, textAlign: 'center' }}>
            <KineticText text={title} delay={8} preset="bouncy" />
          </h1>
        </AbsoluteFill>
      </Sequence>

      {/* 3. Scene 2: one metric on a raised card (Frames 90 to 180) */}
      <Sequence from={90} durationInFrames={90}>
        <Audio src="sfx:ding" volume={0.6} />
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
          <GlassCard delay={6} style={{ width: 560, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <span style={{ fontSize: 24, color: p.textMuted, fontWeight: 600, letterSpacing: '0.12em' }}>SYSTEM ACCURACY</span>
            <div style={{ fontFamily: '"Space Grotesk", sans-serif', fontSize: 120, fontWeight: 700, lineHeight: 1.1, color: p.accent, letterSpacing: '-0.03em' }}>
              <NumberTicker value={stat} decimals={1} suffix="%" delay={10} preset="smooth" />
            </div>
            <p style={{ margin: 0, color: p.textMuted, fontSize: 32, lineHeight: 1.4 }}>
              Deterministic frame-accurate rendering powered by headless Chromium and React.
            </p>
          </GlassCard>
        </AbsoluteFill>
      </Sequence>
    </AbsoluteFill>
  );
}
```

---

## 2. Core Build Loop

1. **Write or edit** `video.tsx`.
2. **Check it in one call** (the video is the `.tsx`; there is no composition.json to build or keep):
   ```bash
   mr make video.tsx
   ```
   * Compiles your React with `esbuild` into a hidden `.motionrender/` folder beside the file, runs the design review and draws one contact sheet of the whole video (`review.png`). Fix what it lists and run it again.
3. **Inspect Still Frames** (every command takes `video.tsx` itself):
   ```bash
   mr still video.tsx --frame 45 --output still-45.png
   mr still video.tsx --frame 135 --output still-135.png
   ```
4. **A quick draft to see it move**:
   ```bash
   mr make video.tsx --draft
   ```
5. **Render High-Quality MP4**:
   ```bash
   mr render video.tsx --output out.mp4
   ```
   *(Running your own source counts as trusting it, so `--allow-code` is not needed for a `.tsx`. A new project starts with `mr init my-video --react`.)*

---

## 3. Motion Components Kit Reference

Import directly from `motionrender/react` (or `@ove/react`):

### Colour and type come first
Read `mr guide design` before choosing colours and `mr guide floor` before choosing sizes. `const p = palette('name')` (or `palette({ brand, accent, mode })`) from `motionrender/react` gives a tinted ground, surfaces, text, one accent with readable text on it, tonal ramps, and `gradient()`, `glow()` and `shadow()`; `<Backdrop palette={p} />` is the ground with depth. `mr palette` lists twelve presets. Take every colour from `p`, never from memory: no default indigo, purple and pink, and never pure black or white.

**Type.** Twelve open-licence families are built in: Inter (the default), Space Grotesk, Archivo, Manrope, DM Sans, Syne, Fraunces, Playfair Display, Instrument Serif, Source Sans 3, Bebas Neue and JetBrains Mono. Use two at most, a display face and a text face, chosen from the subject: Space Grotesk or Archivo over Inter for technology and product; Fraunces or Playfair Display over Source Sans 3 or DM Sans for editorial and human topics; JetBrains Mono for code and security. Display 600 to 800 weight, text 400 to 600. On a 1080 px frame: labels 24 px or more, body 28 px or more, one scale of 5 to 8 sizes, `lineHeight` 1.2 or more on large type.

### `<AmbientGlow orbs={[...]} blur={100} />`
Creates floating, organic gradient light orbs with continuous sine-wave drift in the background.
* `orbs`: Array of `{ x, y, size, color, opacity, speed, phase }`.
* Never leaves the canvas looking like a flat black box.

### `<GlassCard delay={n} preset="snappy">`
A frosted glass surface with spring entry:
* `background: rgba(255, 255, 255, 0.05)`
* `backdropFilter: blur(24px)`
* `border: 1px solid rgba(255, 255, 255, 0.12)`
* `boxShadow: 0 20px 50px rgba(0, 0, 0, 0.4)`

### `<KineticText text="..." delay={0} staggerDelay={3} preset="bouncy" />`
Staggers every word with natural spring physics:
* `preset`: `'bouncy'` (fun pop), `'snappy'` (modern tech), `'smooth'` (editorial), or `'gentle'`.
* `wordStyle`: Optional custom styling per word.

### `<NumberTicker value={1250} decimals={0} prefix="$" suffix="/mo" delay={10} />`
Smoothly animates numbers from 0 up to `value` using tabular numerals.

### `<Badge dot={true} dotColor="#10b981" delay={4}>`
SaaS status pill badge for kickers and category labels.

### `<DeviceFrame title="Dashboard" url="app.ove.dev" delay={8}>`
A sleek macOS browser window frame with traffic lights and URL bar.

### `<ProgressBar value={0.75} color="#38bdf8" delay={5} />`
Glowing horizontal progress bar with spring expansion.

---

## 4. Spring Physics & Animation Formulas

### `springValue(options)`
Evaluates spring damping physics directly from `frame`:

```tsx
const scale = springValue({ frame, fps, delay: 10, preset: 'bouncy', from: 0.8, to: 1.0 });
const y = springValue({ frame, fps, delay: 10, preset: 'snappy', from: 40, to: 0 });
const opacity = springValue({ frame, fps, delay: 10, from: 0, to: 1 });
```

**Preset Guide:**
* `'bouncy'`: `{ damping: 10, stiffness: 120, mass: 0.8 }` — for titles, badges, and icon pop-ins.
* `'snappy'`: `{ damping: 18, stiffness: 180, mass: 0.5 }` — for UI cards, device frames, buttons.
* `'smooth'`: `{ damping: 20, stiffness: 90, mass: 1.0 }` — for charts, progress bars, tickers.
* `'wobbly'`: `{ damping: 7, stiffness: 85, mass: 1.0 }` — playful overshoot.

### `stagger(index, framesPerItem, startDelay)`
Calculates the starting frame for staggered lists:
```tsx
const itemDelay = stagger(index, 4, 15);
```

---

## 5. Media & Timing in React

### Audio & Sound Effects
Use `<Audio />` anywhere inside a `<Sequence>`. When the sequence starts, the sound plays automatically:
```tsx
<Sequence from={0} durationInFrames={60}>
  <Audio src="sfx:whoosh" volume={0.6} />
  {/* visual content */}
</Sequence>
```
Supported sound effect presets: `sfx:whoosh`, `sfx:ding`, `sfx:click`, `sfx:pop`, `sfx:thump`, `sfx:tick`, `sfx:riser`.

### Video Footage
Use `<Video />` to place video clips under or over your components:
```tsx
<Video src="assets/background.mp4" layer="back" objectFit="cover" muted loop />
```

### Pictures & Fonts
* Place images in `assets/` and declare them in `config.assets`.
* Use `<Img src="assets/logo.png" />`.
* Inter font is built in with all weights (300 to 900).

---

## 6. Pro Design Rules for AI Video Production

1. **Always use Flexbox/Grid**: Never calculate absolute pixels like `left: 450px`. Let CSS Flexbox center and space cards cleanly.
2. **Secondary Motion**: Never let a scene stay 100% still. Combine a fast spring entry (`frame 0-20`) with subtle continuous scale or drift (`interpolate(frame, [0, 90], [1, 1.04])`).
3. **Typographic Hierarchy**:
   * Kicker / Badge: 24px or more (the design review flags labels under 20px), uppercase, letterSpacing: `0.05em`.
   * Headline: 64-96px at 1080p, up to 144-176px for one big claim; fontWeight: `800` or `900`, letterSpacing: `-0.04em`; **lineHeight at least `1.2`** on large type or the review reports overlaps.
   * Body / Caption: 26-32px (the review flags body text under 26px), color with 3:1 contrast or better against its background, lineHeight: `1.4`.
   * Use one scale of 5-8 sizes and reuse it: near-equal sizes (176 and 188) are flagged. Keep to about 40 words on screen and two or three headline-size texts at once.
   * Set `export: { loudness: -16 }` (-14 for vertical social) in `config`, or the review warns the mix is quiet. Give every `sfx:` `<Sequence>` enough frames to play the sound, and avoid typed or per-letter text effects: they read as flashing text.
4. **Pure Function Rule**: Every render MUST be a pure deterministic function of `frame`. Do NOT use `useState`, `setTimeout`, or `Math.random()`. Use `random('seed')` from `motionrender/react` for repeatable randomness.

---

## 7. Let the content decide the layout (the default for a video about a topic)

A video about a topic must not come out as headline, cards and a button. Decide in this order, and write the layout fresh each time:

1. **Find the one picture that tells the story and make it the page.**

| The content is | The page is |
|---|---|
| a cost, rate or score changing over time | a line or bars that fill the frame, with the story pinned to the points (a headline above, the final number below) |
| a process or a journey | a path with named stops that a marker travels along |
| two options or a before and after | two halves, each its own colour, filling the frame |
| a single figure that matters | the figure as giant type on a band that runs to both edges |
| a history | a line you travel along, with each event pinned where it happened |
| a share of a whole | one ring or a stack of blocks, labelled directly, not in a legend |

2. **Take the palette and type from the subject.** News: cream, ink and one red with a serif. Security: black and phosphor with mono. Climate: deep green and gold. Finance: deep blue and one warm accent. A brand: its own colours. One accent, one display face, one body face from the built-in set.
3. **Set the pace from the beats of the story**, not a fixed scene count: a short idea is ten seconds, not thirty.
4. **Check it does not look like your last video.** If the page structure repeats, start the layout again before you adjust any colour.

The shape of a chart-as-page, for a falling cost (9:16): a headline of two lines at the top, an `<svg>` the width of the frame whose `path` draws on with `pathLength={1}`, `strokeDasharray="1 1.2"` and `strokeDashoffset={1.1 * (1 - draw)}` (a gap longer than the path, or a round cap paints a dot at the start) (`draw` from `springValue`), pins that pop in when the line reaches them, then the number counting up with `NumberTicker`. Keep pin labels clear of the line, and keep all text out of the safe-zone bands.

### Pictures for the scenes

A scene about a subject should show the subject. Two sources, neither needs an image model:

- **Illustrations:** `<Illustration name="ballot" color={accent} ink={ink} paper={background} size={230} delay={frame} />` from `motionrender/react` draws itself on (outline first, then colour) in your palette. Names: `server, phone, laptop, person, building, document, bars, globe, ballot, tree, shield, lock, coin, bolt, sun, panel, cloud, heart, bulb, truck`. Pass `paper` the video's background so open shapes read as open. For a subject that is not in the set, draw your own SVG in the same flat style: a 6px ink outline, round caps, one accent fill, and `pathLength={1}` with `strokeDashoffset` driven by `springValue` so it draws on.
- **Real photos and clips:** `mr stock "solar panels" --kind photo --aspect 9:16` (or `--kind video`) finds one on Pixabay with your own free `PIXABAY_API_KEY`, saves it under `assets/`, lists the credit in `assets/credits.json` and prints what to write: add the entry it shows to `config.assets` (for example `assets: [{ id: 'photo-22', type: 'image', src: 'assets/pixabay-22.jpg' }]`), then use it by its id, `<Img src="photo-22" />` or `<Video src="video-31" muted />`. A picture that is not declared in `config.assets` renders as nothing; `mr make` reports it as an error (`image-missing`), and the build fails when a declared file is not in the project. Asking again for the same words reuses the file. Show the credit on screen or in the description.

Use a real picture where the subject is a real place or thing (a coastline, a factory, a crowd), an illustration where it is an idea or a process (a vote, a cache, a handshake). Keep pictures out of the top 8% and bottom 18% of a 9:16 frame.

### Narration

Record each spoken line with `mr voice "A committee reviews it."` (free Edge voices such as `en-US-AriaNeural`; needs internet, no key; `--rate 10` speeds it up). It saves `assets/voice-xxxx.wav` and `assets/voice-xxxx.wav.words.json` (the time of every word), and prints how long the line is in frames. Then cut the video to the speech instead of guessing times:

```tsx
import words from './assets/line2.wav.words.json';
const voice = [{ src: 'assets/line1.wav', frames: 66 }, { src: 'assets/line2.wav', frames: 75 }];
const starts = voice.reduce<number[]>((list, line, i) => [...list, i === 0 ? 6 : list[i - 1]! + voice[i - 1]!.frames + 10], []);
// a picture, a stop or a number appears at starts[i]; the line plays from there
{voice.map((line, i) => <Sequence key={line.src} from={starts[i]!} durationInFrames={line.frames + 4}><Audio src={line.src} /></Sequence>)}
<Sequence from={starts[1]!}><Captions words={words} color={ink} highlight={accent} style={{ position: 'absolute', left: 80, top: 1400, width: 760 }} /></Sequence>
```

Keep the music bed near `volume={0.25}` so the voice sits on top, keep captions inside the safe zones, and make the video as long as the last line plus a beat.
