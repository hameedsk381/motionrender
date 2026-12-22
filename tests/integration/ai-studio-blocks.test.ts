import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { request } from 'node:http';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startAiStudio, type AiStudioServer } from '../../packages/cli/src/ai-studio';

// The studio makes, plays and edits a video made of blocks (props.json "blocks" + the generated video.tsx): the detail lists the instances with each setting's value, type and
// default, the Player gets the built bundle, and every edit is one saved revision of props.json.
let root: string, studio: AiStudioServer, port: number;
function send(method: string, path: string, body?: unknown): Promise<{ status: number; json: any; body: Buffer; type: string }> {
  return new Promise((ok, fail) => {
    const headers: Record<string, string> = { host: `127.0.0.1:${port}` };
    if (method === 'POST') { headers.origin = `http://127.0.0.1:${port}`; headers['content-type'] = 'application/json'; }
    const req = request({ host: '127.0.0.1', port, method, path, headers }, res => {
      const chunks: Buffer[] = []; res.on('data', c => chunks.push(c));
      res.on('end', () => { const buffer = Buffer.concat(chunks), text = buffer.toString('utf8'); let json: any; try { json = JSON.parse(text); } catch { /* not JSON */ }
        ok({ status: res.statusCode ?? 0, json, body: buffer, type: String(res.headers['content-type'] ?? '') }); });
    });
    req.on('error', fail); req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}
const detail = async (id: string) => (await send('GET', `/api/project?id=${id}`)).json;

beforeAll(async () => { root = await mkdtemp(join(tmpdir(), 'ove-blocks-')); studio = await startAiStudio({ outDir: root, provider: 'mock', port: 3497 }); port = Number(new URL(studio.url).port); });
afterAll(async () => { await studio?.close(); if (root) await rm(root, { recursive: true, force: true }); });

describe('a video made of blocks in the studio', () => {
  let id = '';
  it('is what New makes: props.json and the generated video.tsx, no composition.json', async () => {
    const made = await send('POST', '/api/project/blank', { name: 'Block video', aspect: '9:16' }); expect(made.status).toBe(200); id = made.json.id;
    expect((await readdir(join(root, id))).filter(name => !name.startsWith('.')).sort()).toEqual(['assets', 'props.json', 'video.tsx']);
    const listed = (await send('GET', '/api/projects')).json.projects.find((project: any) => project.id === id);
    expect(listed).toMatchObject({ name: 'Block video', width: 1080, height: 1920 });
  });

  it('gives the editor its instance list and settings, and the Player the built bundle', async () => {
    const d = await detail(id);
    expect(d).toMatchObject({ project: 'blocks', blockTheme: 'ink', mode: 'finished' });
    expect(d.blockList[0]).toMatchObject({ path: 'scenes[0]', where: 'scenes', block: 'title-hero', startFrame: 0 });
    const slot = d.blocks[0]; expect(slot.path).toBe('scenes[0]'); expect(slot.params[0]).toMatchObject({ name: expect.any(String), type: expect.stringMatching(/string|number|boolean|color/) });
    expect(slot.params.every((param: any) => 'value' in param && 'default' in param)).toBe(true);
    // The Player plays the built bundle: one react layer, whose file the studio serves.
    const layer = d.source.raw.scenes[0].layers.find((l: any) => l.type === 'react'); expect(layer.src).toMatch(/\.motionrender\/.*\.bundle\.js\?v=\d+$/);
    expect((await send('GET', `/files/${id}/${layer.src}`)).status).toBe(200);
  });

  it('adds, fills in, moves and removes blocks, and applies a look: each one saved change', async () => {
    expect((await send('POST', '/api/add-block', { id, block: 'big-stat', frames: 75, set: { value: '48 h' } })).json).toMatchObject({ placed: 'big-stat', where: 'scenes[1]' });
    let d = await detail(id);
    expect(d.blockList.map((item: any) => item.block)).toEqual(['title-hero', 'big-stat']); expect(d.blockList[1]).toMatchObject({ startFrame: d.blockList[0].frames, frames: 75 });
    const stat = d.blocks.find((slot: any) => slot.path === 'scenes[1]'); expect(stat.params.find((param: any) => param.name === 'value').value).toBe('48 h');

    expect((await send('POST', '/api/blocks/props', { id, edits: [{ path: 'scenes[1]', values: { value: '72 h' } }] })).status).toBe(200);
    expect((await send('POST', '/api/blocks/props', { id, edits: [{ path: 'scenes[1]', values: { nonsense: 'x' } }] })).status).toBeGreaterThanOrEqual(400);
    expect((await send('POST', '/api/blocks/arrange', { id, action: 'move', path: 'scenes[1]', to: 0 })).status).toBe(200);
    d = await detail(id); expect(d.blockList.map((item: any) => item.block)).toEqual(['big-stat', 'title-hero']);
    expect((await send('POST', '/api/theme', { id, theme: 'paper' })).status).toBe(200);
    expect((await send('POST', '/api/theme', { id, theme: 'not-a-look' })).status).toBeGreaterThanOrEqual(400);
    expect((await detail(id)).blockTheme).toBe('paper');
    expect((await send('POST', '/api/blocks/arrange', { id, action: 'remove', path: 'scenes[0]' })).status).toBe(200);
    expect((await send('POST', '/api/blocks/arrange', { id, action: 'remove', path: 'scenes[0]' })).status).toBeGreaterThanOrEqual(400);   // a video keeps one scene
    d = await detail(id); expect(d.blockList.map((item: any) => item.block)).toEqual(['title-hero']);

    const props = JSON.parse(await readFile(join(root, id, 'props.json'), 'utf8'));
    expect(props.blocks.theme).toBe('paper'); expect(props.blocks.scenes).toHaveLength(1);
    const history = (await send('GET', `/api/history?file=${id}/composition.json`)).json.revisions;
    expect(history.length).toBeGreaterThanOrEqual(6); expect(history.some((revision: any) => /Look: paper/.test(revision.label))).toBe(true);
  });

  it('restores an earlier revision, draws a still from the bundle, and refuses scene-data edits', async () => {
    const history = (await send('GET', `/api/history?file=${id}/composition.json`)).json.revisions;
    const withStat = history.find((revision: any) => revision.scenes === 2);
    expect((await send('POST', '/api/restore', { file: `${id}/composition.json`, n: withStat.n })).status).toBe(200);
    expect((await detail(id)).blockList).toHaveLength(2);
    const still = await send('GET', `/api/still?file=${id}/composition.json&frame=5`);
    expect(still.status).toBe(200); expect(still.type).toBe('image/png');
    expect((await send('POST', '/api/text', { id, path: 'scenes[0].layers[0]', content: 'x' })).status).toBeGreaterThanOrEqual(400);
  });
});
