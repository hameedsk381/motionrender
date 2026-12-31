import { afterAll, beforeAll, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serveFile } from '../../services/api/src/http';

// People's own uploads and renders go through the same function as the landing page's clips. Only the clips may be kept by a browser or a proxy on the way.
let dir = '', server: Server, base = '';
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ove-serve-')); await writeFile(join(dir, 'mine.mp4'), 'somebody’s own video');
  server = createServer((req, res) => { void serveFile(req, res, join(dir, 'mine.mp4'), req.url === '/open' ? { open: true } : undefined); });
  await new Promise<void>(ok => server.listen(0, '127.0.0.1', ok)); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => { server.close(); await rm(dir, { recursive: true, force: true }); });

it('never lets a person\'s own file be kept, whole or in part', async () => {
  for (const headers of [{}, { range: 'bytes=0-3' }] as Record<string, string>[]) {
    const reply = await fetch(`${base}/private`, { headers });
    expect(reply.headers.get('cache-control')).toBe('no-store');
    expect(reply.headers.get('etag')).toBeNull();
  }
  expect((await fetch(`${base}/private`, { headers: { 'if-none-match': '*' } })).status).toBe(200);
});

it('lets the site\'s own files be kept', async () => {
  const reply = await fetch(`${base}/open`), tag = reply.headers.get('etag')!;
  expect(reply.headers.get('cache-control')).toBe('public, max-age=3600');
  expect(reply.headers.get('content-security-policy')).toBe('sandbox');
  expect((await fetch(`${base}/open`, { headers: { 'if-none-match': `W/${tag}` } })).status).toBe(304);
});
