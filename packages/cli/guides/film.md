# film: how to make one that could only be about this subject

A template changes the name and stays the same film. A film starts from the subject. First choose what kind of film it is; the rest of the page is how to make it well.

## Find three ideas, then keep one

The first idea is the one everybody has. Write three, of **different kinds**, one sentence each:

- **One real task**, followed from start to finish, with real content.
- **One place, one take.** The camera stays and things happen in front of it.
- **A joke with a character** who wants something. A drawn one can act and talk: the `ove-character` skill.
- **Only type.** The words do what they say.
- **Many true examples**, cut fast: what it made, who used it, where it went.
- **Stillness that breaks.** Almost nothing moves, then one thing does.
- **An object that turns into other things.** MotionRender's launch film is one (`showcase/launch-film`): a circle is a lamp, a loaf, a wheel, the dot of the i. It is also the kind agents reach for every time, so at most one of your three may be this, and never a dot that becomes the logo by default.

Look for them in what the subject already owns: its shape, its main control, its material, the sound it makes, the moment it works. Not in the first thing its name suggests (stars for a name with "star" in it).

Keep the one that stops working when you put a competitor's name on it, and say why in one sentence. If all three survive the swap, write three more.

## Before any code, write these five lines

1. **The turn.** What does the viewer believe at the start, and what do they see at the end? ("A name is all that changes" → "each subject has its own film".) No turn, no film.
2. **What holds it together.** The place, the character, the action, the rule or the object, and what it is doing in each beat.
3. **The words.** For each line of copy, how it belongs to the picture (below).
4. **The beat.** A tempo, and the frame each picture lands on.
5. **The one frame** people will remember. Give it the most time to build.

## Words are part of the picture

Type set beside a drawing is a caption. Look for the physical way the words can be in the scene:

- **An object is a letter.** The dough is the o of "Slow", and as it rises it pushes the other letters apart.
- **The light shows them.** The lighthouse beam passes, and the line it crosses lights up.
- **They lie on something.** "Made for your hill" is printed along the hill the bicycle climbs (`<textPath>` on the same curve as the ground).
- **They are moved by what happens:** thrown aside, covered, weighed down, washed off.

One such idea a beat. A line still has to be read: hold it still, whole and uncovered, for a second and a half or more.

## Let each picture cause the next, on the beat

- Leave a scene while something is moving and arrive in the next already moving. A press, a fall, a turn of the head or a closing door is a reason to go; a fade is not.
- If your film has an object that changes, let the object fill the frame, change everything behind it while nothing can be seen, and let it shrink into the next picture. Or keep it still at the same place and size and change what it is: loaf to wheel.
- Give the change a cause in the story: the lamp turns to face us and its light is the whole frame; the loaf spins until it is a wheel.
- At 120 beats a minute a beat is 15 frames at 30 fps. Put `const BEAT = 15` at the top and time landings and changes in beats, not in frames that feel right. Sounds go on the same numbers.
- Vary the pace: a quick run, then one thing alone and nearly still. Loud needs quiet.

## Light, camera, blur

- **One light.** Decide where it comes from; every shadow and highlight agrees with it. If it moves, they move.
- **One camera.** Put the world in one group and move the group: `translate(screenX screenY) scale(zoom) translate(-worldX -worldY)`. Zoom by multiplying (`Math.exp(mix(Math.log(a), Math.log(b), p))`), or the end of a pull-back crawls. Start close on a detail and pull back to say where we are.
- **Motion blur** is `motionBlur: { samples: 6, shutter: 180 }` in `config`. Turn it on when something travels fast (about 40 px a frame or more), spins or is thrown. Leave it off for calm films, charts, pixel art, stepped or paper-cut motion. It draws each frame several times, so a final render takes a few times longer; drafts and stills are always sharp.
- **It needs true motion.** Blur looks between frames, so compute positions from the frame as a number. `Math.floor(frame / 3)` and similar steps do not blur.

## When the object should be solid

A product, a package, a part or a gadget that is worth seeing from more than one side can be a real 3D object: a few lines of script make the `.glb` (the `ove-3d-models` skill), and `<Model src="assets/pot.glb" studio={1} yaw={…} tilt={…} zoom={…} />` is turned, tipped and moved by the frame like anything else, with motion blur. `layer="front"` puts it over your type, so it can stand in for a letter. People, scenery and soft shapes are better drawn.

## One of the kinds, small enough to read

An object that changes, a beat clock, a hidden change, words that are part of the picture. Copy how it is built, not the dot:

```tsx
import { AbsoluteFill, springValue, useCurrentFrame } from 'motionrender/react';

export const config = { id: 'stop-go', width: 1920, height: 1080, fps: 30, durationInFrames: 120, background: '#0d1b2a', motionBlur: { samples: 6, shutter: 180 } };

const BEAT = 15, mix = (a: number, b: number, p: number) => a + (b - a) * p;
const ease = (v: number) => { const p = Math.min(1, Math.max(0, v)); return p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2; };

// The object's whole life: a full stop, then everything, then the o of Go. Each move starts on a beat.
const life = [{ at: 0, dur: 1, x: 1236, y: 648, r: 34 }, { at: BEAT * 3, dur: BEAT, x: 960, y: 540, r: 1200 }, { at: BEAT * 4, dur: BEAT, x: 1130, y: 540, r: 180 }];
const object = (f: number) => life.slice(1).reduce((o, k) => { const p = ease((f - k.at) / k.dur); return { x: mix(o.x, k.x, p), y: mix(o.y, k.y, p), r: mix(o.r, k.r, p) }; }, life[0]!);

export default function StopGo() {
  const f = useCurrentFrame(), dot = object(f), covered = f >= BEAT * 4;   // the frame is all gold here, so the words can change unseen
  const drop = 1 - springValue({ frame: f + 6, preset: 'bouncy' });
  const type = { fontFamily: 'Manrope, sans-serif', fontWeight: 800, letterSpacing: -14, fill: '#f4f1ea', textAnchor: 'end' as const };
  return <AbsoluteFill><svg width={1920} height={1080} viewBox="0 0 1920 1080">
    {covered ? <text {...type} x={940} y={720} fontSize={560}>G</text> : <text {...type} x={1200} y={682} fontSize={320}>Stop</text>}
    <circle cx={dot.x} cy={dot.y - drop * 300} r={dot.r} fill="#e0b13b" />
  </svg></AbsoluteFill>;
}
```

## Before you call it done

- Cover the words. Can you still tell what it is about?
- Swap in a competitor's name. If the film still works, it is a template: go back to the three ideas.
- Take away the slide furniture: counters ("02 / 05"), scene names, corner labels, progress bars, a small line in capitals above a headline.
- End once. Hold the last picture until its line has been read, about a second or two, and stop.
- Look at the frames between scenes, not only at the scenes: `mr make` draws a strip around each named cut.
- Is every line whole and still for long enough, and does nothing pass over a name or a label?
