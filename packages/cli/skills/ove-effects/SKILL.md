---
name: ove-effects
description: Put custom motion graphics (titles, callouts, counters, tracked labels, cut-outs, transitions, end cards) on top of footage with MotionRender. Use when the user has a video, usually a talking head, and wants it dressed with designed effects.
---

# Effects over footage

The footage is drawn by the engine; your React component is drawn over it. Write each effect for this clip: there are no ready-made effect blocks.

## Steps

1. Start a project: `mr init video`, and copy the clip into `video/assets/`.
2. Put the footage under the component:

```tsx
import { AbsoluteFill, Sequence, Video, springValue, useCurrentFrame } from 'motionrender/react';

export const config = { id: 'dressed', width: 1080, height: 1920, fps: 30, durationInFrames: 300, background: '#12110f' };

function Callout({ text }: { text: string }) {
  const p = springValue({ frame: useCurrentFrame(), preset: 'snappy' });
  return <div style={{ position: 'absolute', left: 90, top: 260, padding: '22px 34px', borderRadius: 14, background: '#12110f', color: '#f4f3f0', fontFamily: 'Archivo, sans-serif', fontWeight: 800, fontSize: 64, lineHeight: 1.2, opacity: Math.min(1, p * 1.5), transform: `translateY(${(1 - p) * 60}px)` }}>{text}</div>;
}

export default function Dressed() {
  return <AbsoluteFill>
    <Video src="assets/clip.mp4" />
    <Sequence from={60} durationInFrames={90}><Callout text="48 hours" /></Sequence>
  </AbsoluteFill>;
}
```

3. Time effects to the speech: `mr ai transcribe` gives the time of every word. Bring an effect in as its word is said.
4. Check with `mr make video/video.tsx`, open the contact sheet, and look at a still in the middle of each effect. Nothing may cover the speaker's face.
5. Draft with `mr make video/video.tsx --draft`, then `mr render video/video.tsx --output out.mp4`.

## Techniques

- **Behind the speaker** (a title behind a head, a new background): needs a matte, a video or picture that is white where the speaker is. MotionRender does not make it; the user makes one with a tool such as rembg or Robust Video Matting. Draw the footage, then the title, then the footage again with `<Video src="assets/clip.mp4" layer="front" matte={{ src: 'assets/matte.mp4' }} muted />`.
- **A label that follows the speaker:** `mr track matte.mp4 --output track.json` writes where they are in every frame; read the position for the current frame and add a small offset.
- **Punch in, pull out, split screen, picture in picture:** `left`, `top`, `width` and `height` of `<Video>` may change with the frame.
- **Counters, rings, charts, underlines:** draw them in HTML or SVG from the frame; draw a line on with `pathLength={1}` and `strokeDashoffset`.
- **Transitions:** cover the cut with a shape that belongs to the video (its own colour, its own form) and change the picture while it is covered.

Keep to one or two kinds of effect in a video, in one style. An effect earns its place by making the point clearer.
