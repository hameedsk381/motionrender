---
name: ove-ai-compose
description: Generate or change an MotionRender video from a brief with the ove ai commands (compose, refine, history, restore, studio), and keep every AI change reversible. Use when the user wants AI to draft a video, rewrite it, or undo an AI change.
---

# AI compose, refine, history

AI runs before rendering; the video is still deterministic. Check the provider with `ove ai doctor`. The full guide is `docs/ai.md` in the OVE repository.

## Compose

`ove ai compose <dir> --brief "..." --kind reel|product|promo|project [--narration] [--asset id=path.png] [--render]`

- A planner decides first: a JSON composition built from blocks, effects and moves, or (on your own machine) React code. `--no-plan` skips it. The model writes a whole composition when you pass `--full`, `--fields` or footage and sound assets.
- `--asset` pictures and clips are offered to the model; it may use only ids you supply.
- `--review` adds the renderer's design checks as feedback; use it for finished work, not drafts.
- Use `--duration 12` to set an explicit 12-second target. For local React composition, repeat `--require-copy "Exact phrase"` for each required phrase. The composer checks visible text in sampled frames and sends missing phrases back for repair.

## Refine

`ove ai refine <composition.json> --instruction "make the title bigger and the accent gold"`. Be specific. New files must be passed with `--asset`; refine keeps what the composition already uses.

## History: every AI change is kept

- `ove ai history <composition.json>` lists the revisions: what produced each, and what changed (scenes, length, values).
- `ove ai restore <composition.json> <n>` brings revision n back. The restore is itself a revision, so nothing is lost.
- Revisions are plain files in `history/composition/` beside the composition. The first AI change keeps the file as it was as revision 1.

## After any AI change

1. `ove validate`, then `ove review <file> --output review.png` and look at the sheet.
2. Read the copy: names, numbers and claims must match the brief. Fix wrong text by editing the composition or refining.
3. If the result is worse, `ove ai restore` rather than refining again.

## Studio

`ove ai studio` opens a local app (127.0.0.1:3100): projects with thumbnails, a create flow, and an editor with live preview, text editing, Ask AI, looks, history and export. Do not expose the port.

## A video from blocks: `--blocks`

```sh
mr ai compose my-video --blocks --brief "A short launch reel for Kettle & Co, a coffee subscription" --duration 12
```

The model does not write code or layers: it picks ready-made blocks (`mr blocks`), fills in their props with copy for the brief, and chooses a theme. The answer is checked against the real catalog before anything is written (an unknown block, a prop the block does not have, a number that is text, a scene block used as an overlay, a length far from the target are all sent back with every problem listed), then written as a block project: `props.json` (the data) and a generated `video.tsx`. Nothing in it runs model-written code, so it needs no `--allow-code` and is safe anywhere. Check it with `mr make my-video/video.tsx`; change it by editing `props.json` or with `mr add <block> my-video --set k=v` and `mr theme <look> my-video`. `--dry-run` prints the project without writing it; `--content script.json` gives the scenes a written script to follow.
