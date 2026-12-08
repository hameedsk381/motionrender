import { afterAll, beforeAll, expect, it } from 'vitest';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runBuild } from '../../packages/cli/src/build';

// Building a React video finds its sound and footage by discovery (one render that shows every Sequence's children), checks that against ordinary renders, and writes
// what it found to manifest.json beside composition.json. Looking at every frame (MR_SCAN_MEDIA=all) is the way it always did it, and has to give the same composition.
let dir = '';
const fixtures = join(process.cwd(), 'tests/integration/fixtures');
const build = async (fixture: string, name: string, scanAll: boolean) => {
  if (scanAll) process.env.MR_SCAN_MEDIA = 'all'; else delete process.env.MR_SCAN_MEDIA;
  try { await runBuild(['build', join(fixtures, fixture), '--output', join(dir, name, 'composition.json')]); } finally { delete process.env.MR_SCAN_MEDIA; }
  return { composition: JSON.parse(await readFile(join(dir, name, 'composition.json'), 'utf8')), manifest: JSON.parse(await readFile(join(dir, name, 'manifest.json'), 'utf8')) };
};

beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'ove-manifest-')); await writeFile(join(fixtures, 'clip.mp4'), '', { flag: 'a' }); }, 60_000);
afterAll(async () => { await rm(dir, { recursive: true, force: true }); await rm(join(fixtures, 'clip.mp4'), { force: true }); });

it('finds the same sound and footage by discovery as by looking at every frame, and lists captions and scenes', async () => {
  const discovered = await build('media-static-fixture.tsx', 'discovery', false), scanned = await build('media-static-fixture.tsx', 'scan', true);
  expect(discovered.manifest.found).toBe('discovery');
  expect(scanned.manifest.found).toBe('scan');
  expect(JSON.stringify(discovered.composition)).toBe(JSON.stringify(scanned.composition));
  expect(discovered.manifest.media.map((c: any) => [c.kind, c.src, c.from, c.to])).toEqual([['video', 'clip.mp4', 0, 40], ['audio', 'sfx:whoosh', 0, 40], ['audio', 'sfx:pop', 40, 65], ['audio', 'sfx:pop', 65, 90]]);
  expect(discovered.manifest.markers.map((m: any) => [m.label, m.from, m.to])).toEqual([['Hook', 0, 40], ['Loop', 40, 90]]);
  expect(discovered.manifest.captions).toHaveLength(1);
  expect(discovered.manifest.captions[0]).toMatchObject({ from: 0, to: 40, clockStart: 0 });
}, 180_000);

it('falls back to every frame when the footage moves, and still gives the same composition', async () => {
  await writeFile(join(fixtures, 'clip.mp4'), '', { flag: 'a' });
  const found = await build('media-fixture.tsx', 'moving', false), scanned = await build('media-fixture.tsx', 'moving-scan', true);
  expect(found.manifest.found).toBe('scan');
  expect(JSON.stringify(found.composition)).toBe(JSON.stringify(scanned.composition));
  expect(found.manifest.media.some((c: any) => c.motion?.length)).toBe(true);
}, 180_000);
