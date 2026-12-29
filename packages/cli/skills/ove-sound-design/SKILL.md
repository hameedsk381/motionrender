---
name: ove-sound-design
description: Design and verify narration, music, sound effects, ducking, and loudness for a MotionRender video. Use when audio needs intentional timing or mix quality, not merely an exported soundtrack.
---

# Sound design and mix

Use only audio the user supplied, owns, or is licensed to use. Treat narration intelligibility as more important than music and effects.

## Establish the audio plan

Identify narration, music bed, transitions, and emphasis moments before assigning sounds. Place effects at semantic events—a reveal, completed action, or transition—not on every animation. Prefer silence when it improves the next spoken or visual beat.

For narration and word timing, read `ove-voiceover-captions`. Add audio in the source video with explicit start/end frames, fades, and volume. In `video.tsx` that is `<Sequence from={48} durationInFrames={30}><Audio src="sfx:thump" volume={0.6} /></Sequence>`. Keep the music bed lower than narration; do not assume a fixed level works for every recording.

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
