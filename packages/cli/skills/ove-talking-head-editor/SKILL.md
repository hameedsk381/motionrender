---
name: ove-talking-head-editor
description: Turn user-provided talking-head footage into an editable, captioned MotionRender short or reel. Use for interviews, tutorials, webinars, and creator clips; do not alter meaning or fabricate statements.
---

# Talking-head editing

The speaker and their meaning are primary. Preserve the intended statement, identify every source clip, and obtain approval before removing material that could change context.

## Build an editable project

Start with the supplied recording:

```sh
mr ai edit input.mp4 --out reel-dir --max-silence 0.5
```

For a longer recording with several possible clips, use:

```sh
mr ai shorts recording.mp4 --out shorts-dir --count 3 --min 15 --max 60
```

These commands transcribe speech, remove routine pauses and fillers, create captions by default, and leave an editable project. Review the transcript and cuts before embellishing them. Use `--keep-fillers` when a speaker's natural voice matters, and `--no-captions` only when captions are intentionally deferred.

If the recording has hum or street noise, or needs a crop that follows the face, clean a copy first with `ove-footage` and edit that.

## Edit with purpose

Cut only for pace, clarity, errors, or a stated duration. Use B-roll, punch-ins, and overlays to clarify the spoken point; never use them to imply something the speaker did not say. Keep captions synchronized with the audio and out of platform safe zones.

When visual polish needs a richer layout, add a React scene or composition layer after the base edit. Keep original footage, transcript, and edit decisions together so another editor can audit them.

## Finish a talking-head edit

1. Save the rough cut as the baseline. TinyASR transcribes on this computer, with no key, but it leaves out most "um"s, so they are not cut. To cut fillers locally, use `--local-transcription` (Whisper) after caching the model (see `docs/ai.md`). Read the transcript against the audio before styling captions. To reuse corrected source timings, pass `--transcript words.json`; add `--corrected-text exact-line.txt` only for corrections that preserve word count and order.
2. Keep one continuous dialogue track across visual switches. Choose full camera for the speaker, split layout when a graphic clarifies the point, and a cutaway when the visual gives the viewer something new to see. Position a switch at the relevant word in the **edited** captions timeline so it stays in sync after cuts.
3. In a MotionRender source checkout, `scripts/reframe-phone.py` can produce an editable crop for short upright one-speaker footage. `scripts/talking-head-layouts.mjs` can build the three layouts from a cue config, reviewed captions, and the crop project. Use `examples/phone-mic-edit/layouts/README.md` for the config and commands.
4. Render the baseline and the finished edit with the same canvas and dialogue level. Watch both at normal speed. Check whether each graphic clarifies the spoken point, whether the crop stays steady through camera movement, and whether the caption highlight and visual cue land on the intended word.

## Verify

Read the rendered transcript once, then run `mr review` and inspect the contact sheet. Render a draft and watch it at normal speed for caption timing, jump-cut rhythm, subject framing, and audio continuity before final output.
