# MotionRender for AI Agents: Claude, Codex, Cursor & MCP

MotionRender (`motionrender`, `mr`) is designed from the ground up for AI agents and coding assistants. **The agent is the model: nothing needs an AI key.** You write a React file (`video.tsx`: components, frame-driven animation, `<Audio>`, `<Video>`, `<Captions>`), or an `explainer.json` for a video that teaches one idea, and the engine builds, draws, checks and renders it, frame by frame and deterministically. The video's sound, footage, captions and named scenes are found from the component itself, so there is no second file describing it. Videos made by `mr ai`, `create_video` and `refine_video` are a folder with `video.tsx`, `props.json` (the scenes as data you can edit, the narration, the script) and `assets/`. A `composition.json` is the older JSON format and is no longer rendered: every command refuses it and says `mr convert composition.json`, which writes `video.tsx` + `props.json` beside it.

---

## 1. Quick Integration via MCP (Model Context Protocol)

MotionRender provides a built-in MCP server supporting Claude Desktop, Claude Code, Cursor, Windsurf, Zed, and any MCP-compatible agent harness.

### Stdio Command
```bash
npx -y motionrender mcp
# or locally in this repo:
npx tsx packages/cli/src/index.ts mcp
```

### Configuration Snippets

#### Claude Desktop
Add to your `claude_desktop_config.json` (`%APPDATA%\Claude\claude_desktop_config.json` on Windows or `~/Library/Application Support/Claude/claude_desktop_config.json` on macOS):
```json
{
  "mcpServers": {
    "motionrender": {
      "command": "npx",
      "args": ["-y", "motionrender", "mcp"]
    }
  }
}
```

#### Claude Code CLI
Add directly with (the `--` keeps `-y` for npx):
```bash
claude mcp add motionrender -- npx -y motionrender mcp
```
Or for the whole project: `claude mcp add --scope project motionrender -- npx -y motionrender mcp` (writes `.mcp.json`).

#### OpenAI Codex
```bash
codex mcp add motionrender -- npx -y motionrender mcp
```
Or add to `~/.codex/config.toml` (or `.codex/config.toml` in a trusted project):
```toml
[mcp_servers.motionrender]
command = "npx"
args = ["-y", "motionrender", "mcp"]
```

#### Print any of these, or set a folder up in one step
```bash
npx -y motionrender mcp --config all      # claude-code | claude-desktop | codex | cursor | all
npx -y motionrender setup .               # AGENTS.md, CLAUDE.md, .mcp.json, .cursor/mcp.json, .codex/config.toml and the skills
```
`setup` keeps whatever is already in those files: it adds a marked MotionRender block and your other MCP servers stay.

#### Cursor IDE
Add to `.cursor/mcp.json`:
```json
{
  "mcpServers": {
    "motionrender": {
      "command": "npx",
      "args": ["-y", "motionrender", "mcp"]
    }
  }
}
```

---

## 2. MCP Tools Reference

