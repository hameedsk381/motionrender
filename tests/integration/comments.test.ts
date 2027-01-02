import { afterAll, beforeAll, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startDevServer, type DevServer } from '../../packages/cli/src/dev';
import { cliArgs } from '../../packages/cli/src/mcp-cli-tools';

// A person clicks the picture in `mr dev`; whoever edits the film reads it in `mr make` and closes it, and the preview hears of it without rebuilding.
let dir = '', film = '', dev: DevServer;
const root = join(__dirname, '..', '..');
// Not spawnSync: the preview server runs in this process, and would stand still meanwhile.
const cli = (...args: string[]) => new Promise<{ status: number | null; stdout: string; stderr: string }>((ok, fail) => { const child = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'packages/cli/src/index.ts', ...args], { cwd: root }); let stdout = '', stderr = '';
  child.stdout.on('data', d => { stdout += d; }); child.stderr.on('data', d => { stderr += d; }); child.on('error', fail); child.on('close', status => ok({ status, stdout, stderr })); });
const json = async (path: string) => (await fetch(new URL(path, dev.url))).json() as Promise<any>;
const post = (body: unknown, origin = new URL(dev.url).origin) => fetch(new URL('/api/comments', dev.url), { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) });
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ove-comments-')); film = join(dir, 'video.tsx');
  await writeFile(film, `import { AbsoluteFill, Sequence } from '@ove/react';
export const config = { id: 'c', width: 640, height: 360, fps: 30, durationInFrames: 60, background: '#101828' };
export default function V() { return <AbsoluteFill><Sequence name="Opening" from={0} durationInFrames={60}><div style={{ position: 'absolute', left: 100, top: 100, width: 400, fontSize: 48, color: 'white' }}>Doors open at 7</div></Sequence></AbsoluteFill>; }
`);
  dev = await startDevServer(film, { port: 3580, concurrency: 1 });
}, 240_000);
afterAll(async () => { await dev?.close(); if (dir) await rm(dir, { recursive: true, force: true }); });

it('goes from a click to the editor and back', async () => {
  expect(await json('/api/comments')).toEqual({ enabled: true, comments: [] });
  expect((await post({ action: 'add', frame: 30, x: 180, y: 130, text: 'Make this bigger' }, 'http://evil.example')).status).toBe(403);
  expect((await post({ action: 'add', frame: 60, x: 180, y: 130, text: 'Past the end' })).status).toBe(400);
  const version = (await json('/api/state')).version;
  expect(await (await post({ action: 'add', frame: 30, x: 180, y: 130, text: 'Make this bigger' })).json()).toEqual({ ok: true });
  expect((await json('/api/comments')).comments).toEqual([{ id: 1, frame: 30, seconds: 1, x: 180, y: 130, on: '"Doors open at 7"', scene: 'Opening', text: 'Make this bigger', status: 'open' }]);

  const made = await cli('make', film, '--sheet', join(dir, 'sheet.png'));
  expect(made.stdout).toContain('1. 1.00 s (frame 30), scene Opening, at 180,130 on "Doors open at 7": Make this bigger');

  // Closed by the editor from the command line: every open preview is told, and the film is not built again for it.
  const abort = new AbortController(), events = await fetch(new URL('/api/events', dev.url), { signal: abort.signal }), reader = events.body!.getReader();
  const closed = await cli(...cliArgs('motionrender_comments', { file: film, done: 1, note: 'Now 64px' })!);
  expect(closed.status, closed.stderr).toBe(0); expect(closed.stdout).toContain('Nothing left to do');
  let heard = ''; while (!heard.includes('event: comments')) { const { value, done } = await reader.read(); if (done) break; heard += new TextDecoder().decode(value); } abort.abort();
  expect(heard).not.toContain('event: change');
  expect((await json('/api/comments')).comments[0]).toMatchObject({ status: 'done', note: 'Now 64px' }); expect((await json('/api/state')).version).toBe(version);
  expect((await cli('comments', film, '--done', '7')).stderr).toContain('There is no comment 7');
}, 240_000);
