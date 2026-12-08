import { afterAll, beforeAll, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// An agent working through MCP can use a video.tsx like one working on the command line: validate it, look inside it, draw a frame, review it and render it, without a composition.json.
let dir = '';
beforeAll(() => { dir = mkdtempSync(join(tmpdir(), 'ove-mcp-tsx-')); copyFileSync(join(process.cwd(), 'tests/integration/fixtures/captions-fixture.tsx'), join(dir, 'video.tsx')); });
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const call = (requests: object[]) => new Promise<any[]>((done, fail) => {
  const proc = spawn(process.execPath, [join(process.cwd(), 'node_modules/tsx/dist/cli.mjs'), join(process.cwd(), 'packages/cli/src/index.ts'), 'mcp'], { stdio: ['pipe', 'pipe', 'ignore'] });
  let out = ''; proc.stdout.on('data', d => { out += d; }); proc.on('error', fail);
  proc.on('close', () => done(out.split('\n').map(line => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean)));
  proc.stdin.end(requests.map(r => JSON.stringify(r)).join('\n') + '\n');
});

it('validates, inspects, draws, reviews and renders a video.tsx', async () => {
  const file = join(dir, 'video.tsx'), still = join(dir, 'still.png'), sheet = join(dir, 'review.png'), video = join(dir, 'out.mp4');
  const tool = (id: number, name: string, args: object) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } });
  const replies = await call([tool(1, 'motionrender_validate', { file }), tool(2, 'motionrender_inspect', { file }), tool(3, 'motionrender_render_still', { file, frame: 10, output: still }),
    tool(4, 'motionrender_review_video', { file, output: sheet }), tool(5, 'motionrender_render_video', { file, output: video, scale: 0.5 })]);
  const text = (id: number) => { const r = replies.find(x => x.id === id)!.result; expect(r.isError, r.content[0].text).toBe(false); return r.content[0].text as string; };
  expect(text(1)).toContain('640x360');
  const inspected = text(2);
  expect(inspected).toContain('"Hook"');           // the named scenes the video contains
  expect(inspected).toContain('"captions": 1');
  text(3); expect(statSync(still).size).toBeGreaterThan(1000);
  expect(text(4)).toContain('Seams:');             // a strip around the cut between the named scenes
  expect(existsSync(join(dir, 'review-seams.png'))).toBe(true);
  text(5); expect(statSync(video).size).toBeGreaterThan(1000);
  expect(existsSync(join(dir, '.motionrender', 'composition.json'))).toBe(false);
}, 400_000);
