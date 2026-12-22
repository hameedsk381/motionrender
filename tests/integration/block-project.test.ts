import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRenderer, loadComposition } from '../../packages/core/src/index';
import { blocksSource } from '../../packages/storage/src/project-doc';
import { buildVideoSource } from '../../packages/cli/src/build';
import { decodePng } from './glb';

// A video made of blocks, as data: props.json holds a theme and a list of block instances, the generated viewer draws them with BlockProject. This is the React form of "a composition built from
// blocks": nothing in it is a template, so the viewer needs no expression language, and the scenes are real named Sequences.
let dir = '';
const project = (theme: string, extra: Record<string, unknown> = {}) => ({
  blocks: { config: { id: 'bp', name: 'Block project', width: 360, height: 640, fps: 30 }, theme,
    scenes: [{ block: 'big-stat', props: { value: '48 h', label: 'from roaster to door' }, frames: 60 }, { block: 'quote', props: {}, frames: 60 }], ...extra },
});
const write = async (theme: string, extra?: Record<string, unknown>) => { await writeFile(join(dir, 'props.json'), JSON.stringify(project(theme, extra))); };
const frame = async (theme: string, at: number, extra?: Record<string, unknown>) => {
  await write(theme, extra);
  const built = await buildVideoSource(join(dir, 'video.tsx'));
  const renderer = await createRenderer(loadComposition(built.raw), { baseDir: dir, concurrency: 1, allowCode: true });
  try { return { png: await renderer.renderFrame(at), built }; } finally { await renderer.close(); }
};
const mean = (png: Buffer) => { const { data } = decodePng(png); let r = 0, g = 0, b = 0; const n = data.length / 4; for (let i = 0; i < data.length; i += 4) { r += data[i]!; g += data[i + 1]!; b += data[i + 2]!; } return [r / n, g / n, b / n]; };
beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'ove-blockproject-')); await writeFile(join(dir, 'video.tsx'), blocksSource); }, 60_000);
afterAll(() => rm(dir, { recursive: true, force: true }));

describe('a video made of a list of blocks', () => {
  it('lasts as long as its scenes, names each one, and puts each block in its own place in time', async () => {
    const { built } = await frame('ink', 30);
    expect(built.raw.durationFrames).toBe(120);
    expect(built.raw.width).toBe(360);
    expect(built.manifest.markers.map(marker => `${marker.label}:${marker.from}-${marker.to}`)).toEqual(['big-stat-1:0-60', 'quote-2:60-120']);
  }, 300_000);

  it('draws different blocks in different scenes, under the theme', async () => {
    const first = await frame('ink', 40), second = await frame('ink', 100);
    expect(first.png.equals(second.png)).toBe(false);
    const dark = mean(first.png), light = mean((await frame('paper', 40)).png);
    expect(light[0]! + light[1]! + light[2]!).toBeGreaterThan(dark[0]! + dark[1]! + dark[2]! + 60);   // paper is a light look, ink a dark one
  }, 600_000);

  it('draws an overlay over the scenes, and says which block is missing', async () => {
    const plain = await frame('ink', 30), over = await frame('ink', 30, { overlays: [{ block: 'badge', props: { label: 'NEW' }, at: 10, frames: 40 }] });
    expect(over.png.equals(plain.png)).toBe(false);
    await write('ink', { scenes: [{ block: 'no-such-block' }] });
    await expect(buildVideoSource(join(dir, 'video.tsx'))).rejects.toThrow(/No block "no-such-block"/);
  }, 600_000);
});
