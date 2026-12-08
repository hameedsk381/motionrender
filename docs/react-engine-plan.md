# MotionRender without composition JSON: React files as the video

## Context

Today a `video.tsx` is the default way to write a video, but it is not what the engine renders. `buildReact` (`packages/cli/src/build.ts`) turns it into a hidden `.motionrender/composition.json`: one scene, one `react` layer, plus audio and video layers found by rendering the component in Node for every frame. The renderer, review, audio mixing, captions, batch, distributed workers, jobs, the API and the Player all read that JSON model, and 63 blocks, the AI composer, the explainer pipeline, starters, examples and docs still author JSON directly.

Decision (December 2026): work like HyperFrames does with HTML. The React file is the video and the engine renders it directly. JSON compositions are removed from authoring and from the engine; JSON blocks, examples and explainer scripts are converted to React; old `composition.json` files stop rendering (with a clear migration message).

## Target architecture: the VideoProgram

A new package `packages/program` owns the build (moved out of `cli/src/build.ts`) and the type the engine renders:

```ts
type VideoProgram = {
  source; baseDir; bundle /* browser IIFE */; bundleHash;
  config: { id; name; width; height; fps; durationFrames; background?; grain?; texture?; motionBlur?; export: ExportSettings; assets: Asset[] };
  props; propsSchema?;              // from `export const schema`: what batch rows and editors fill in
  manifest: {
    media: MediaClip[];             // <Audio>/<Video>: src, from/to, trim, rate, loop, volume (number or sampled keyframes), fades, duck, layer, box
    captions: CaptionTrack[];       // <Captions words>: word timings in frames
    markers: Marker[];              // <Scene>/<Sequence>/useMarker: scene starts, cuts, transitions, beats, storyboard checkpoints
  };
};
```

- **Discovery replaces the per-frame Node scan.** `Audio`, `Video`, `Captions`, `Sequence`/`Series`/`Loop` and a new `<Scene>` register into `globalThis.__oveRegistry`. In discovery mode, sequences render all children with their absolute window, so one render in a page yields the whole manifest. Volume functions are sampled into keyframes. A safety net compares against ~16 normal renders and falls back to a full in-page scan (with a warning) when media is gated on the frame.
- **Renderer:** `createRenderer(program)` keeps the `Renderer` interface (`renderFrame`, `inspectFrame`, `contactSheet`). Each frame mounts the bundle in the page (the existing live path in `canvas-runtime.js`), snapshots it, and paints through the existing foreignObject → canvas path with background, texture, grain and motion blur (subframes as fractional frames). `evaluateFrame`/`toDrawOperations` are no longer involved. The hold-key reuse moves into the page (hash of the snapshot HTML + clip frames).
- **Footage stays exact:** `<Video>` renders a placeholder box; the page draws the decoded JPEG frame (existing `prepareVideos`/`videoFrameIndex`) into that box, behind or above the snapshot, or inline when stacking requires it.
- **What carries over unchanged:** `inspectFrame` text/image/SVG reports (already read live React), the review checks built on rendered frames, FFmpeg encoding, BT.709, the page pool, contact and seam sheets.

## Phases

Each phase leaves the tests green and ships on its own branch.

