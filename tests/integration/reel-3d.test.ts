import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ffmpegPath } from '@ove/core';
import { makeReport, makeVideo } from '../../packages/cli/src/make';
import { initReel, planReel } from '../../packages/cli/src/reel-command';

// The 3D explainer starter built for real (Chromium draws the low-poly world), with generated tones in place of a recording so no network is needed.
let dir = '';
const run = (args: string[]) => { const r = spawnSync(ffmpegPath(), ['-v', 'error', '-y', ...args], { encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr); };
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ove-reel3d-'));
  await initReel(dir, { template: '3d' });
  const reel = JSON.parse((await import('node:fs')).readFileSync(join(dir, 'reel.json'), 'utf8'));
  const words = (text: string, from: number) => text.split(' ').map((word, i) => ({ text: word, start: from + i * 0.3, end: from + i * 0.3 + 0.25 }));
  const recordings = reel.lines.slice(0, 3).map((line: { say: string }, i: number) => ({ audio: `assets/line${i}.wav`, seconds: 1.6, words: words(line.say.split(' ').slice(0, 5).join(' '), 0.1) }));
  for (let i = 0; i < recordings.length; i++) run(['-f', 'lavfi', '-i', `sine=frequency=${300 + i * 60}:duration=1.6`, join(dir, 'assets', `line${i}.wav`)]);
  reel.lines = reel.lines.slice(0, 3);
  reel.music = undefined;
  await writeFile(join(dir, 'reel.json'), JSON.stringify(reel));
  await writeFile(join(dir, 'reel.timing.json'), JSON.stringify(planReel(recordings)));
}, 120_000);
afterAll(() => rm(dir, { recursive: true, force: true }));

describe('3D reel template', () => {
  it('builds a vertical 3D explainer: a world the camera flies through, pop captions, a tag', async () => {
    const result = await makeVideo({ file: join(dir, 'video.tsx'), every: 15 });
    const report = makeReport(result);
    expect(result.problems, report).toEqual([]);
    expect(report).not.toMatch(/ERROR/);
    expect(result.summary).toMatchObject({ width: 1080, height: 1920 });
  }, 400_000);
});
