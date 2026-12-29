---
name: ove-make-reel
description: Make a short social video (reel, story, promo, product or launch clip) with MotionRender as a custom film written for its subject, then check, preview and render it. Use when the user wants a vertical or square social video.
---

# Make a short social film

Every video is its own code. There are no ready-made blocks: write `video.tsx` for this subject. For the runtime read `ove-react-video`, for timing `motion-design`, for what every video is held to `mr guide floor`.

## Steps

1. Pick the shape: `9:16` reel or story, `1:1` square post, `16:9` landscape, `4:5` feed. Read the user's wording for length; short videos run 15 to 30 seconds.
2. Decide the film before any code, in a few lines:
   - **Three ideas of different kinds, then one** (`mr guide film` lists the kinds), in one sentence each. Keep the one that would stop working with a competitor's name on it.
   - **What holds it together:** a place, a character, one unbroken action, a rule, or an object that changes. An object that turns into other things is only one of these, and the most used: choose it when this subject really has such an object.
   - **A story fact:** one true number or fact that creates the problem or the turn (a 250 g bag at 14 g a cup is 18 mornings, so the film is about day 19). From the user, simple arithmetic, or common knowledge about the subject; never a made-up figure about the product. If nothing true fits, leave it out.
   - **How each picture becomes the next:** one object turns into another (the flaps of a box open until they are the table), not a fade or a wipe between unrelated pictures.
   - **A picture for each beat** that shows the point with the sound off and the words covered.
   - **An ending** that answers the opening.
3. Start it: `mr init <dir>`, then write `<dir>/video.tsx`. With a model key, `mr agent "<brief>" <dir>` directs and writes a first version to work from.
4. Draw it. HTML for words to be read, SVG for a few shapes, one `<canvas>` painted in `useLayoutEffect` from `useCurrentFrame()` for many elements or anything 3D. To turn one picture into the next, work out where every element is in both and move it between them.
5. Use only files, prices, dates and product claims the user gave.
6. Check: `mr make <dir>/video.tsx`, open the contact sheet and the seams picture. Fix every error; fix every warning or say why it stays.
7. Look at the moments between the beats too: `mr still <dir>/video.tsx --frame <n> --output still.png` in the middle of each change.
8. Draft with `mr make <dir>/video.tsx --draft`, then `mr render <dir>/video.tsx --output out.mp4`.

## Rules that matter

- Show it, do not caption it. A card with the word "growth" on it is a slide.
- Frame 0 is the thumbnail: the hero is already in view.
- One palette, one type system and one way of moving, even when the ground changes colour.
- Keep every drawn letter and shape inside the canvas, with a margin. The review reads HTML text, words drawn with `fillText`, and the canvas colour behind text; it cannot read letters built from shapes or dots, so look at those yourself.
- Sound follows events: put each effect on the frame where something lands or turns. Add narration (`ove-voiceover-captions`) or a score when the video would feel empty without one.