| Phase | Delivers | Main files | Can run beside |
|---|---|---|---|
| **P0 Program contract** | `packages/program` (types, `loadProgram`, build moved from `cli/src/build.ts`); registry + discovery in `packages/react/src`; `packages/renderer/src/discover.ts`; a temporary `programToComposition()` so everything still works | react, renderer, new program pkg, cli/build.ts | — |
| **P1 Direct renderer** | `createRenderer(program)`; `core/audio.ts` `planAudio(clips, export)`; `renderMedia`/`renderStill` take a program; `mr make/render/still/review` on `.tsx` stop writing composition.json | renderer, graphics runtime, core index/audio | — |
| **P2a Content to React** | 63 blocks → parametric components in `packages/blocks` (~8 family components first; the 7 fx-bundle blocks first); themes → TS looks; examples → `video.tsx`; `starter-react` becomes the `init` default; explainer becomes React components (`<Explainer look><Stat …/></Explainer>`) from the existing `explainer-view.ts` drawings | packages/blocks (new), cli blocks/themes/starters, examples, react explainer | P2b |
| **P2b Consumers on the manifest** | review scene/seam/caption/sound checks from markers/captions/media; batch rows → props checked against `propsSchema`; distributed workers ship `{bundle, props, manifest, assets}`; jobs render/thumbnail/review | core review/distributed, cli worker, ai/batch, jobs | P2a |
| **P3a Producers write React** | AI composer (`compose.ts`, `refineVideo`, `edit.ts`, `shorts.ts`, `project.ts`) writes `video.tsx` + `props.json`; narration writes caption words into props | packages/ai, core explainer | P3b |
| **P3b Surfaces** | MCP tools take `video.tsx`; Player mounts the bundle; dev server/studio edit props with hot rebuild; `services/api` and `packages/storage` store `video.tsx` | cli mcp/dev/studio, player, services/api, storage | P3a |
| **P4 Removal** | delete `packages/timeline`, `packages/builder`, JSON layer drawing in `graphics` and `canvas-runtime.js` (keep html, report, grain, texture, footage), `adaptCompositionAspect` (→ `export const variants` read through `useVideoConfig`), `cachedSceneFrames`, JSON blocks/starter, `compositionJsonSchema`, `loadComposition`; Lottie, p5, shader and 3D return as React components; `.json` input fails with a migration message | graphics, renderer, schema, core, cli | — |
| **P5 Docs and skills** | README, AGENTS.md, `docs/ai.md`, the motionrender and ove-* skills, guides, published copies in `packages/ove` | docs, skills | — |

Order: P0 → P1 → (P2a ∥ P2b) → (P3a ∥ P3b) → P4 → P5. P2a must finish while the old engine exists, because each converted block is checked against its JSON original.

## What survives in `@ove/schema`

Kept: `ExportSettings`, the `Asset` type, `captions.ts` (SRT/VTT → words), `palette.ts`, `explainer-looks.ts`, design tokens, explainer scene-data types, planning/storyboard types. Removed: `Composition`, scenes, the layer unions and their keyframes, `compositionJsonSchema`, `loadComposition`, `expression.ts`, `{{variables}}` (replaced by props + `propsSchema`), and the layer helpers (`fold`, `split`, `route`).

## Hardest parts and how each is handled

- **Footage position and stacking:** placeholders give the live layout; a clip under a non-affine transform is drawn inline automatically. Unit tests for each trim/rate/loop combination.
- **Audio envelopes:** volume functions must be pure functions of the frame; sampled at discovery and spot-checked at render.
- **Discovery missing media:** the safety-net comparison and full-scan fallback, with the mode logged.
- **Motion blur cost:** N mounts per frame; identical subframes skipped; blur stays opt-in.
- **Frame reuse:** measure the snapshot cost on url-shortener and uber-heatmap (56% / 37% reuse today) before and after.
- **Explainer timing parity:** compare contact sheets for all 15 looks between the JSON and React builds.
- **63 blocks:** the largest manual job; family components plus side-by-side contact sheets against the JSON originals.
- **Determinism of live mounts:** seed `Math.random` and freeze `Date` per frame in the page; keep the self-clocked-library warnings.

## Verification

- P0: the discovered manifest equals the old Node scan for every `video.tsx` in examples and showcase.
- P1: golden-frame comparison (old path vs direct path) on the React examples within a set tolerance; identical audio mix hashes; `mr make` and `mr render` on the starter and showcase videos.
- P2a: contact sheet per block, old vs new, with a visual-difference score; any over the threshold is reviewed by eye.
- P2b/P3: review, batch, worker and MCP tests rewritten against fixture programs; the agent evaluation (`scripts/agent-eval.mjs --selftest`, then a Claude and a Codex run) on the new surface.
- P4: the full unit and integration suites; `.json` input gives the migration message; package build and a global-install smoke test.

## Size

This is the largest change the project has made: roughly 150 test files touch the JSON model, and `@ove/schema` is imported by about 70 source files. Expect several working sessions per phase for P2a (blocks) and P3 (AI composer and surfaces); P0 and P1 are the critical path and should be done first, in one focused stretch.

## Status

