import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRenderer, loadComposition } from '../../packages/core/src/index';
import { buildVideoSource } from '../../packages/cli/src/build';
import { decodePng, makeGlb } from './glb';

// <Model src="x.glb"> in a video written as code: found like footage, drawn by the engine's model layer (no code runs in the page, nothing to install), under the video's own
// elements. `spin` turns it with the frame, so two frames differ, and the same frame is the same picture every time.
let dir = '';
const redPixels = (png: Buffer) => { const { data } = decodePng(png); let n = 0; for (let i = 0; i < data.length; i += 4) if (data[i]! > 120 && data[i + 1]! < 80 && data[i + 2]! < 80) n++; return n; };
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ove-vmodel-'));
  await writeFile(join(dir, 'box.glb'), makeGlb({ animated: false }));
  await writeFile(join(dir, 'video.tsx'), `import { AbsoluteFill, Model } from '@ove/react';
export const config = { id: 'm', width: 320, height: 180, fps: 30, durationInFrames: 60, background: '#101820' };
export default function V() { return <AbsoluteFill><Model src="box.glb" spin={90} /></AbsoluteFill>; }
`);
}, 60_000);
afterAll(() => rm(dir, { recursive: true, force: true }));

describe('an engine layer (3D model, shader) in a video written as code', () => {
  it('is in the manifest as a model and in the composition as a model layer', async () => {
    const built = await buildVideoSource(join(dir, 'video.tsx'));
    expect(built.manifest.media[0]).toMatchObject({ src: 'box.glb', engine: { type: 'model', spin: 90 }, from: 0, to: 60 });
    const layers = (built.raw.scenes[0].layers as any[]).filter(l => l.type === 'model');
    expect(layers).toHaveLength(1);
    expect(layers[0]).toMatchObject({ src: 'box.glb', width: 320, height: 180, spin: 90 });
  }, 240_000);

  it('draws the model, turned by the frame, the same every time', async () => {
    const built = await buildVideoSource(join(dir, 'video.tsx'));
    const renderer = await createRenderer(loadComposition(built.raw), { baseDir: dir, concurrency: 1, allowCode: true });
    try {
      const [first, again, later] = [await renderer.renderFrame(0), await renderer.renderFrame(0), await renderer.renderFrame(20)];
      expect(redPixels(first)).toBeGreaterThan(1000);
      expect(first.equals(again)).toBe(true);
      expect(first.equals(later)).toBe(false);
    } finally { await renderer.close(); }
  }, 240_000);

  it('draws a shader in a box, under the video own elements', async () => {
    await writeFile(join(dir, 'shader.tsx'), `import { AbsoluteFill, Shader } from '@ove/react';
export const config = { id: 's', width: 320, height: 180, fps: 30, durationInFrames: 30, background: '#101820' };
export default function V() { return <AbsoluteFill><Shader left={40} top={20} width={160} height={120} fragment="void main() { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); }" /></AbsoluteFill>; }
`);
    const built = await buildVideoSource(join(dir, 'shader.tsx'));
    expect((built.raw.scenes[0].layers as any[]).filter(l => l.type === 'shader')[0]).toMatchObject({ x: 40, y: 20, width: 160, height: 120 });
    const renderer = await createRenderer(loadComposition(built.raw), { baseDir: dir, concurrency: 1, allowCode: true });
    try {
      const red = redPixels(await renderer.renderFrame(5));
      expect(red).toBeGreaterThan(160 * 120 * 0.8);   // the box is red, the rest is the ground
      expect(red).toBeLessThan(160 * 120 * 1.2);
    } finally { await renderer.close(); }
  }, 240_000);
});
