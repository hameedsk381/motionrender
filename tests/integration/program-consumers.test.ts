import { afterAll, beforeAll, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// The words a React video speaks (<Captions>) and its named scenes are in its manifest, so `mr captions` can write a subtitle file for it and `mr review` draws a strip
// around each cut: neither could see them while a video was only a composition with one scene.
let dir = '';
const run = (args: string[]) => new Promise<{ code: number | null; out: string }>((done, fail) => {
  const child = spawn(process.execPath, [join(process.cwd(), 'node_modules/tsx/dist/cli.mjs'), join(process.cwd(), 'packages/cli/src/index.ts'), ...args], { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; child.stdout.on('data', d => { out += d; }); child.stderr.on('data', d => { out += d; });
  child.on('error', fail); child.on('close', code => done({ code, out }));
});

beforeAll(() => { dir = mkdtempSync(join(tmpdir(), 'ove-consumers-')); copyFileSync(join(process.cwd(), 'tests/integration/fixtures/captions-fixture.tsx'), join(dir, 'video.tsx')); });
afterAll(() => rmSync(dir, { recursive: true, force: true }));

it('exports the captions of a React video as a subtitle file, placed in the whole video', async () => {
  const done = await run(['captions', 'video.tsx', '--output', 'captions.srt']);
  expect(done.code, done.out).toBe(0);
  const srt = readFileSync(join(dir, 'captions.srt'), 'utf8');
  expect(srt).toContain('00:00:00,000 --> 00:00:01,600');
  expect(srt).toContain('Short links are IDs.');
  expect(existsSync(join(dir, 'composition.json'))).toBe(false);
}, 120_000);

it('draws a strip around the cut between named scenes in a review', async () => {
  const done = await run(['review', 'video.tsx', '--output', 'review.png']);
  expect(done.code, done.out).toBe(0);
  expect(existsSync(join(dir, 'review-seams.png'))).toBe(true);
}, 180_000);