- **P0 (done, December 2026):** `packages/program` (types, `scanMedia`, `buildManifest`, `clipsToLayers`); discovery in `@ove/react` (`useDiscovery`, windows through Sequence, Series, Loop, timed AbsoluteFill; Audio, Video, Captions and named scenes register); `__discover` in the Node build and `window.__oveReactDiscover` in the page bundle; the build uses discovery, checks it against ordinary renders at the frames where something starts or stops, and falls back to the old scan of every frame (`MR_SCAN_MEDIA=all` forces it). Found identical to the scan, with byte-identical composition files, on all 12 buildable `video.tsx` files.
- **P1a (done):** a `.tsx` no longer produces `composition.json`: the build writes the bundle and `manifest.json` into `.motionrender/` and hands the composition over in memory (`buildReact(..., { emit: 'program' })`, `buildVideoSource`). `mr make` reports the `.tsx` as what it built. `MR_WRITE_COMPOSITION=1` writes the file anyway (debugging, the evaluation judge).
- **P2b, first slice (done; ahead of P1b):** consumers read the manifest. `mr captions video.tsx` writes a subtitle file from the video's `<Captions>` components (placed in the whole video, each line cut where its Sequence ends); `mr review` and `mr make` draw the seam strip around the cuts between named scenes and run the caption speed and flash checks on those lines (review options `cuts` and `captionCues`). A React video has one composition scene, so neither was possible before.
- **P1b (moved later, just before P4):** `createRenderer(program)` drawing the bundle without `evaluateFrame`/`toDrawOperations`, the in-page hold key, footage placeholders, `planAudio` from clips, and renderMedia/renderStill taking a program. It is purely internal: nothing else depends on it until the JSON model is deleted in P4, while the manifest consumers (P2b) and the content conversion (P2a) do not wait for it. Checked frame by frame and by audio-mix hash against the current path when it is done.
- **Still to do in P2b:** review's scene checks (uniform scenes, mixed transitions, continuity), sound-cut and audio from the clip list, batch rows as props, workers shipping the bundle.
- **P2a, first slice (done):** the blocks are React. `@ove/react` gains `ThemeProvider`/`useTheme` (a look by name or tokens; the tokens come from `@ove/schema` `lookTokens`) and `Layers` (layer data drawn by React: sounds and footage in the list become `<Audio>`/`<Video>`, so discovery finds them). `scripts/blocks-to-react.mjs` turns a block's JSON into a component (its `{{…}}` expressions are already JavaScript and carry over unchanged; `if`, `repeat`/`each` become conditionals and `flatMap` with `index` and `count`): 56 of the 63 blocks are in `packages/blocks/src`. `mr add <block> [folder]` copies a block's source into the project's `blocks/` folder (pointed at `motionrender/react`, refuses to overwrite your edits) and prints how to use it; `mr add <block> <composition.json>` still adds the JSON block until P4. `scripts/blocks-parity.ts` draws each block the old way and the new way at three frames and compares them (SSIM, plus the sounds each finds): 37 of 56 match at 0.97 or better; the other 19 differ only in the headline typeface (the old canvas drawing falls back to a serif face when a block asks for a heavier weight than the font has; React keeps the intended sans), except `fx-grade-look`, which needs colour grading.
- **Review, found while converting:** the ground behind a text is now found when it is a shape drawn behind it (a button, a badge, a card made of a rectangle or circle) and when a block's full-frame background rectangle is the ground; both gave false contrast warnings (11 became 3 on a three-block video, all remaining ones real). A component that throws while rendering in Node now says so even when it uses no Audio or Video.
- **Still to do in P2a:** the 7 blocks that wrap a React effects bundle (`fx-counter-hero`, `fx-glass-cards`, `fx-highlighter`, `fx-progress-ring`, `fx-stats-split`, `fx-strike-rewrite`, `fx-timeline`: written by hand on the existing `fx.tsx` components), colour grading for `fx-grade-look`, matte and path-trim layers in `Layers`, the block `transition` metadata as a scene wrapper, a fitting rule for long values in `big-stat`, themes as `ThemeProvider` in the skills and docs, and deleting the JSON blocks (P4).
- **P3b, first slice (done):** the MCP tools `render_video`, `render_still`, `review_video`, `validate` and `inspect` take a `video.tsx` (built in memory, run with its own code allowed, as `mr` does); `review_video` uses the video's named scenes and captions; `inspect` also says what the video contains. An agent finishes a video through MCP without a composition file.
