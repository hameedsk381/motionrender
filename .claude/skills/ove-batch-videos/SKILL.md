---
name: ove-batch-videos
description: Make many MotionRender videos from one video.tsx and a list of rows (one per product, customer, city or language). Use when the user wants personalised or localised versions of the same video.
---

# One component, many videos

## Steps

1. Write `video.tsx` so that whatever changes from row to row is a prop, with its default in `config.props`:

   ```tsx
   export const config = { id: 'card', width: 1080, height: 1080, fps: 30, durationInFrames: 150, background: '#102030', props: { customer: 'Ana', headline: 'Welcome back' } };
   export default function Card({ customer, headline }: { customer: string; headline: string }) { /* draw them */ }
   ```

   Use every prop, or every row makes the same video.
2. Check one variant: `mr validate video.tsx --var customer=Priya`, then `mr still video.tsx --var customer=Priya --frame 60 --output still.png`.
3. Write `rows.json`, an array of objects with one key per prop, plus a key for the file name.
4. Render all: `mr render video.tsx --batch rows.json --output "out/{{customer}}.mp4"`. Every row is checked before anything renders, and two rows may not write the same file.

Put `"{{customer}}"` and every other prop that must be readable in a `brief.md` beside the video, under `## Must have` (see the `motionrender` skill). Each row is then checked with its own values before it renders; one that misses something is left out and named at the end, and the others are still made.

## Making a large batch quick

A frame that looks the same in two videos is drawn once, with nothing to set up, so the fewer frames a prop shows on, the quicker each further video. In a 12-second film, a name on the end card alone took 18.5 s a video instead of 51 s, and a name in the opening as well 34 s. So where the brief allows it, give the name its own moment instead of keeping it on screen all the way through. Footage, motion blur and a single video gain nothing. `--no-reuse` draws every frame.

## Localising

Put each language's text in the rows (`"headline": "..."`), not in the component. Check every language for text that no longer fits: give the text a fixed-width box and choose its size from the length of the string, then run `mr review video.tsx --vars longest-row.json --output review.png` with the longest row's values.

## With AI

`ove ai batch products.json --brief "a clean product card" --output "out/{{id}}.mp4"` has the model write the video from the brief and the row fields, then renders every row.
