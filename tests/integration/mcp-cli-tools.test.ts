import { expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cliArgs } from '../../packages/cli/src/mcp-cli-tools';

// guide, palette, reel, voice and stock were CLI-only; over MCP they run the same command and return what it prints.
const call = (requests: object[]): Promise<any[]> => new Promise((done, fail) => {
  const proc = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'packages/cli/src/index.ts', 'mcp'], { stdio: ['pipe', 'pipe', 'ignore'] });
  let out = ''; proc.stdout.on('data', d => { out += d; }); proc.on('error', fail);
  proc.on('close', () => done(out.split('\n').map(line => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean)));
  proc.stdin.end(requests.map(r => JSON.stringify(r)).join('\n') + '\n');
});

it('maps each tool to the mr command it stands for', () => {
  expect(cliArgs('motionrender_reel', { action: 'build', dir: 'r', render: 'draft' })).toEqual(['reel', 'build', 'r', '--draft']);
  expect(cliArgs('motionrender_reel', { action: 'init', dir: 'r', template: '3d', voice: 'te-IN-ShrutiNeural' })).toEqual(['reel', 'init', 'r', '--voice', 'te-IN-ShrutiNeural', '--template', '3d']);
  expect(cliArgs('motionrender_palette', { brand: '#2f5bff', mode: 'light' })).toEqual(['palette', '--brand', '#2f5bff', '--mode', 'light']);
  expect(cliArgs('motionrender_voice', { text: 'Hello', rate: -10 })).toEqual(['voice', 'Hello', '--rate', '-10']);
  expect(cliArgs('motionrender_inspect', {})).toBeUndefined();
});

it('lists the tools and runs guide, palette and reel init over MCP', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mr-mcp-cli-')), reel = join(dir, 'reel');
  try {
    const tool = (id: number, name: string, args: object) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } });
    const replies = await call([{ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }, tool(2, 'motionrender_guide', { name: 'floor' }), tool(3, 'motionrender_palette', {}),
      tool(4, 'motionrender_reel', { action: 'init', dir: reel }), tool(5, 'motionrender_guide', { name: 'no-such-guide' })]);
    const byId = (id: number) => replies.find(r => r.id === id);
    const names = byId(1).result.tools.map((t: any) => t.name);
    for (const name of ['motionrender_guide', 'motionrender_palette', 'motionrender_reel', 'motionrender_voice', 'motionrender_stock']) expect(names).toContain(name);
    expect(byId(2).result.isError).toBe(false);
    expect(byId(2).result.content[0].text.length).toBeGreaterThan(200);
    expect(byId(3).result.content[0].text).toMatch(/obsidian-ember/);
    expect(byId(4).result.isError).toBe(false);
    expect(existsSync(join(reel, 'reel.json'))).toBe(true);
    expect(byId(5).result.isError).toBe(true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}, 180_000);
