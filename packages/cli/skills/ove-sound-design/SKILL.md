---
name: ove-sound-design
description: Design and verify narration, music, sound effects, ducking, and loudness for a MotionRender video. Use when audio needs intentional timing or mix quality, not merely an exported soundtrack.
---

# Sound design and mix

Use only audio the user supplied, owns, or is licensed to use. Treat narration intelligibility as more important than music and effects.

## Establish the audio plan

Identify narration, music bed, transitions, and emphasis moments before assigning sounds. Place effects at semantic events—a reveal, completed action, or transition—not on every animation. Prefer silence when it improves the next spoken or visual beat.

For narration and word timing, read `ove-voiceover-captions`. Add audio in the source video with explicit start/end frames, fades, and volume. In `video.tsx` that is `<Sequence from={48} durationInFrames={30}><Audio src="sfx:thump" volume={0.6} /></Sequence>`. Keep the music bed lower than narration; do not assume a fixed level works for every recording.

## Pick a built-in sound

Two kinds play by name, with no file to fetch. The **synthesised** ones suit motion and type: `whoosh`, `pop`, `click`, `tick`, `thump`, `impact`, `ding`, `riser`, `shimmer`, `sparkle`, and the beds `ambient-pad`, `bed-calm`, `bed-pulse`. The **recorded** ones suit a real thing on screen, so choose by what the viewer sees, and give the `<Sequence>` at least the length shown:

| Sound | What it is | Length |
|---|---|---|
| `sfx:switch` | a light switch or a hard button | 0.21 s |
| `sfx:toggle` | a setting turned on or off | 0.11 s |
| `sfx:select` | an option picked | 0.23 s |
| `sfx:confirm` | something worked | 0.54 s |
| `sfx:error` | something did not work | 0.1 s |
| `sfx:drop` | a small thing lands or arrives | 0.28 s |
| `sfx:page-turn` | a page turned | 0.4 s |
| `sfx:paper` | a sheet handled | 0.57 s |
| `sfx:book-close` | a book shut | 0.18 s |
| `sfx:book-down` | a book put on a table | 0.26 s |
| `sfx:scribble` | a scratch or a pen stroke | 0.31 s |
| `sfx:cloth` | fabric moved | 0.36 s |
| `sfx:coins` | coins | 0.72 s |
| `sfx:keys` | keys or a small lock | 0.38 s |
| `sfx:latch` | a metal catch clicks | 0.22 s |
| `sfx:glass` | glass touched | 0.14 s |
| `sfx:dishes` | plates and cutlery | 0.63 s |
| `sfx:pot` | a metal pot | 0.83 s |
| `sfx:chop` | a knife on a board | 0.21 s |
| `sfx:slice` | a blade drawn or a cut | 0.4 s |
| `sfx:stones` | small stones | 0.42 s |
| `sfx:spring` | a spring | 1.17 s |
| `sfx:bell` | a small bell | 1.26 s |
| `sfx:gong` | a deep struck bowl or gong | 1.42 s |
| `sfx:knock` | a knock on wood | 0.27 s |
| `sfx:wood` | wood against wood | 0.14 s |
| `sfx:metal-hit` | metal struck | 0.71 s |
| `sfx:hit` | a short solid hit | 0.27 s |
| `sfx:slam` | a heavy slam | 0.49 s |
| `sfx:door-open` | a door opened | 0.89 s |
| `sfx:door-close` | a door closed | 0.69 s |
| `sfx:creak` | an old hinge | 0.79 s |
| `sfx:footstep` | one step | 0.22 s |
| `sfx:footstep-wood` | one step on boards | 0.12 s |
| `sfx:footstep-wet` | one step on wet ground | 0.35 s |
| `sfx:splash` | a splash | 0.55 s |
| `sfx:plop` | a drop falls in water | 0.22 s |
| `sfx:air` | a rush of air | 1.01 s |
| `sfx:thunder` | distant thunder | 4.32 s |
| `sfx:water-loop` | running water | 9.19 s |
| `sfx:street-loop` | traffic on a road | 16.15 s |
| `sfx:building-site-loop` | a building site | 14.02 s |
| `sfx:room-loop` | a quiet background | 9.62 s |
| `sfx:machine-loop` | a machine running | 10.13 s |

The `-loop` ones are backgrounds: `<Audio src="sfx:water-loop" loop volume={0.2} />`, from the first frame of the place to its last, under everything else. A recorded sound with no cause in the picture is worse than none: no footsteps without feet. Repeating one recording quickly sounds like a machine, so vary `volume` and `playbackRate` a little (0.94 to 1.06). All of them are free to use in paid work, with no credit needed.

Set `export.loudness` deliberately: `-16` LUFS is a useful general target, while `-14` suits many vertical social deliveries. Preserve the user's requested delivery spec if it differs.

## Give the sound a shape

- One to three moments earn a real hit: the turn, the reveal, the name. A hit on every cut and every word is noise.
- A hit needs a visible cause on the same frame. Put the picture's landing and the sound on one constant (`BEAT * 8`), not on two numbers.
- Thin the music out, or stop it, just before the biggest moment, and let it change when the story turns. One loop at one level from start to end sounds like a template.
- The music ends with the picture: no cut-off phrase, no silent tail.
- `mr make video.tsx --draft` listens to the finished file and notes when hardly any cut lands on a sound.

## Check the mix

Run `mr review video.tsx --output review.png`; it reports problematic loudness, clipping, and sounds cut off by scene boundaries. Render a draft and listen on headphones and laptop speakers. Check that dialogue stays intelligible, effect timing matches frames, fades are clean, and silence is intentional.

Use `mr soundtrack video.mp4 --audio revised.wav --output revised.mp4` only when replacing a completed soundtrack with a separately approved mix. It is not a substitute for checking sync and loudness.
