---
name: ove-make-reel
description: Make a short social video (reel, story, promo, product or explainer clip) with MotionRender from ready-made blocks and themes, then check, preview and render it. Use when the user wants a vertical or square social video quickly and a custom layout is not needed.
---

# Make a short social video from blocks

For fields and rules beyond this page, read the main `ove` skill. A video made of blocks is two files: `props.json` (a theme and the list of blocks with their words) and a generated `video.tsx`.

## Steps

1. Pick the shape: `9:16` reel or story, `1:1` square post, `16:9` landscape, `4:5` feed. Read the user's wording for length; short videos run 15 to 30 seconds.
2. Start it: `mr init <dir> --blocks --aspect 9:16 --theme ink` (it begins with one `title-hero` scene), then add blocks in order: `mr add big-stat <dir> --set value="48 h" --set label="from roaster to door"`, `mr add cta-end <dir> ...`. `mr blocks` lists every block and its props.
3. Write the real words with `--set name=value`, or edit the block's `props` in `<dir>/props.json` (the starter title's too). Keep headlines to about five words. Do not invent prices, dates or claims the user did not give.
4. Choose a look to match the mood: `mr theme <look> <dir>` (`mr explainer looks` shows them).
5. Pictures: `phone-mockup`, `image-caption` and `split-screen` take `--set image=<relative path>`. Use only files the user has.
6. Overlays sit over the video from a frame: `mr add lower-third <dir> --at 20 --set name="..."`; also `badge`, `handle`, `progress-bar`.
7. Check: `mr make <dir>/video.tsx` and look at the contact sheet. Fix every error and warning, or say why one stays.
8. Look at frames: `mr still <dir>/video.tsx --frame <n> --output still.png` at the end of each scene's entrance.
9. Render a draft with `mr make <dir>/video.tsx --draft`, then the final with `mr render <dir>/video.tsx --output out.mp4`.

## Rules that matter

- One idea per scene. The blocks already move (camera push, drifting shapes, soft sound effects); do not stack extra motion on top.
- Use one theme and one transition style per video.
- Text over a picture needs contrast; `image-caption` already adds a shade.
- Silent videos feel unfinished: add narration (see `ove-voiceover-captions`) or a soundtrack.
