import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ffmpegPath } from '@ove/core';
import { makeReport, makeVideo } from '../../packages/cli/src/make';
import { initReel, planReel } from '../../packages/cli/src/reel-command';

// A reel built end to end without the network: the recordings are generated tones with hand-written word times, so only the build, the review and the pictures are under test.
let dir = '';
const run = (args: string[]) => { const r = spawnSync(ffmpegPath(), ['-v', 'error', '-y', ...args], { encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr); };
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ove-reel-'));
  await initReel(dir, { voice: 'te-IN-ShrutiNeural' });
  await mkdir(join(dir, 'assets'), { recursive: true });
  run(['-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=1', '-frames:v', '1', join(dir, 'assets', 'shot0.png')]);
  run(['-f', 'lavfi', '-i', 'sine=frequency=330:duration=2.5', join(dir, 'assets', 'line0.wav')]);
  run(['-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', join(dir, 'assets', 'line1.wav')]);
  const words = (text: string[], from: number) => text.map((word, i) => ({ text: word, start: from + i * 0.45, end: from + i * 0.45 + 0.4 }));
  await writeFile(join(dir, 'reel.json'), JSON.stringify({ title: 'Test reel', format: 'vertical', voice: 'te-IN-ShrutiNeural', palette: 'obsidian-ember', lines: [
    { say: 'పానీ పూరీ లాభం ఎంత', image: 'assets/shot0.png' },
    { say: 'ఇరవై రూపాయలు', illustration: 'coin', title: '₹20' },
  ] }));
  await writeFile(join(dir, 'reel.timing.json'), JSON.stringify(planReel([{ audio: 'assets/line0.wav', seconds: 2.5, words: words(['పానీ', 'పూరీ', 'లాభం', 'ఎంత'], 0.1) }, { audio: 'assets/line1.wav', seconds: 2, words: words(['ఇరవై', 'రూపాయలు'], 0.1) }])));
});
afterAll(() => rm(dir, { recursive: true, force: true }));

describe('reel', () => {
  it('builds a vertical short from reel.json: a picture that moves, an illustration, pop captions in Telugu', async () => {
    const result = await makeVideo({ file: join(dir, 'video.tsx'), every: 15 });
    const report = makeReport(result);
    expect(result.problems, report).toEqual([]);
    expect(report).not.toMatch(/ERROR/);
    expect(report).not.toMatch(/image-missing/);
    expect(result.summary).toMatchObject({ width: 1080, height: 1920 });
    expect(result.summary!.seconds).toBeGreaterThan(4);
  }, 300_000);
});
