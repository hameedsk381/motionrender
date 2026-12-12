---
name: ove-agent
description: Autonomous AI motion graphics director that generates, compiles, and self-corrects broadcast-quality React video components from a plain-text brief. Supports vertical reel auto-detection, brand pack tokens, visual self-healing review, and multi-provider LLM backends.
---

# `ove agent` — Autonomous Video Agent

The `ove agent` command runs an autonomous AI loop that:

1. **Directs** the video before any code: a concept, art direction, palette, type, motion language, sound and a beat structure, saved as `direction.json` next to the component.
2. **Generates** a complete `video.tsx` React component that realizes the direction, using an LLM provider.
3. **Compiles** it with esbuild via the `buildReact` helper.
4. **Self-corrects** on compiler errors (three attempts for the build and its review together), feeding the error back to the model.
5. **Checks the build** once it compiles: the full design review (clipped or off-frame text, contrast, overlaps, long still stretches), four rendered frames at 15, 40, 65 and 90% compared so a video that shows one picture throughout is caught, the requested duration, and any copy the brief requires. Errors go back to the model, with the contact sheet when it can read images.
6. **Art-director pass** (up to 2 rewrites): a model that can read images looks at a settled frame of each scene and scores the craft from 1 to 10 against the brief and the direction. Below 8, or with a problem that matters, it goes back as concrete fixes; a rewrite that does not build or fails the review is dropped, so this can only improve the result. It needs an image-reading model (`anthropic`, `google`, `openai` gpt-4 or later, or the `freellmapi` gateway, which `FREELLMAPI_API_KEY` also makes available to other providers); with none it says so and is skipped. `OVE_AI_CRITIQUE=0` turns it off.
7. **Renders** the final MP4 with headless Chromium (unless `--no-render` is passed).

Auto-detects vertical reel format when the brief contains keywords: `reel`, `short`, `9:16`, `viral`, `tiktok`, `instagram`, `shorts`, `reels`, `vertical`.

## Usage

```sh
ove agent "<brief>" [dir] [options]
```

## CLI Options

| Option | Description | Default |
|--------|-------------|---------|
| `--url <website>` | Ingest brand colors, logo and value propositions from a website URL | None |
| `--landscape` | Landscape 16:9 video for YouTube/Web (1920×1080) | Off (default: 9:16 reel) |
| `--duration <sec>` | Length in seconds | `6` |
| `--fps <number>` | Frames per second | `30` |
| `--no-render` | Generate and compile React code only; skip MP4 rendering | Off |
| `--no-plan` | Skip the route planner and always run the React agent loop | Off |
| `--no-direction` | Skip the creative-direction stage (one fewer model call) | Off |
| `--avoid <a,b>` | Project folders (or `direction.json` files) of videos already made: this one is steered away from their structure | None |
| `--provider <name>` | AI provider: `groq`, `freellmapi`, `openai`, `anthropic`, `google` (`mock` cannot write React: the agent stops and says so) | `groq` (the gateway if only its key is set) |
| `--model <id>` | Model ID override (passed to the selected provider) | Provider default |

## Running the loop on a video that already exists

`ove agent` writes a new video. To check and improve one that is already there (yours, an agent's, or last week's), use the same loop as one command:

```sh
mr polish my-video/video.tsx --brief "what the video is for"        # up to 3 edits
mr polish my-video/video.tsx --no-look                            # the mechanical review only (no image model needed)
```

It builds and reviews the video; on errors it asks the model to fix exactly those; once the review is clean, an image-reading model looks at rendered frames and, if it has notes, the model edits again. An edit is kept only if the video still builds and has fewer review errors, and a critique that scores lower than the version before undoes the edit that caused it, so a run never leaves the file worse than it found it. It needs a text model (and, to look, one that reads images); an agent with no key does the same by hand with `mr make video.tsx` and reading the contact sheet.

## Brand Pack API

Pass brand tokens programmatically via the `brand` field in `AgentOptions` to lock the LLM to your design system:

```ts
import type { BrandPack } from '@ove/ai';

export type BrandColor = {
  primary: string;
  secondary?: string;
  accent?: string;
  background?: string;
  text?: string;
};

export type BrandFont = {
  heading?: string;
  body?: string;
};

export type BrandPack = {
  colors?: BrandColor;
  fonts?: BrandFont;
  logo?: string;    // file path or URL
  name?: string;    // brand name to include in copy
  style?: string;   // free-text style notes e.g. "minimalist", "playful tech"
};
```

