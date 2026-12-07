# Local editing harness prototype

From the source checkout, run the two stages with Node and FFmpeg:

```sh
node scripts/editing-harness.mjs prepare paths.json artifacts/edit
node scripts/editing-harness.mjs finish artifacts/edit --reviewed
```

An agent or an editor supplies the input config. Resolve paths relative to that config:

```json
{
  "clip": "take.mp4",
  "transcript": "source-words.json",
  "correctedText": "exact-line.txt",
  "cues": [
    { "seconds": 0, "layout": "camera" },
    { "word": "example", "layout": "split", "title": "An example" }
  ]
}
```

Omit `transcript` and `correctedText` to use the cached local Whisper backend described in `docs/ai.md`.
Optional settings include `language`, `width`, `height`, `maxSilence`, and a `broll` file
(`brollType: "video"` for video). Add `faceModel` pointing to local BlazeFace weights to use the
MediaPipe crop prototype on the edited portrait take (up to 30 seconds, with MediaPipe already cached in uv).

`prepare` writes an editable rough project and `edit-plan.json` with source and edited cut ranges.
Local ASR output is marked unverified, and every source word is counted for review. The plan lists
local model confidence scores below 0.6 as a cue for where to listen first. Confirm
`rough/assets/edit-captions.json` against the speech. If a correction changes where the cuts should fall,
edit the source word timings and rerun preparation in a new output directory. Edit the layout cues in
`edit-plan.json` as needed. Invoke `finish --reviewed` after that review.

`finish` resolves word cues from the edited transcript and produces `baseline.mp4`, `finished.json`,
and `finished.mp4`. Both outputs share the rough-cut timeline, and the finished version carries one
continuous dialogue track across layout changes. The harness executes an explicit editorial plan; the agent
or editor decides which claims, clips, and spoken beats deserve emphasis.
