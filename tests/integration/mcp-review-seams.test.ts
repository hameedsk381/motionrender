import { expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const source = `import { AbsoluteFill, Sequence } from 'motionrender/react';
export const config = { id: 'cuts', name: 'Cuts', width: 640, height: 360, fps: 30, durationInFrames: 60, background: '#ffffff' };
const Line = ({ text }: { text: string }) => <div style={{ position: 'absolute', left: 60, top: 120, color: '#111111', fontFamily: 'Inter', fontWeight: 700, fontSize: 64, lineHeight: 1.3 }}>{text}</div>;
export default function Video() { return <AbsoluteFill><Sequence name="One" from={0} durationInFrames={30}><Line text="First" /></Sequence><Sequence name="Two" from={30} durationInFrames={30}><Line text="Second" /></Sequence></AbsoluteFill>; }
`;

// The MCP review gives an agent the same seam strip as `mr review`: four frames around every cut, written beside the contact sheet.
it('motionrender_review_video writes a seams sheet and names it', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mr-mcp-seams-')), output = join(dir, 'review.png');
  try {
    writeFileSync(join(dir, 'video.tsx'), source);
    const request = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'motionrender_review_video', arguments: { file: join(dir, 'video.tsx'), output } } };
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