When a brand pack is supplied, the agent appends a **Brand Tokens** section to its system prompt instructing the LLM to use *only* those colors and fonts.

## Creative direction API

The direction stage runs by default and costs one model call. Pass `direction: false` to skip it, or supply your own decision:

```ts
await runVideoAgent(provider, {
  brief: 'A 15-second film for a ceramic studio',
  dir: './ceramics',
  direction: {
    concept: 'Clay turning into light',
    art: 'Warm matte surfaces, a single window light, hands only',
    type: { display: 'Fraunces', body: 'Source Sans 3' },
    palette: { bg: '#17100c', text: '#f4ece1', accent: '#d08a52' },
    motion: 'The wheel turns; the camera holds still and lets the form move',
    structure: [{ name: 'Wheel', seconds: 15, idea: 'A pot rises out of a turning disc' }],
    avoid: ['glass cards', 'bento grids'],
  },
}, buildReact);
```

Fonts in a direction must be families bundled with the renderer (Inter, Space Grotesk, Fraunces, Archivo, Source Sans 3); anything else is dropped rather than rendered with a fallback face. A direction the model cannot produce is reported and the video is still built from the brief alone.

## Examples

### 1. Reel Auto-Detection (keyword in brief)

The brief contains "TikTok", so the agent auto-selects 9:16 vertical reel format with safe-zone rules:

```sh
ove agent "A viral TikTok promo for our new AI coding assistant — punchy, neon, fast cuts" ./my-reel
```

The agent will use 1080×1920 and keep titles, captions and calls to action inside the platform safe zones. No component is required: the direction decides the composition, and `@ove/react` is offered as an optional toolkit.

### 2. Brand Pack (programmatic API)

Wire up brand tokens when calling `runVideoAgent` directly:

```ts
import { runVideoAgent } from '@ove/ai';
import { createProvider } from '@ove/ai';
import { buildReact } from '@ove/cli/build';

const provider = createProvider({ provider: 'anthropic' });

await runVideoAgent(provider, {
  brief: 'Product launch video for Acme SaaS — showcase the dashboard speed',
  dir: './acme-launch',
  format: 'landscape',
  durationSeconds: 10,
  brand: {
    name: 'Acme',
    colors: {
      primary: '#2f5bff',     // the brand's own colours; with none, start from a palette preset (mr palette)
      secondary: '#b893ff',
      accent: '#ffb020',
      background: '#0a0e17',  // a tinted near-black, never #000
      text: '#eff2f9',        // a tinted off-white, never #fff
    },
    fonts: { heading: 'Space Grotesk', body: 'Inter' },
    style: 'minimalist, modern SaaS, dark mode',
  },
  onProgress: msg => console.log(msg),
}, buildReact);
```

### 3. Landscape Video (explicit flag)

Force landscape 16:9 format regardless of brief content:

```sh
ove agent "Modern SaaS product demo showing 10x speed improvements" ./saas-demo --landscape --duration 12 --fps 30
```

After generation, preview and render manually:

```sh
ove still ./saas-demo/composition.json --allow-code --frame 30 --output preview.png
ove review ./saas-demo/composition.json --output review.png
ove render ./saas-demo/composition.json --allow-code --output out.mp4
ove build ./saas-demo/video.tsx --output ./saas-demo/video.bundle.js
```

## Valid `ove` Commands Reference

The following commands are available in the MotionRender CLI:

- `ove agent` — Autonomous AI video agent (this skill)
- `ove render` — Render a composition to MP4/WebM/GIF
- `ove review` — Sample frames and check for design issues; produces a contact sheet
- `ove build` — Compile a React video component with esbuild
- `ove still` — Render a single frame as PNG

## Notes

- The agent uses up to 3 total attempts across both compile errors and visual review failures.
- Visual self-healing only runs when `buildHelper` is provided (CLI mode); in standalone API mode it is skipped.
- The `--no-plan` flag bypasses the route planner and always uses the React code loop.
- The creative-direction stage is saved as `direction.json`; edit and re-run with `direction: { … }` to guide the component yourself.
- Safe-zone auto-enforcement applies only when the reel format is auto-detected (not when `--landscape` is set explicitly).