| Tool Name | Parameters | Description |
|---|---|---|
| `motionrender_create_video` | `prompt`, `outputDir?`, `kind?`, `duration?`, `full?`, `review?`, `strict?`, `sources?`, `research?`, `script?` | Generates a complete video from a natural language brief. It writes the content script first, then the video as `video.tsx` + `props.json` in `outputDir` (no `composition.json`); `sources` is material the script may quote, `script` is a written content block to use instead, and research is on unless `research: false`. `review: true` runs the renderer design check and reports unresolved errors (`isError`); without it the composition is unchecked. `strict: true` refuses an answer that only worked because invented animation properties or unusable keyframes were repaired; by default those repairs are made and listed under Notes. |
| `motionrender_render_video` | `file`, `output?`, `format?`, `scale?` | Renders a `video.tsx` to MP4, WebM, or PNG sequence. |
| `motionrender_render_still` | `file`, `frame?`, `output?` | Renders a single frame still of a `video.tsx` as a PNG image for visual inspection. |
| `motionrender_review_video` | `file`, `output?`, `showSafeZones?` | Automated design, type scale, safe-zone, and contrast checks with a contact sheet (and, for a `video.tsx` with named scenes, a strip around each cut) of a `video.tsx`. |
| `motionrender_validate` | `file` | Validates a `video.tsx` (it builds) and returns errors. |
| `motionrender_inspect` | `file` | Returns a structured summary of duration, scenes, layers, and assets; for a `video.tsx` also what it contains (sounds, footage, captions, named scenes). |
| `motionrender_list_blocks` | *(none)* | Lists the scene blocks and colour themes. |
| `motionrender_refine_video` | `file`, `instruction`, `review?` | Applies natural language edits to an existing video (a `video.tsx` folder, or an older `composition.json`); a revision of the previous version is kept. |
| `motionrender_script` | `file`, `script?`, `output?`, `format?` | Reads the video's content script (spoken lines, on-screen copy, figures and their sources) or, when `script` is given, validates and imports a replacement. Claims must cite quotes that appear in the cited source. |
| `motionrender_production_validate` | `file` | Validates a `production.json` manifest: brief, script, cast, locations, shot list, and every asset reference, reporting all broken references at once. |
| `motionrender_production_compile` | `file`, `output?` | Compiles a `production.json` shot list into a renderable `composition.json`: shots become scenes, approved takes become footage, planned shots become text cards from their on-screen copy, and the notes say what it fell back on. |
| `motionrender_adapt_aspect` | `file`, `aspect`, `output?` | Adapts a composition to another aspect ratio (`9:16`, `16:9`, `1:1`, `4:5`, `3:4` or `WIDTHxHEIGHT`). Overwrites the input unless `output` is given. |
| `motionrender_batch_render` | `file`, `data`, `outputPattern`, `limit?`, `scale?` | Renders one personalised video per row of a JSON array (or a `rows.json` path) from a template composition; `outputPattern` can use `{{variables}}`, e.g. `out/{{name}}.mp4`. |
| `motionrender_transcribe_audio` | `audio`, `output?`, `language?` | Transcribes an audio file into word-level timestamps and subtitle cues for kinetic captions. |
| `motionrender_schema` | `kind?`, `scene?`, `layer?`, `list?` | The JSON Schema of a `composition` or an `explainer` script, or one scene kind or layer type of it (the whole composition schema is about 450 KB). |
| `motionrender_explainer_kinds` | *(none)* | Every explainer scene kind with what it shows, when to use it and a valid example. |
| `motionrender_explainer_validate` | `file` or `script` | Checks an explainer script and lists every problem with its path. |
| `motionrender_make_video` | `file` or `script`+`outputDir`, `render?` (`draft`/`final`), `voice?`, `output?`, `allowCode?` | **The quick path.** Validates, builds, runs the design review and returns every problem at once plus one contact-sheet image of the whole video; optionally renders a quick half-size draft or the final MP4. Nothing is rendered over review errors. Use this instead of separate validate, compile, still, review and render calls. |
| `motionrender_explainer_compile` | `file` or `script`, `outputDir?`, `voice?`, `voiceName?` | Builds an explainer script into `composition.json`; each scene lasts as long as its spoken line. Silent unless `voice: true`. |
| `motionrender_facts` | `lookups` | Real, sourced facts for a script from Wikipedia, the World Bank and exchange rates, with no key. |
| `motionrender_environment` | *(none)* | Checks Node, FFmpeg and the browser, and says what is missing. Run it first if a render fails. |
| `motionrender_init` | `dir`, `force?` | Starts a project folder with a starter composition and the agent instructions and skills. |
| `motionrender_import_figma` | `input`, `token?`, `outputTheme?`, `outputComp?` | Imports design tokens (colours, type, radii) and scene layers from a Figma file or exported tokens JSON. |
| `motionrender_guide` | `name?` | Reads a house guide (`floor`, `design`, `layout`, `motion`, `narration`, `pictures`, `reel`, `libraries`), or lists them. Same as `mr guide`. |
| `motionrender_palette` | `name?`, `brand?`, `accent?`, `mode?`, `harmony?` | Every colour token of a named palette, or one derived from brand colours; lists the palettes without arguments. Same as `mr palette`. |
| `motionrender_reel` | `action` (`init`/`voice`/`build`), `dir`, `voice?`, `format?`, `template?`, `render?` | The faceless voiced short route (any language, pictures or `3d`). Same as `mr reel`. |
| `motionrender_voice` | `text`, `voice?`, `rate?`, `output?`, `dir?`, `fps?` | Speaks one line with a free Edge voice into a WAV with word timings (needs internet, no key). Same as `mr voice`. |
| `motionrender_stock` | `query`, `kind?`, `aspect?`, `dir?` | Saves a free Pixabay photo or clip under `assets/` (needs `PIXABAY_API_KEY`). Same as `mr stock`. |

