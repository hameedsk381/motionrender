---
name: ove-character
description: Put a drawn 2D character that acts, talks with lip sync and blinks in a MotionRender video, from a few still drawings and a voice line. Use for a cartoon, a storytime clip, a mascot or presenter who speaks, a joke with a character, or to bring a drawn figure to life. For footage of a real person use ove-talking-head-editor.
---

# A drawn character that acts

A few whole drawings of one figure, one per pose, are shown one at a time. MotionRender draws the mouth and the eyelids over them. No video model and no key: the drawings come from the user, from you as SVG exported to PNG, or from any image tool the user already has.

The method follows [claude-2D-animation](https://github.com/sanskarprajapati/claude-2D-animation) (MIT). Two complete examples in the MotionRender repository: `showcase/stagehand` (Bo, drawn as code, free) and `showcase/talking-character` (drawings from an image tool).

## 1. Plan before drawing

- One joke or turn, in 3 to 5 shots. The payoff is *seen*, not only said.
- List the poses. A line of speech needs about four: the pose he talks in, a wind-up (he dips), one in-between, and the pose he lands in. A walk needs eight.
- If each drawing costs money, tell the user how many and what they cost, and get a yes first. Plan 30 to 45 for a 15-second clip, and about twice that after repairs.
- Original characters only: never one that looks like a known cartoon, channel or real person.

## 2. The drawings

One file per pose in a folder, named for the pose: `drawings/talk.png`, `drawings/dip.png`, `drawings/up.png`.

- **Same size, same camera, figure in the same place.** Make the first drawing, then make every other one by *editing the first*: "same camera, same position, same size; only the right arm changes". A drawing made fresh will jump.
- **On flat green** (`#00ff00`), so the gaps between an arm and the body are cut out too. On white works, but you must name a point in each gap.
- Flat colours, a dark outline all the way round, and **plain dark oval eyes**: those are what the tool can find, blink and speak with.
- Look at every drawing at full size. Throw it out if it has wrong fingers, another head size, or changed hair or clothes.

**Drawing the character yourself, as code**, costs nothing and never changes a face between poses. Write one component, `bo.tsx`, with a `pose` prop and a flat green `background` in its `config`; the head, body and clothes are drawn once, and a pose only says where the hands and elbows are and how far the body leans and sinks. Arms as thick round strokes from shoulder to hand bend well. Give the figure one big shape to know it by (hair, a hat, a coat). Then make a still per pose:

```bash
mr still bo.tsx --var pose=talk --output drawings/talk.png
mr still bo.tsx --var pose=pull --output drawings/pull.png
```

Then cut the drawings out, wherever they came from:

```bash
mr character drawings --name theo
mr character drawings --name theo --gap talk:774,640      # on white: a point in each gap, in the drawing's pixels
```

It writes `theo.json` and `assets/theo/`, and says which poses can speak. A pose with closed eyes cannot, which is fine for a wind-up.

## 3. The voice, then the picture

Record first: the words decide when he moves.

```bash
mr voice "All my groceries come inside in one trip." --output assets/voice.wav --fps 24
```

```tsx
import { AbsoluteFill, Audio, blinkAt, Character, characterAssets, mouthAt, Sequence, settle, useCurrentFrame } from 'motionrender/react';
import theo from './theo.json';
import words from './assets/voice.wav.words.json';

const FPS = 24, VOICE = 4;
export const config = { id: 'one-trip', width: 1920, height: 1080, fps: FPS, durationInFrames: 92, background: '#1c6470', export: { loudness: -16 }, assets: characterAssets(theo) };
const HIT = VOICE + Math.round(words.find(w => w.text === 'one')!.start * FPS);   // the finger is up on "one"

export default function OneTrip() {
  const f = useCurrentFrame(), swing = settle((f - HIT) / FPS);
  const pose = f < HIT - 6 ? 'talk' : f < HIT - 3 ? 'dip' : f < HIT ? 'halfway' : 'up';
  return <AbsoluteFill>
    <Sequence from={VOICE}><Audio src="assets/voice.wav" /></Sequence>
    <Character sheet={theo} pose={pose} mouth={mouthAt(words, (f - VOICE) / FPS)} blink={blinkAt(f / FPS, [0.9, 2.9])}
      style={{ position: 'absolute', left: 90, top: 0, transformOrigin: '640px 1080px', transform: `rotate(${-swing}deg) scaleY(${1 + swing * 0.02})` }} />
  </AbsoluteFill>;
}
```

- `mouthAt(words, seconds)`: `seconds` counts from where the audio starts. It reads English spelling; in other scripts the mouth opens and closes with the words but does not follow the sounds.
- `mouthTilt` turns the mouth with the head. `mouthColors` changes its inside, teeth and tongue. `flip` faces him the other way. `height` scales him.
- `mouth="smile"` (or any shape: flat, uh, eh, ah, oo, oh, ee, fv, l) sets a mouth by hand; `rest` is the one in the drawing.

## 4. Timing (at 24 fps)

| Move | Frames |
|---|---|
| Hold a clear pose while talking | 24 to 48, with a blink |
| Wind-up, a small move the other way | 3 to 4 |
| In-between | 2 to 3 |
| Swing after landing (`settle`) | about 18 |
| Really still before a punchline | 8 to 16 |
| Hold after the punchline | 24 or more, with one blink |

- **Poses change at once.** Never slide, fade or morph one into the next; a big change needs another drawing, not more movement.
- Leave `motionBlur` off. Change drawings at most every second frame.
- One thing moves at a time. A listener stands still and blinks.
- Change the framing with every shot, with a hard cut. Put him off the middle, looking into the empty side.
- Never move or zoom one still as the only motion.

## 5. Check

Run `mr make video.tsx`, then look at a still of every pose and of a few mouths (`mr still video.tsx --frame 30 --output still.png`): the mouth sits in the face, no white is left in the gaps, the head keeps its size, and props are the same from shot to shot. You can measure the sound but not hear it, so ask the user to watch the lip sync with the sound on.
