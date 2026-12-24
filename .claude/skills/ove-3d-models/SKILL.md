---
name: ove-3d-models
description: Put a made-to-order 3D object (a product, a package, a part, a gadget) in a MotionRender video and move it on the beat. Model it as a few lines of script with Sculta, export a .glb, and show it with <Model> in a video.tsx, turned, tilted, zoomed and lit by the frame. Use when a film's main object should be solid and seen from more than one side; for worlds, particles or shaders use ove-webgl-shaders instead.
---

# 3D models in a video

Two steps: make a `.glb` file, then show it. Nothing needs an AI key, and the video needs nothing installed to show a model.

## 1. Make the model with Sculta (an external tool)

[Sculta](https://github.com/wrong-nebula/sculta) is a small command-line 3D modeller for agents: you write a few lines of its pipe language and it writes a watertight `.glb` (and a preview picture). It is **GPL-3.0-or-later**, MotionRender is MIT: use it as a program you run, never copy its source or its WASM into a project or package you ship. Check its licence file for what that means for your own use.

Run it from npm into a folder of its own (the package has no install scripts and no dependencies; `--ignore-scripts` keeps it that way):

```bash
npx -y sculta-3d spec                                        # the whole language on one screen: read it before writing a script
npx -y sculta-3d eval --strict --scene --out assets/part.glb part.sculta
npx -y sculta-3d render --scene --out part-preview.png part.sculta   # look at it before you use it
```

A script is a name, a shape and `|` steps (this makes a plate with a big hole and four small ones):

```
flange = box(4, 2, 0.4)
  | mat("brushed_steel", color=(0.55, 0.68, 0.85), metallic=0.9, roughness=0.25)
  | cut(cyl(0.5, 1))
  | cut(cyl(0.25, 1), at=[(-1.4,-0.5,0), (-1.4,0.5,0), (1.4,-0.5,0), (1.4,0.5,0)])
```

- It models in **Z-up** metres by default (`units("mm")` changes that) and exports a Y-up `.glb`. You do not need to care about size: `<Model>` fits the whole model in its box.
- **Always pass `--scene`.** Without it only the last part of the script is exported: a coffee pot comes out as its handle.
- Keep parts of different material or colour as separate names; `--scene` exports them together, in place.
- Beyond boxes and cylinders: `loft` (one outline turning into another: bottles, faceted pots, lamp shades), `revolve` (anything turned on a lathe: cups, jars, knobs), `extrude2d`, `tube`, `gear`, `text3d`, `bevel`, `smooth()` for round things and `flat()` for faceted ones. `npx -y sculta-3d spec <topic>` explains each group. `sin` and `cos` take radians: write `cos(45*pi/180)`.
- A small bevel on every hard edge catches the light and is what makes an object look made.
- `eval --strict` fails on a model that is not watertight, and prints each part's size and checks, so read its output. Fix what it says; do not render a model it refused.
- Give the model a material with `mat(...)`; the colour and metalness are what the video shows.
- Sculta also has an MCP server (`npx -y -p sculta-3d sculta-mcp`: `eval`, `inspect`, `tx`, `export`) if your agent prefers tools to a shell. Any other tool that writes a `.glb` (Blender, a download you may use) works the same way for step 2.

## 2. Show it with `<Model>`

Put the file beside the video (`assets/part.glb`) and:

```tsx
import { AbsoluteFill, Model, springValue, useCurrentFrame } from 'motionrender/react';

export const config = { id: 'part', width: 1920, height: 1080, fps: 30, durationInFrames: 120, background: '#e8562a', motionBlur: { samples: 6, shutter: 180 } };

export default function Video() {
  const f = useCurrentFrame(), turn = springValue({ frame: f, delay: 30, preset: 'snappy' }), over = springValue({ frame: f, delay: 75, preset: 'smooth' });
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', left: 110, top: 380, color: '#f5ead6', fontFamily: 'Archivo', fontSize: 240, fontWeight: 900, lineHeight: 1.2 }}>Made</div>
      <Model src="assets/part.glb" layer="front" studio={1} yaw={turn * 90} tilt={12 + over * 78} zoom={1.2 - over * 0.4} />
    </AbsoluteFill>
  );
}
```

- The engine draws the model (no code runs in the page, no `--allow-code` is needed for it, and nothing is installed next to the video). It sits **under** your elements, or over them with `layer="front"`, in the box `left` / `top` / `width` / `height` give (the whole video by default). Do not put an opaque background on a full-frame element above it.
- **It follows the frame.** `yaw`, `pitch`, `roll`, `tilt`, `zoom`, `fov`, `light` and `left` / `top` / `width` / `height` may be computed from `useCurrentFrame()`, so it can turn on a beat, tip over, fly in or stop dead, and `motionBlur` blurs it. (`src`, `studio`, `resolution` and `animation` are read once, when it appears.)
- `tilt` looks down on it: 10 to 15 is a product shot, 90 is straight down. It is applied after the turn, so a turning object stays upright; `pitch` tips the object itself and makes a turning one wobble.
- `studio={1}` gives metal, glass and gloss softboxes to reflect. Without it metal looks like grey paint. `light` is brightness (default 1).
- `zoom` 1 fits the whole model from any angle, `fov` (default 35) is flat when small and dramatic when large, `spin` is degrees a second added to `yaw` (a steady turntable, for when nothing better fits the story), `animation` plays one of the model's own animations, `resolution` 1.5 or 2 is sharper when it is large.
- Ground it: draw a soft dark ellipse under it in your own SVG, behind the model, and fade it out when the object lifts or tips.
- Look first: `mr still video.tsx --frame 0` and at one more frame, then `mr make video.tsx`. A model seen edge-on (a flat plate at 90 degrees) looks like a bar; choose `pitch` so its detail faces the camera.
- The build checks that the file exists, like footage. `mr dev` and `--batch` work as for any video; a model's own file is the one thing a batch row cannot change.

## Make it the film's object, not a decoration

A model that only spins in the middle of the frame is a turntable. Look for what only this object can do, and let the words need it (`mr guide film` has the method):

- It is a letter, a number or a hinge of the story: seen from above, a cup is an o; a key's teeth are a skyline.
- Its shape is the count: a pot with eight sides turns one side a beat, seven for the days of the week and one to spare.
- It changes what you are looking at: tip it until its top fills the frame and is the next ground.


`showcase/eight-sides` in the repository does all three with 25 lines of Sculta and one `<Model>`: read `video.tsx` for how `yaw`, `tilt` and `left` are driven, and make something else.

## When it is the wrong tool

A world with a camera moving through it, or many objects that move apart from each other, needs the `motionrender/three` route (react-three-fiber; see `mr guide libraries`), which this skill does not cover. Sculta makes solid polyhedral objects (parts, packaging, hardware, simple products), not characters, scenery or organic shapes.
