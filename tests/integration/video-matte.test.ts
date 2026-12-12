import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRenderer, ffmpegPath, loadComposition } from '../../packages/core/src/index';
import { buildVideoSource } from '../../packages/cli/src/build';

// Footage with a matte: <Video matte={…}> shows the clip only where the matte is white (luma). A red clip, a matte that is white on the left half and black on the right,
// a blue ground: the left half of a frame must be red and the right half blue; inverted, the other way round.
let dir = '';
const run = (args: string[]) => { const r = spawnSync(ffmpegPath(), ['-y', '-v', 'error', ...args], { encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr); };
const pixel = (png: string, x: number, y: number): number[] => {
  const r = spawnSync(ffmpegPath(), ['-v', 'error', '-i', png, '-vf', `crop=1:1:${x}:${y}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { encoding: 'buffer' });
  return [...r.stdout.subarray(0, 3)];
};
const video = (invert: boolean) => `import { Video } from '@ove/react';
export const config = { id: 'matte', width: 320, height: 180, fps: 30, durationInFrames: 30, background: '#0000ff' };
export default function V() { return <Video src="red.mp4" matte={{ src: 'matte.png', mode: 'luma', invert: ${invert} }} />; }
`;
const frameOf = async (invert: boolean) => {
  await writeFile(join(dir, 'video.tsx'), video(invert));
  const built = await buildVideoSource(join(dir, 'video.tsx'));
  const renderer = await createRenderer(loadComposition(built.raw), { baseDir: dir, concurrency: 1, allowCode: true });
  try { const png = join(dir, `frame-${invert ? 'inv' : 'plain'}.png`); await writeFile(png, await renderer.renderFrame(5)); return png; } finally { await renderer.close(); }
};
beforeAll(() => mkdtemp(join(tmpdir(), 'ove-matte-')).then(d => {
  dir = d;
  run(['-f', 'lavfi', '-i', 'color=c=red:s=320x180:r=30:d=1', '-pix_fmt', 'yuv420p', join(dir, 'red.mp4')]);
  run(['-f', 'lavfi', '-i', 'color=c=white:s=320x180', '-vf', 'drawbox=x=160:y=0:w=160:h=180:color=black:t=fill', '-frames:v', '1', join(dir, 'matte.png')]);
}), 60_000);
afterAll(() => rm(dir, { recursive: true, force: true }));

const isRed = (p: number[]) => p[0]! > 200 && p[1]! < 60 && p[2]! < 60, isBlue = (p: number[]) => p[2]! > 200 && p[0]! < 60 && p[1]! < 60;

describe('footage with a matte', () => {
  it('shows the clip where the matte is white and the ground where it is black', async () => {
    const png = await frameOf(false);
    expect(isRed(pixel(png, 80, 90)), `left ${pixel(png, 80, 90)}`).toBe(true);
    expect(isBlue(pixel(png, 240, 90)), `right ${pixel(png, 240, 90)}`).toBe(true);
  }, 180_000);

  it('keeps what the matte hides when inverted', async () => {
    const png = await frameOf(true);
    expect(isBlue(pixel(png, 80, 90)), `left ${pixel(png, 80, 90)}`).toBe(true);
    expect(isRed(pixel(png, 240, 90)), `right ${pixel(png, 240, 90)}`).toBe(true);
  }, 180_000);
});
