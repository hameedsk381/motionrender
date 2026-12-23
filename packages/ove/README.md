# motionrender

A frame-deterministic motion graphics video engine. A video is a React component (`video.tsx`), written for its subject; MotionRender renders it in headless Chromium and encodes it with FFmpeg to MP4 (H.264/H.265), WebM (VP9, with transparency), MOV (ProRes), GIF or a folder of PNG frames, and checks the design (type sizes, contrast, safe zones, missing pictures, empty frames) and the finished file before you hand it over. It is made to be driven by an AI agent: `mr init` writes the instructions and skills, and there is an MCP server.

## Requirements

- Node.js 22 or later.
- FFmpeg with ffprobe, on `PATH` (or set `OVE_FFMPEG_PATH` and `OVE_FFPROBE_PATH`).
- `esbuild`, `react` and `react-dom` in your project, for videos written as React: `npm install --save-dev esbuild react react-dom`.
- Chromium for Playwright: `npx playwright install chromium`. On Windows an installed Google Chrome is used if present; `OVE_CHROMIUM_EXECUTABLE` picks a specific browser.

## Command line

```sh
npm install motionrender
npx motionrender init my-video                      # a code-first project: video.tsx, the agent instructions and skills
cd my-video && npm install --save-dev esbuild react react-dom && cd ..   # once: the build needs them
npx motionrender make my-video/video.tsx            # builds it, checks the design, draws one contact sheet (review.png)
npx motionrender render my-video/video.tsx --output out.mp4
```

While you work, `npx motionrender dev my-video/video.tsx` previews it and reloads on every save. With no coding agent, `npx motionrender agent "<brief>" my-film` writes a film with a model key of yours.

**0.15 makes custom films only.** Blocks, explainer scripts, video plans and templates are gone; an older project still builds with `motionrender@0.14.1`, and `mr convert composition.json` turns an old composition into a `video.tsx`.

You can use `motionrender`, `mr`, or `ove` interchangeably:
`npx motionrender` lists every command: `init`, `schema`, `doctor`, `browser install`, `dev` (live preview with audio), `make`, `render` (formats, codecs, transparency, frame ranges, batch rendering), `agent`, `voice`, `facts`, `guide` and `ai studio`.

## Node API

Build the video once, then render it from Node:

```sh
npx motionrender build my-video/video.tsx --output my-video/built.json
```

```js
import { loadCompositionFile, renderMedia, renderStill } from 'motionrender';

const { composition, baseDir } = await loadCompositionFile('my-video/built.json');

await renderMedia(composition, {
  baseDir,
  allowCode: true,                   // a video.tsx is a program: only for files you trust
  output: 'out/hello.webm',          // format follows the extension: .mp4 .webm .mov .gif, or no extension for PNG frames
  transparent: true,                 // webm, mov and png only
  frameRange: [0, 89],               // optional, inclusive
  onProgress: ({ rendered, total }) => console.log(`${rendered}/${total}`),
  signal: AbortSignal.timeout(60_000),
});

const png = await renderStill(composition, { baseDir, frame: 45, allowCode: true }); // a Buffer
```

## React Videos & Builder

```js
import { AbsoluteFill, Scene, Series, interpolate, spring, useCurrentFrame, useVideoConfig } from 'motionrender/react';
import { createVideo, text, rect, sample } from 'motionrender/builder';
```

`<Scene from={24} durationInFrames={32} fadeIn={6} fadeOut={6}>` fades its React visuals. Audio cues in adjacent sequences can reuse the same source. Give cues distinct `name` values if they reuse the same JSX position and sequence start.

`mr review video.tsx --target web` uses web type sizing and omits social feed UI bands. The default target is `social`.

## Player (browser)

```js
import { createPlayer } from 'motionrender/player';
const player = await createPlayer(document.querySelector('#video'), { composition, assetBase: '/media/', controls: true });
```

Plays a composition live in any page with sound, drawn by the same code as the renderer. `play`, `pause`, `seek`, `setValues`, `destroy`, and `frame`/`play`/`pause`/`ended`/`error` events.

## For coding agents

`mr init` and `mr setup` write AGENTS.md, the MCP config and 25 skills. `npx motionrender mcp` starts the MCP server; `npx motionrender mcp --config all` prints the config for each client.

MIT licensed.
