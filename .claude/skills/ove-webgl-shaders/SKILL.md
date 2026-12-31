---
name: ove-webgl-shaders
description: Build deterministic WebGL, Three.js, and shader-backed MotionRender scenes with a defined performance and fallback plan. Use for product worlds, particles, generative backgrounds, and 3D visualizations; avoid it for ordinary UI or typography.
---

# WebGL and shader scenes

Use 3D or shaders only when depth, material, spatial motion, or generative imagery communicates something that 2D cannot. Define the visual purpose and the fallback before implementation.

## Author deterministically

Use `ove-react-video` and the `motionrender/three` kit or `@ove/react` surface for trusted code scenes. Derive camera, uniforms, simulation time, and seeded variation solely from the requested frame and composition FPS. Do not depend on wall-clock time, uncontrolled requestAnimationFrame progression, browser physics state, or unseeded randomness.

Keep asset files local and declared. Fix device pixel ratio and resolution where visual output depends on them. Provide a Canvas or static-image fallback for environments where WebGL, a GPU, or a required extension is unavailable.

## Respect the render budget

Start with the smallest viable geometry, texture, and particle count. Avoid per-frame allocation and heavyweight post-processing until a draft proves they materially improve the image. Test at the target output resolution—not only in a small live preview.

## When it is slow

WebGL is drawn on the processor, so the same file gives the same pixels everywhere. For a heavy scene (many samples a pixel, ray marching, large 3D), add `--gpu` to `mr still`, `mr make` and `mr render`: it uses this computer's graphics chip and says which one. Use one or the other for a whole film, not both: the two can differ slightly in colour and edges. Keep a single WebGL draw short (split many samples over several draws, with `gl.finish()` between them), since Windows stops one that runs for more than about two seconds. A frame may take up to 120 seconds; `OVE_FRAME_TIMEOUT_MS` raises that.

For a shot that should look filmed, `showcase/morning-chai` in the MotionRender repository is a complete example: a small path tracer whose samples each pick their own moment, lens point and light point, so motion blur, focus, soft shadows and smooth edges come from one average.

## Validate

Run `mr make video.tsx`, inspect stills at the beginning, middle, and end of the scene, then render a scaled draft. Look for shader compilation errors, black frames, aliasing, unstable text, and differences between preview and headless output. Keep the fallback active until the target renderer has passed these checks.
