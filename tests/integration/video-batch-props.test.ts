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

  it('draws a frame two videos share once, and changes no picture by it', async () => {
    // What differs is drawn in each way a component can: words, a canvas, a picture, and a colour nothing but a stylesheet names. Grain is different on every frame.
    await writeFile(join(dir, 'share.tsx'), `import { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, useCurrentFrame } from '@ove/react';
export const config = { id: 's', width: 160, height: 90, fps: 30, durationInFrames: 20, background: '#223344', grain: 0.05, props: { name: 'x', ink: '#ffffff', unused: 0 } };
export default function V({ name, ink }: any) {
  const frame = useCurrentFrame(), ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => { const c = ref.current!.getContext('2d')!; c.fillStyle = frame >= 15 ? ink : '#808080'; c.fillRect(0, 0, 40, 40); });
  const picture = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="' + (frame === 13 ? ink : 'black') + '"/></svg>');
  return <AbsoluteFill><canvas ref={ref} width={40} height={40} style={{ width: 40, height: 40 }} /><img src={picture} width={20} height={20} /><style>{'.mark{width:10px;height:10px;background:' + (frame === 12 ? ink : 'red') + '}'}</style><div className="mark" />{frame < 10 ? 'same' : frame < 12 ? name : ''}<i style={{ position: 'absolute', left: frame * 4, top: 60, width: 9, height: 9, background: 'white' }} /></AbsoluteFill>;
}
`);
    await writeFile(join(dir, 'share.json'), JSON.stringify([{ name: 'ana', ink: '#ff0000', unused: 1 }, { name: 'raj', ink: '#00ff00', unused: 2 }, { name: 'mia', ink: '#00ff00', unused: 3 }]));
    const args = ['render', join(dir, 'share.tsx'), '--batch', join(dir, 'share.json'), '--output'];
    const shared = cli(...args, join(dir, 'shared-{{name}}.mp4')), apart = cli(...args, join(dir, 'apart-{{name}}.mp4'), '--no-reuse');
    expect(shared.status, shared.stderr + shared.stdout).toBe(0); expect(apart.status, apart.stderr + apart.stdout).toBe(0);
    // Frames 10 to 13 and 15 to 19 show the row; the third row has the second one's ink, so only its name (10 and 11) is new.
    expect(shared.stdout.match(/\d+ frames were already drawn/g)).toEqual(['11 frames were already drawn', '18 frames were already drawn']);
    expect(apart.stdout).not.toMatch(/already drawn/);
    const frames = (file: string) => spawnSync(ffmpegPath(), ['-v', 'error', '-i', join(dir, file), '-map', '0:v', '-f', 'framemd5', '-'], { encoding: 'utf8' }).stdout;
    for (const name of ['ana', 'raj', 'mia']) { expect(frames(`shared-${name}.mp4`).split('\n').length).toBeGreaterThan(20); expect(frames(`shared-${name}.mp4`), name).toBe(frames(`apart-${name}.mp4`)); }
    expect(frames('shared-ana.mp4')).not.toBe(frames('shared-raj.mp4'));
  }, 300_000);

  it('takes --var as one props value for a single render', () => {
    const run = cli('render', join(dir, 'video.tsx'), '--var', 'color=#ff0000', '--output', join(dir, 'single.mp4'));
    expect(run.status, run.stderr + run.stdout).toBe(0);
    const p = pixel(join(dir, 'single.mp4'));
    expect(p[0]! > 200 && p[2]! < 60, `single ${p}`).toBe(true);
  }, 200_000);
});