---

## 3. Claude Skills (`.claude/skills`)

For Claude Code or Anthropic agent environments, MotionRender includes 26 skills (`motionrender` and `ove` are the same entry point under two names). One project agent also lives in `.claude/agents/`: `solution-architect`, which maps the monorepo and writes architecture notes.
- `motionrender` / `ove`: Main entry point and composition grammar.
- `ove-explainer`: Vertical explainer videos from scenes and spoken lines (how-it-works, system design, money basics): the fastest route to a finished video, no AI key needed.
- `ove-agent`: Autonomous video director: brief to a finished React or JSON video, with a visual self-check loop.
- `ove-ai-compose`: Generate or change a video from a brief with `ove ai`, keeping every AI change reversible.
- `ove-make-reel`: Quick vertical or square social videos from ready-made blocks and themes.
- `ove-react-video`: High-end React videos with spring physics, bento cards and glowing orbs.
- `ove-code-video`: Videos written as TypeScript, JavaScript or React when JSON cannot express the logic.
- `motion-design`: Motion principles for video, from [LottieFiles/motion-design-skill](https://github.com/LottieFiles/motion-design-skill) (MIT): personality archetypes, easing and duration tables, choreography, a quality checklist, with a note on using it in frames. Read it before choosing timing and easing.
- `ove-motion-graphics`: Kinetic typography, bento grids, code walk-throughs and audio waveforms.
- `ove-effects`: Motion effects over footage: glass cards, kinetic titles, tracked labels, grain and grading.
- `ove-voiceover-captions`: Voiceover and word-timed captions, with scenes cut to the speech.
- `ove-batch-videos`: Many personalised or localised videos from one composition with variables and a list of rows.
- `ove-broll-loop`: Seamless looping B-roll timed to a voiceover.
- `ove-paper-collage`: Editorial halftone paper-collage B-roll and stop-motion cutouts.
- `ove-papercut`: Layered papercraft explainers and paper-diorama videos.
- `ove-remotion`: Run and adapt Remotion compositions with MotionRender.
- `ove-reference-video-analysis`: Turn a permitted reference video into a reusable direction brief without copying its media or identity.
- `ove-product-demo`: Create a verified product-demo or launch reel from a website, screenshot, or feature brief.
- `ove-data-visualization`: Turn cited CSV, JSON, and facts into accurate animated data stories.
- `ove-talking-head-editor`: Produce editable captioned shorts from user-provided recordings.
- `ove-sound-design`: Plan and verify narration, music, effects, and loudness.
- `ove-webgl-shaders`: Create deterministic 3D and shader scenes with a fallback plan.
- `ove-3d-models`: Put a made-to-order 3D object in a video: model it with Sculta (an external GPL tool, run from npm), export a `.glb`, show it with `<Model>`.
- `ove-kinetic-type`: Choreograph readable frame-accurate motion typography and captions.
- `ove-motion-recipes`: Find upstream motion techniques and map them to MotionRender workflows.

---

## 4. OpenAI Codex & ChatGPT Custom GPTs (OpenAPI)

To integrate with OpenAI Custom GPTs or Codex Action agents:
1. Copy the OpenAPI specification from `packages/api/openapi.json`.
2. In ChatGPT GPT Editor $\rightarrow$ **Configure** $\rightarrow$ **Actions** $\rightarrow$ **Create New Action**:
   - Paste the OpenAPI schema.
   - Point the server URL to your running MotionRender instance (`http://localhost:3100` or deployed URL).
3. Agents can invoke `composeVideo`, `renderVideo`, `refineVideo`, and `getLibrary`.

---

## 5. The Agent Production Loop

A video written as code is the loop's shortest form: write `video.tsx` (a React component; `mr init my-video --react` starts one), then `mr make video.tsx` (builds it, reviews it, draws one contact sheet), `mr make video.tsx --draft` and `mr render video.tsx --output out.mp4`. There is no composition.json to keep: the build keeps its work in a hidden `.motionrender/` folder. While you work, `mr dev video.tsx` previews it and reloads on every save. One component can make many videos: `config.props` are its defaults, `--var name=value` sets one, and `mr render video.tsx --batch rows.json --output "out/{{name}}.mp4"` renders one video per row of props. Blocks are React components too: `mr add big-stat` copies one into your project to edit. With a model key, `mr polish video.tsx` runs the whole check-and-fix loop for you (build, review, a vision model looks at rendered frames, the editing model fixes what it finds; an edit is kept only if it is better, and the file is never left worse than it was found); with no key you run the same loop by hand with `mr make`. 

Whenever an agent builds or edits a video without MCP:
```
Agree Narrative / Brief
       ↓
Write / edit video.tsx
       ↓
`mr make video.tsx`   (builds it, runs the design review, draws review.png: every problem at once)
       ↓
Look at review.png and `mr still video.tsx --frame 0 --output still-0.png`; fix what it lists, run make again
       ↓
`mr make video.tsx --draft` (see it move) → `mr render video.tsx --output out.mp4`
```



### The explainer loop (no AI key needed)

For a video that teaches one idea, write the script instead of the layers:
```
`mr explainer kinds`  (or the motionrender_explainer_kinds tool)   what each scene shows, with examples
       ↓
`mr explainer looks`   pick the look for THIS subject (15 whole designs; do not default to navy)
       ↓
Real numbers: `mr facts country India internet_users` (or `wikipedia`, `exchange`), or the motionrender_facts tool
       ↓
Write explainer.json   (`mr schema --explainer --kind stat` gives one scene kind's fields; `--list` names the kinds)
       ↓
`mr make explainer.json --no-voice`   (ONE call: validates, builds, reviews and draws one contact sheet of the whole video; every problem at once)
       ↓
Open review.png, fix what it lists, run make again
       ↓
`mr make explainer.json --draft` (quick half-size MP4 to check the motion) → `mr make explainer.json --final` (out.mp4)
(scenes are drawn with React components by default, each kind in several drawings: set a scene's `variant` to pick one, or leave it and the content picks. `--no-react` keeps the stock scenes.)
```

## 6. In a sandbox, with nothing installed

Node 22+, FFmpeg and a browser are the usual hurdle. The `agent` image has them, the CLI, and a `/work` folder that already holds `AGENTS.md`, the skills and the MCP config:
```bash
docker build --target agent -t motionrender-agent .
docker run -d --name motionrender --shm-size=1g -v motionrender-work:/work motionrender-agent
docker exec motionrender mr doctor
```
It works the same in a sandbox runtime such as OpenSandbox or in CI. `node scripts/agent-smoke.mjs --docker motionrender-agent` tests it end to end. See `docs/agent-sandbox.md` for sizing, the network hosts to allow and what is and is not verified. On a machine that has `mr` installed, `mr setup . --local` writes MCP configs that run it directly instead of through `npx`.
