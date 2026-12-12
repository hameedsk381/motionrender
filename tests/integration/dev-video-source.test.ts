import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { starterReactDir } from '../../packages/cli/src/init';
import { startDevServer, type DevServer } from '../../packages/cli/src/dev';

// `mr dev video.tsx`: the preview builds the video itself, serves its frames, reloads when the source is saved, and never writes JSON over code.
let dir = '', file = '', dev: DevServer;
const get = (path: string) => fetch(new URL(path, dev.url));
const state = async () => (await (await get('/api/state')).json()) as { version: number; error: string | null };
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ove-devsrc-')); file = join(dir, 'video.tsx');
  await copyFile(join(starterReactDir, 'video.tsx'), file);
  dev = await startDevServer(file, { port: 3560, concurrency: 1 });
}, 240_000);
afterAll(async () => { await dev?.close(); if (dir) await rm(dir, { recursive: true, force: true }); });

describe('dev server on a video.tsx', () => {
  it('builds it, runs its code and draws a frame', async () => {
    expect((await state()).error).toBeNull();
    const frame = await get('/api/frame?f=10');
    expect(frame.status).toBe(200);
    expect((await frame.arrayBuffer()).byteLength).toBeGreaterThan(2_000);
    expect(((await (await get('/api/source')).json()) as { allowCode: boolean }).allowCode).toBe(true);
  }, 240_000);

  it('refuses studio edits, which would write JSON over the code', async () => {
    const before = await readFile(file, 'utf8');
    const response = await fetch(new URL('/api/layer', dev.url), { method: 'POST', headers: { origin: new URL(dev.url).origin, 'content-type': 'application/json' }, body: JSON.stringify({ id: 'x', set: { y: 1 } }) });
    expect(response.status).toBe(400);
    expect(await readFile(file, 'utf8')).toBe(before);
  });

  it('reloads when the source is saved', async () => {
    const first = (await state()).version, source = await readFile(file, 'utf8');
    await writeFile(file, source + '\n// saved\n');
    for (let i = 0; i < 120 && (await state()).version === first; i++) await new Promise(ok => setTimeout(ok, 500));
    const after = await state();
    expect(after.version).toBeGreaterThan(first);
    expect(after.error).toBeNull();
  }, 120_000);
});
