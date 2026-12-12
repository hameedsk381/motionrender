import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { ffmpegPath } from '../../packages/core/src/index';

// `mr render video.tsx --batch rows.json`: a video written as code takes each row as props, so one component renders as many videos as there are rows; --var sets one props value.
let dir = '';
const cli = (...args: string[]) => spawnSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'packages/cli/src/index.ts', ...args], { encoding: 'utf8', cwd: join(__dirname, '..', '..') });
const pixel = (mp4: string): number[] => {
  const r = spawnSync(ffmpegPath(), ['-v', 'error', '-i', mp4, '-frames:v', '1', '-vf', 'format=rgb24,crop=1:1:20:20', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { encoding: 'buffer' });
  return [...r.stdout.subarray(0, 3)];
};
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ove-batch-'));
  await writeFile(join(dir, 'video.tsx'), `import { AbsoluteFill } from '@ove/react';
export const config = { id: 'b', width: 160, height: 90, fps: 30, durationInFrames: 6, props: { color: '#0000ff', name: 'blue' } };
export default function V({ color }: { color: string }) { return <AbsoluteFill style={{ background: color }} />; }
`);
  await writeFile(join(dir, 'same.json'), JSON.stringify([{ name: 'a' }, { name: 'a' }]));
  await writeFile(join(dir, 'rows.json'), JSON.stringify([{ name: 'red', color: '#ff0000' }, { name: 'green', color: '#00ff00' }]));
}, 60_000);
afterAll(() => rm(dir, { recursive: true, force: true }));

describe('a video.tsx rendered from rows of props', () => {
  it('writes one video per row, each drawn with its own props', () => {
    const run = cli('render', join(dir, 'video.tsx'), '--batch', join(dir, 'rows.json'), '--output', join(dir, 'out-{{name}}.mp4'));
    expect(run.status, run.stderr + run.stdout).toBe(0);
    expect(existsSync(join(dir, 'out-red.mp4'))).toBe(true);
    expect(existsSync(join(dir, 'out-green.mp4'))).toBe(true);
    const red = pixel(join(dir, 'out-red.mp4')), green = pixel(join(dir, 'out-green.mp4'));
    expect(red[0]! > 200 && red[1]! < 60 && red[2]! < 60, `red ${red}`).toBe(true);
    expect(green[1]! > 200 && green[0]! < 60 && green[2]! < 60, `green ${green}`).toBe(true);
  }, 300_000);

  it('refuses two rows that write the same file, before rendering anything', () => {
    const run = cli('render', join(dir, 'video.tsx'), '--batch', join(dir, 'same.json'), '--output', join(dir, 'same-{{name}}.mp4'));
    expect(run.status).not.toBe(0);
    expect(run.stderr + run.stdout).toMatch(/both write/);
  }, 120_000);

  it('takes --var as one props value for a single render', () => {
    const run = cli('render', join(dir, 'video.tsx'), '--var', 'color=#ff0000', '--output', join(dir, 'single.mp4'));
    expect(run.status, run.stderr + run.stdout).toBe(0);
    const p = pixel(join(dir, 'single.mp4'));
    expect(p[0]! > 200 && p[2]! < 60, `single ${p}`).toBe(true);
  }, 200_000);
});
