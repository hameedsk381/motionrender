import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { ffmpegPath } from '@ove/ffmpeg';
import { recordedSounds } from '@ove/schema';
import { sfxFile } from '../../packages/core/src/audio';

let dir: string;
beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'ove-sounds-')); });
afterAll(async () => { await rm(dir, { recursive: true, force: true }); });

const rate = 48000;
const samples = (file: string) => { const out = spawnSync(ffmpegPath(), ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(rate), '-f', 'f32le', '-'], { maxBuffer: 1e9 }).stdout; return new Float32Array(out.buffer.slice(out.byteOffset, out.byteOffset + out.length)); };
const rms = (x: Float32Array, from: number, to: number) => { let sum = 0; const a = Math.round(from * rate), b = Math.min(x.length, Math.round(to * rate)); for (let i = a; i < b; i++) sum += x[i]! ** 2; return Math.sqrt(sum / Math.max(1, b - a)); };

describe('recorded sounds', () => {
  it('are all as long as listed, and heard', async () => {
    for (const [name, { seconds }] of Object.entries(recordedSounds)) { const x = samples(await sfxFile(name));
      expect(Math.abs(x.length / rate - seconds), name).toBeLessThan(0.03); expect(rms(x, 0, seconds), name).toBeGreaterThan(0.01); }
  }, 120_000);

  it('play where a video puts them, and a background repeats without a gap', async () => {
    await writeFile(join(dir, 'v.tsx'), `import { AbsoluteFill, Audio, Sequence } from '@ove/react';
export const config = { id: 's', width: 160, height: 90, fps: 30, durationInFrames: 450, background: '#223344' };
export default function V() { return <AbsoluteFill><Sequence from={60} durationInFrames={20}><Audio src="sfx:page-turn" /></Sequence>
  <Sequence from={120} durationInFrames={330}><Audio src="sfx:water-loop" loop /></Sequence></AbsoluteFill>; }
`);
    const out = join(dir, 'v.mp4'), run = spawnSync(process.execPath, [resolve('node_modules/tsx/dist/cli.mjs'), resolve('packages/cli/src/index.ts'), 'render', join(dir, 'v.tsx'), '--output', out], { encoding: 'utf8' });
    expect(run.status, run.stderr + run.stdout).toBe(0); const x = samples(out);
    expect(rms(x, 0, 1.9)).toBeLessThan(0.001); expect(rms(x, 2, 2.4)).toBeGreaterThan(0.02); expect(rms(x, 2.8, 3.9)).toBeLessThan(0.001);
    // The water is 9.19 s long, so from 4 s it starts again at 13.19 s: no quiet moment there.
    for (let t = 13; t < 13.4; t += 0.01) expect(rms(x, t, t + 0.01), `at ${t.toFixed(2)} s`).toBeGreaterThan(0.01);
  }, 180_000);
});
