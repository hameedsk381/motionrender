import { expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// The MCP review gives an agent the same seam strip as `mr review`: four frames around every cut, written beside the contact sheet.
it('motionrender_review_video writes a seams sheet and names it', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mr-mcp-seams-')), output = join(dir, 'review.png');
  try {
    const request = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'motionrender_review_video', arguments: { file: resolve('examples/semantic-plan/composition.json'), output } } };
    const stdout: string = await new Promise((done, fail) => {
      const proc = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'packages/cli/src/index.ts', 'mcp'], { stdio: ['pipe', 'pipe', 'ignore'] });
      let out = ''; proc.stdout.on('data', d => { out += d; }); proc.on('error', fail); proc.on('close', () => done(out));
      proc.stdin.end(JSON.stringify(request) + '\n');
    });
    const reply = stdout.split('\n').map(line => { try { return JSON.parse(line); } catch { return null; } }).find(r => r?.id === 1);
    const text: string = reply.result.content[0].text;
    expect(text).toContain(`Seams: ${join(dir, 'review-seams.png')}`);
    expect(existsSync(output)).toBe(true);
    expect(existsSync(join(dir, 'review-seams.png'))).toBe(true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}, 180_000);
