# MotionRender

[![npm](https://img.shields.io/npm/v/motionrender)](https://www.npmjs.com/package/motionrender) [![licence: MIT](https://img.shields.io/badge/licence-MIT-blue)](LICENSE)

An independent, frame-deterministic motion graphics video engine. A video is a React component (`video.tsx`): MotionRender builds it, draws each frame in Chromium, and streams the frames into FFmpeg for MP4 (H.264/H.265), WebM (VP9, with transparency), MOV (ProRes), GIF or PNG frames.

## Why MotionRender

- **Frame-exact.** Every frame is a pure function of time, so a render is reproducible. AI runs before rendering, never inside it.
- **Every video is its own code.** There are no ready-made scenes, blocks or templates: `video.tsx` is written for the subject, by you or by your agent.
- **No AI key needed with a coding agent.** The agent writes the video, so it is the model. `mr agent "<brief>"` writes one without a coding agent, and needs a model key.
- **A design review that blocks bad output.** Text cut off, too small to read on a phone, or under the captions and the platform's controls is reported before anything renders.
- **Sourced facts.** `mr facts` looks up figures from Wikipedia, the World Bank and exchange rates (no key), and a script can carry its sources.
- **Built for agents.** An MCP server, agent skills and a one-command folder setup, below.
- **MIT licensed.**

### Use it with an agent

```sh
claude mcp add motionrender -- npx -y motionrender mcp      # Claude Code
npx -y motionrender mcp --config all                        # print the config for Claude Code, Claude Desktop, Codex and Cursor
npx -y motionrender setup .                                 # AGENTS.md, CLAUDE.md, MCP config and the skills, in this folder
```

See [AGENTS.md](AGENTS.md) for the tool list and the production loop.

![Refill, a 15 second film written as one video.tsx](site/media/refill-month.jpg)

## Quickstart

```sh
npx motionrender init my-video                    # a code-first project: video.tsx and the agent instructions
cd my-video && npm install --save-dev esbuild react react-dom && cd ..    # once: the build needs them
npx motionrender make my-video/video.tsx          # builds it, checks the design, draws one contact sheet
npx motionrender render my-video/video.tsx --output out.mp4
```

Then open `my-video` in your coding agent and describe the film you want. No coding agent? `npx motionrender agent "<brief>" my-film` directs and writes one with a model key, and `npx motionrender ai studio` does the same in a browser.

*(`mr` is the short form of `motionrender`; `ove` still works as an older alias.)*

## What changed in 0.15

**Custom films only.** Ready-made blocks, explainer scripts, video plans, launch-reel styles and the studio's templates are gone: every video is a `video.tsx` written for its subject. Each old command says what to do instead, and an older project still builds with `motionrender@0.14.1`. See the [changelog](CHANGELOG.md).

## Setup (Local Development)

Prerequisites: Node.js 22+, pnpm, and an FFmpeg build with libx264, libx265, libvpx-vp9, libopus and ProRes. Install dependencies then install Chromium:

```sh
pnpm install
pnpm exec playwright install chromium
pnpm test
```

## How a video is made

```tsx
import { AbsoluteFill, Audio, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from 'motionrender/react';

export const config = { id: 'promo', width: 1920, height: 1080, fps: 30, durationInFrames: 270, background: '#0b1020', export: { loudness: -14 } };

export default function Promo() {
  const frame = useCurrentFrame(), { fps } = useVideoConfig();
  const y = spring({ frame, fps, from: 60, to: 0 }), opacity = interpolate(frame, [0, 10], [0, 1]);
  return <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', color: '#fff', fontSize: 120, opacity, transform: `translateY(${y}px)` }}>
    Hello
    <Sequence from={4} durationInFrames={20}><Audio src="sfx:whoosh" /></Sequence>
  </AbsoluteFill>;
}
```

What is on screen is a function of the frame number, so the same file always gives the same frames. HTML, CSS, SVG, canvas and three.js all work, and npm libraries too (`mr guide libraries`). `<Audio>`, `<Video>`, `<Captions>` and named `<Sequence>`s are found from the component, so nothing describes the video a second time.

1. **`mr dev video.tsx`** previews it and reloads on every save. Press **Comment** and click the picture to say what should change there; `mr make` shows it to your agent with the exact moment and spot.
2. **`mr make video.tsx`** builds it, runs the design review and draws one contact sheet: every problem at once. Look at the sheet, fix, run it again.
   To have it checked against what you asked for as well, put a `brief.md` beside the video:

   ```md
   ## Must have
   - 1080x1920
   - 12 seconds
   - "{{name}}, from {{price}}"
   - no "free"
   ```

   A missing price is then an error, and `--batch` checks every row with its own values and leaves out one that fails. Lines it cannot check are listed for you.
3. **`mr make video.tsx --draft`** renders a quick half-size MP4 to see it move.
4. **`mr render video.tsx --output out.mp4`** renders the film. `.webm`, `.mov` and `.gif` work too, and a name with no extension gives PNG frames.

The build keeps its work in a hidden `.motionrender/` folder. A video.tsx is a program: render only files you trust.

**Fonts, sound and footage.** Twelve open-licence font families are built in, so videos look the same on every machine. `sfx:` names play built-in sounds: 13 synthesised ones (`sfx:whoosh`) and 44 recordings of real things (`sfx:page-turn`, `sfx:coins`, `sfx:water-loop`), free to use. `mr voice "<line>"` records a spoken line with word timings for `<Captions>` (free, needs internet), `mr stock "<search>"` fetches a photo or clip (needs a free Pixabay key), and `mr facts` looks up real figures with their sources. Footage plays with `<Video>`; a matte you make with another tool puts titles behind a person, and `mr track matte.mp4` follows the speaker for a label.

**Craft.** `mr guide film|floor|layout|pictures|narration|motion|libraries|design|reel` prints the guides the agent skills use.

## One video, many versions

`config.props` are the component's defaults. `--var name=value` sets one, and a JSON array renders one video per row:

```sh
mr render video.tsx --output sale.mp4 --var "title=Spring Sale"
mr render video.tsx --batch rows.json --output "out/{{name}}.mp4"      # [{ "name": "priya", "title": "Welcome, Priya" }, ...]
```

## An older composition.json

`composition.json` is no longer rendered from the command line. `mr convert composition.json` writes `video.tsx` and `props.json` beside it and leaves the old file alone. The studio still stores an editable canvas of layers as data, in `props.json`; `mr schema --layer text` prints that format.

## Distributed rendering

Split one render across machines running `mr worker`:

```sh
mr worker --port 4400 --token s3cret            # on each machine
mr render video.tsx --output out.mp4 --workers http://10.0.0.5:4400,http://10.0.0.6:4400 --token s3cret --chunk-size 60
```

The coordinator sends chunks of frames to free workers, retries a failed chunk elsewhere, joins the pieces without re-encoding and mixes the sound once. Workers listen on 127.0.0.1 unless given `--host`, and read media from the same paths as the coordinator, so use a shared drive. mp4, webm and mov only.

## AI-assisted authoring

The engine has no model in it. `mr agent` and `mr ai` are an optional layer that turns a brief into a `video.tsx` before anything renders, so the render stays reproducible.

```sh
export GROQ_API_KEY=gsk_...
mr agent "A 15 second launch film for a coffee subscription" out/coffee --landscape --duration 15
mr ai compose reels/spring --brief "Spring sale for a coffee brand" --kind reel --narration
mr ai refine reels/spring --instruction "Slow the ending down"
mr ai transcribe assets/voice.wav            # word-timed captions for a recording
mr ai studio                                 # the same in a browser, on your machine
```

`mr agent` first writes a direction (three shapes weighed, one chosen, with a thread that runs through the film), then the code, then checks its own frames and fixes what it finds. A price or customer count that is not in your brief is sent back, then removed. `mr polish video.tsx` runs the check-and-fix part on any video.

**Which key.** Groq is the default; OpenAI, Anthropic, Google, OpenRouter, NVIDIA and any OpenAI-compatible gateway work with `--provider`. Groq's free plan limits how much a model may write per minute, so a long film can run out of room there: use a paid plan or another provider for real work. `--provider mock` tries the pipeline offline with placeholder output.

See [docs/ai.md](docs/ai.md).

## React details

`Scene` and `Sequence` accept `opacity` (0 to 1) and visual `fadeIn` and `fadeOut` lengths in frames. Give a scene a finite `durationInFrames` when using `fadeOut`.

```tsx
<Scene from={24} durationInFrames={32} fadeIn={6} fadeOut={6}>
  <Kicker />
  <Audio src="sfx:tick" />
</Scene>
```

Adjacent sequences can play the same `Audio` source without gaps. Give each cue a distinct `name` if you swap cues into the same JSX position without moving the sequence start. React scene opacity applies to what the scene draws. The build extracts `Audio` and `Video` into separately mixed or drawn tracks. With `layout="none"`, applying opacity wraps the content in a plain div.

Videos can also be written with `motionrender/builder` (a TypeScript API for a canvas of layers; see [examples/code-video](examples/code-video)).

## Examples

Render one with `pnpm mr render examples/<name>/video.tsx --output out.mp4`.

- `motion-graphics-film`, `pulse-to-pattern`, `skill-launch`: whole films.
- `react-video`: a small React video to read first. `three-video`: a Three.js scene. `code-video`: the builder API.
- [showcase/code-first](showcase/code-first): six short films on different subjects, each with its own layout.
- [showcase/late-tea](showcase/late-tea): 10 seconds in which every row of the picture is a slightly different moment, drawn on a canvas, with a played score that bends with it.
- [showcase/morning-chai](showcase/morning-chai): a realistic 4-second shot of chai in morning sun, drawn by following rays of light in a shader. Render it with `--gpu`.
- [showcase/three-whistles](showcase/three-whistles): one 22-second film in two languages, Hindi and Telugu (`--var lang=te`), with captions timed to the voice.

## How it compares

Stars read on 23 December 2026; the rest from each project's own GitHub README, read on 21 November 2026. "Not stated" means the README does not mention it, which is not the same as the project lacking it.

| | MotionRender | [Remotion](https://github.com/remotion-dev/remotion) | [HyperFrames](https://github.com/heygen-com/hyperframes) | [Revideo](https://github.com/midrender/revideo) |
|---|---|---|---|---|
| GitHub stars | A new project | 81,100 | 112,500 | 4,300 |
| You write | A React component (`video.tsx`) | React components | HTML, CSS, media and seekable animations | TypeScript scenes |
| Licence | MIT | A special licence; a company licence is needed in some cases | Apache-2.0 | MIT |
| Agents | MCP server, 28 skills, `mr setup`; works with no AI key when a coding agent writes the video | Agent Skills, "make videos agentically" | A Claude Code plugin and 9 skills; a free studio app and a Pro plan that adds HeyGen's models | A scene is plain TypeScript, so an agent can write one |
| Cloud rendering | A Docker stack with a queue and workers (a shared disk; no serverless option yet; not yet run end to end) | Lambda and client-side rendering | Also the rendering core behind hosted products | A headless render API, parallel workers and a Cloud Run example |
| Voice and captions | A free Edge voice (needs a connection) and word-timed captions | Captions docs | A captions skill; voice and music models in the Pro plan | Media and audio components |
| Check before rendering | `mr make`: a design review and a contact sheet, and nothing renders over errors | Not stated | Skills mention lint, preview and render | A React player for preview |
| Ready-made pieces | None: every video is its own code | Templates, elements, effects, transitions, captions | A block registry (size not rechecked) | Not stated |

The other three are larger and more established: Remotion and HyperFrames have around a hundred thousand stars, Revideo thousands, and MotionRender is new. They also have hosted or serverless rendering (Lambda, Cloud Run, a studio app with a Pro plan) that MotionRender does not. MotionRender's bet is different: videos written as code for their subject, a design review that stops bad output before it renders, and sourced facts, not a bigger catalog or hosting.

## Commands

| Command | What it does |
|---|---|
| `mr init <dir> [--force] [--no-skill]` | Start a `video.tsx` project |
| `mr dev <video.tsx> [--port 3000]` | Preview it, reloading on every save, with comments pinned to the picture |
| `mr comments <video.tsx>` | List those comments; `--done 3 --note "…"` closes one |
| `mr make <video.tsx> [--draft\|--final]` | Build, design review and one contact sheet; optionally a draft or the finished MP4 (MCP: `motionrender_make_video`) |
| `mr render <video.tsx> [--output file.mp4] [options]` | Render it: `--format`, `--codec h264\|h265`, `--transparent`, `--frames a-b`, `--crf`, `--scale`, `--supersample`, `--gpu`, `--loudness`, `--batch` (a frame two videos share is drawn once; `--no-reuse` draws all), `--workers` |
| `mr still` · `mr review` · `mr validate` · `mr inspect` | One frame as a PNG · the design review on its own · does it build · what is in it |
| `mr thumbnail <video.tsx> [--frame n] [--title "text"] [--width 1280]` | A cover image, with an optional title over it |
| `mr agent "<brief>" [dir]` · `mr polish <video.tsx>` | Direct and write a film · check and improve one (both need a model key) |
| `mr launch-reel <url\|image>` | Collect what is true about a product, then write its launch film |
| `mr voice` · `mr stock` · `mr facts` · `mr palette` · `mr guide` | A spoken line · a photo or clip · sourced figures · a colour palette · the craft guides |
| `mr reel init\|voice\|build` | A faceless voiced short, in any language with an Edge voice |
| `mr captions` · `mr script` · `mr track` · `mr soundtrack` | Export subtitles · read or replace the script · follow a speaker · swap the sound of a finished video |
| `mr ai compose\|refine\|narrate\|transcribe\|edit\|shorts\|image\|batch\|studio\|history\|restore\|doctor` | The AI layer: see [docs/ai.md](docs/ai.md) |
| `mr mcp` · `mr setup [dir]` | The MCP server · make a folder ready for agents |
| `mr convert composition.json` | Turn an older composition into a `video.tsx` |
| `mr doctor` · `mr browser install` · `mr cache size\|clean` | Check this machine · fetch Chromium · free the cache |
| `mr serve` · `mr job-worker` · `mr worker` | The hosted studio ([docs/hosting.md](docs/hosting.md)) · its jobs · render chunks for other machines |

`mr --help` lists every option. A typo stops with a suggestion. In this repository, run them as `pnpm mr <command>`.

## Node API and the npm package

`@ove/core` is the API the CLI is built on: `loadCompositionFile`, `renderMedia` (any format, frame range, progress callback, `AbortSignal`) and `renderStill`. `pnpm build:package` bundles it with the CLI into [packages/ove](packages/ove/README.md), the publishable `motionrender` package (plain JavaScript, type declarations, the starters, the guides and the agent skills). Publishing it is a separate step: `npm publish` from `packages/ove` after a build.

See [architecture](docs/architecture.md) for package boundaries and milestone status.
