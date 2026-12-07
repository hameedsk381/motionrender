import { expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// The agent evaluation counts failed commands; the trace also keeps the last line the command printed to stderr, so a failure has a reason.
it('records why a traced command failed, and nothing extra when it succeeds', () => {
  const trace = join(mkdtempSync(join(tmpdir(), 'mr-trace-')), 'trace.jsonl');
  const run = (...args: string[]) => spawnSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'packages/cli/src/index.ts', ...args], { env: { ...process.env, MR_TRACE_FILE: trace }, encoding: 'utf8' });
  run('validate', 'no-such-file.json');
  run('guide', 'floor');
  const lines = readFileSync(trace, 'utf8').trim().split('\n').map(l => JSON.parse(l));
  expect(lines[0].exit).not.toBe(0);
  expect(String(lines[0].error).length).toBeGreaterThan(5);
  expect(lines[1].exit).toBe(0);
  expect(lines[1].error).toBeUndefined();
}, 60_000);
