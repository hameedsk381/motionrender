import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildVideoSource } from '../../packages/cli/src/build';

// Ready-made blocks, explainer scripts and video plans were removed: every way in says so, and what to do instead, rather than "unknown command".
let dir = '';
beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'ove-no-blocks-')); });
afterAll(() => rm(dir, { recursive: true, force: true }));
const mr = (...args: string[]) => { const run = spawnSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'packages/cli/src/index.ts', ...args], { encoding: 'utf8' }); return { status: run.status, text: run.stdout + run.stderr }; };

describe('blocks are gone', () => {
  it.each([[['blocks']], [['add', 'big-stat', 'reel']], [['theme', 'ink', 'reel']], [['init', 'reel', '--blocks']]])('mr %s', args => {
    const { status, text } = mr(...args);
    expect(status).not.toBe(0); expect(text).toContain('were removed in 0.15'); expect(text).toContain('motionrender@0.14.1');
  }, 60_000);

  it.each([[['explainer', 'kinds']], [['plan', 'catalog']], [['schema', '--explainer']]])('mr %s', args => {
    const { status, text } = mr(...args);
    expect(status).not.toBe(0); expect(text).toContain('were removed in 0.15'); expect(text).toContain('mr agent');
  }, 60_000);

  it('a video already made of blocks says which version still renders it', async () => {
    const file = join(dir, 'video.tsx');
    await writeFile(file, "import { BlockProject } from 'motionrender/blocks';\nexport const config = { id: 'a', width: 640, height: 360, fps: 30, durationInFrames: 30 };\nexport default function Video() { return <BlockProject project={{ scenes: [] }} />; }\n");
    await expect(buildVideoSource(file)).rejects.toThrow(/made of blocks.*motionrender@0\.14\.1/s);
  }, 60_000);
});
