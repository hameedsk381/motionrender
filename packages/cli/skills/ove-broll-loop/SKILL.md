---
name: ove-broll-loop
description: B-roll loop engineering, SRT speech-to-visual choreography, seamless ambient loops, and Shotcraft camera motion in MotionRender (motionrender). Use when engineering infinite looping background b-roll, synchronizing video clips to spoken subtitle tracks, or implementing erduo-broll-loop workflows.
---

# B-Roll Loop Engineering & Speech Choreography

Inspired by [`erduo1998-cell/erduo-broll-loop-engineering`](https://github.com/erduo1998-cell/erduo-broll-loop-engineering), this guide outlines how to build seamless, mathematically looping B-roll video scenes timed to spoken SRT subtitles and voiceover pacing.

---

## 1. Loop Engineering Principles

A video element loops seamlessly when its state at frame $0$ strictly matches its state at frame $N$ (the loop cycle duration):

$$f(0) \equiv f(N)$$

### Seamless Motion Patterns in MotionRender:
1. **Breathing Pulse (Scale/Opacity)**:
   ```tsx
   const turn = (useCurrentFrame() / 150) * Math.PI * 2;   // one cycle is 150 frames
   const scale = 1.06 - 0.06 * Math.cos(turn);            // 1 -> 1.12 -> 1
   ```
2. **Harmonic Float / Bob (Position)**:
   ```tsx
   const y = 890 + 10 * Math.cos(turn);                   // 900 -> 880 -> 900
   ```
3. **Continuous Orbital Drift (Rotation)**:
   ```tsx
   const degrees = (useCurrentFrame() / 150) * 360;       // no easing: a turn must not slow at the seam
   ```

---

## 2. Speech & SRT Timing Integration

B-roll scenes are choreographed to spoken cadence:
- **Pacing**: Speech phrasing naturally clusters into 2.5 to 5.0 second thought beats (75 to 150 frames at 30 fps).
- **Scene Cutting**: Start and end each `<Sequence>` on the bounds of a subtitle cue. To get the word timings:
  ```bash
  # Transcribe audio and generate word-level timings
  mr ai transcribe voice.wav --composition video.tsx --start 0
  ```
- **Word Highlight Safety**: Ensure floating hero plates keep away from the lower third captions band (the bottom 18% of a 9:16 frame).

---

## 3. Shotcraft Camera Choreography

Put the world in one group and move the group, so everything in it drifts together:
```tsx
const zoom = 1.02 - 0.02 * Math.cos(turn);   // 1 -> 1.04 -> 1 over the cycle
<AbsoluteFill style={{ transform: `scale(${zoom})` }}>{/* background and hero plates */}</AbsoluteFill>
{/* captions go here, outside the group, so they stay steady */}
```

---

## 4. Quick Commands

### Initialize a Standalone Loop Project:
```bash
mr init my-loop
cd my-loop
mr dev video.tsx
```

### Repeat a piece with `<Loop>`:
```tsx
import { Loop } from 'motionrender/react';

export const BrollLoop = () => {
  return (
    <Loop durationInFrames={150}>
      <Card />
    </Loop>
  );
};
```

