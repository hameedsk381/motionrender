---
name: ove-3d-models
description: Put a made-to-order 3D object (a part, a product, a bracket, a gadget) in a MotionRender video. Model it as a few lines of script with Sculta, export a .glb, and show it with <Model> in a video.tsx. Use when a video needs a real object turning or sitting in the frame; for worlds, particles or shaders use ove-webgl-shaders instead.
---

# 3D models in a video

Two steps: make a `.glb` file, then show it. Nothing needs an AI key, and the video needs nothing installed to show a model.

## 1. Make the model with Sculta (an external tool)

[Sculta](https://github.com/wrong-nebula/sculta) is a small command-line 3D modeller for agents: you write a few lines of its pipe language and it writes a watertight `.glb` (and a preview picture). It is **GPL-3.0-or-later**, MotionRender is MIT: use it as a program you run, never copy its source or its WASM into a project or package you ship. Check its licence file for what that means for your own use.

Run it from npm into a folder of its own (the package has no install scripts and no dependencies; `--ignore-scripts` keeps it that way):

```bash
npx -y sculta-3d spec                                        # the whole language on one screen: read it before writing a script
npx -y sculta-3d eval --strict --out assets/part.glb part.sculta
npx -y sculta-3d render --out part-preview.png part.sculta   # look at it before you use it
```

A script is a name, a shape and `|` steps (this makes a plate with a big hole and four small ones):

```
flange = box(4, 2, 0.4)
  | mat("brushed_steel", color=(0.55, 0.68, 0.85), metallic=0.9, roughness=0.25)
  | cut(cyl(0.5, 1))
  | cut(cyl(0.25, 1), at=[(-1.4,-0.5,0), (-1.4,0.5,0), (1.4,-0.5,0), (1.4,0.5,0)])
```

- It models in **Z-up** metres by default (`units("mm")` changes that) and exports a Y-up `.glb`. You do not need to care about size: `<Model>` fits the whole model in its box.
- `eval --strict` fails on a model that is not watertight, and prints each part's size and checks, so read its output. Fix what it says; do not render a model it refused.
- Give the model a material with `mat(...)`; the colour and metalness are what the video shows.
- Sculta also has an MCP server (`npx -y -p sculta-3d sculta-mcp`: `eval`, `inspect`, `tx`, `export`) if your agent prefers tools to a shell. Any other tool that writes a `.glb` (Blender, a download you may use) works the same way for step 2.

## 2. Show it with `<Model>`

Put the file beside the video (`assets/part.glb`) and:

```tsx
import { AbsoluteFill, Model } from 'motionrender/react';

export const config = { id: 'part', width: 1080, height: 1920, fps: 30, durationInFrames: 150, background: '#0b1020' };

export default function Video() {
  return (
    <AbsoluteFill>
      <Model src="assets/part.glb" spin={60} pitch={-20} zoom={1.1} light={1.2} />
      <div style={{ position: 'absolute', left: 60, bottom: 120, color: '#f1f5f9', fontSize: 64, fontWeight: 800 }}>Machined flange</div>
    </AbsoluteFill>
  );
}
```

- The engine draws the model (no code runs in the page, no `--allow-code` is needed for it, and nothing is installed next to the video). It sits **under** your elements, or over them with `layer="front"`, in the box `left` / `top` / `width` / `height` give (the whole video by default). Do not put an opaque background on a full-frame element above it.
- `spin` is degrees a second added to `yaw`: a steady turntable. `pitch` tips it, `roll` rolls it, `zoom` 1 fits the whole model from any angle, `fov` (default 35) is flat when small and dramatic when large, `light` is brightness (default 1), `animation` plays one of the model's own animations by name or number, `resolution` 2 is sharper when the model is scaled up.
- A model does not follow a value you compute from the frame (`yaw={frame / 20}` is read once, at the start). Turn it with `spin`; to change its place or size over time use `left` / `top` / `width` / `height` from `<Sequence>`s, or cut between two `<Model>`s in different `<Sequence>`s.
- Look first: `mr still video.tsx --frame 0` and at one more frame, then `mr make video.tsx`. A model seen edge-on (a flat plate at 90 degrees) looks like a bar; choose `pitch` so its detail faces the camera.
- The build checks that the file exists, like footage. `mr add`, `mr dev` and `--batch` work as for any video; a model's own file is the one thing a batch row cannot change.

## When it is the wrong tool

A model that has to be turned by a value that is not steady (it follows a beat, a scroll or a spoken word), or lit and moved with a camera you animate, needs the `motionrender/three` route (react-three-fiber; see `mr guide libraries`), which this skill does not cover. Sculta makes solid polyhedral objects (parts, packaging, hardware, simple products), not characters, scenery or organic shapes.
