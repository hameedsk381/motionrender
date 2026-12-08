import { describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compositionJsonSchema, explainerJsonSchema } from '@ove/schema';
import { schemaSlice, sliceNames } from '../../packages/cli/src/schema-slice';
import { pinnedMcpCommand } from '../../packages/cli/src/agent-setup';

// What an agent reads and runs: schema slices small enough to hold, an MCP server pinned to the project's version, and MCP calls traced like commands.
describe('schema slices', () => {
  it('give one scene kind or layer type in a few KB instead of the whole schema', () => {
    expect(sliceNames(explainerJsonSchema, 'kind')).toContain('stat');
    expect(sliceNames(compositionJsonSchema, 'type')).toEqual(expect.arrayContaining(['text', 'rect', 'react', 'group']));
    const stat = schemaSlice(explainerJsonSchema, 'kind', 'stat'), text = schemaSlice(compositionJsonSchema, 'type', 'text');
    expect(stat.properties.kind.const).toBe('stat');
    expect(text.properties.type.const).toBe('text');
    expect(JSON.stringify(text).length).toBeLessThan(JSON.stringify(compositionJsonSchema).length / 10);
    expect(() => schemaSlice(explainerJsonSchema, 'kind', 'nope')).toThrow(/Scene kinds: .*stat/);
  });
});

describe('the MCP command written by setup', () => {
  it('runs the version installed in the project', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mr-pin-'));
    try {
      mkdirSync(join(dir, 'node_modules', 'motionrender'), { recursive: true });
      writeFileSync(join(dir, 'node_modules', 'motionrender', 'package.json'), JSON.stringify({ name: 'motionrender', version: '9.8.7' }));
      expect(await pinnedMcpCommand(dir)).toEqual({ command: 'npx', args: ['-y', 'motionrender@9.8.7', 'mcp'] });
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('MCP tool calls in the trace', () => {
  it('are written like the command they stand for', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mr-mcp-trace-')), trace = join(dir, 'trace.jsonl');
    try {
      await new Promise<void>((done, fail) => {
        const proc = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'packages/cli/src/index.ts', 'mcp'], { stdio: ['pipe', 'ignore', 'ignore'], env: { ...process.env, MR_TRACE_FILE: trace } });
        proc.on('error', fail); proc.on('close', () => done());
        proc.stdin.end([{ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'motionrender_schema', arguments: { kind: 'explainer', scene: 'stat' } } },
          { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'motionrender_schema', arguments: { kind: 'explainer', scene: 'nope' } } }].map(r => JSON.stringify(r)).join('\n') + '\n');
      });
      const lines = readFileSync(trace, 'utf8').trim().split('\n').map(line => JSON.parse(line));
      const own = lines.filter(line => line.via === 'mcp');
      expect(own.map(line => [line.argv[0], line.exit])).toEqual([['schema', 0], ['schema', 1]]);
      expect(own[1].error).toMatch(/No kind "nope"/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }, 60_000);
});
