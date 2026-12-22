import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { makeVideo } from '../../packages/cli/src/make';

// A video made of blocks from the command line: `mr init --blocks`, `mr add <block> <dir>`, `mr theme`, then the same check as any video. No composition.json anywhere.
let root = '', dir = '';
const cli = (...args: string[]) => spawnSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'packages/cli/src/index.ts', ...args], { encoding: 'utf8', cwd: join(__dirname, '..', '..') });
const props = async () => JSON.parse(await readFile(join(dir, 'props.json'), 'utf8')).blocks;
beforeAll(async () => { root = await mkdtemp(join(tmpdir(), 'ove-blockcli-')); dir = join(root, 'launch'); }, 60_000);
afterAll(() => rm(root, { recursive: true, force: true }));

describe('mr init --blocks, mr add, mr theme', () => {
  it('starts a block project: video.tsx draws props.json, with no composition.json', async () => {
    const run = cli('init', dir, '--blocks', '--theme', 'paper', '--aspect', '16:9', '--no-skill');
    expect(run.status, run.stderr + run.stdout).toBe(0);
    expect(existsSync(join(dir, 'composition.json'))).toBe(false);
    const blocks = await props();
    expect(blocks).toMatchObject({ theme: 'paper', config: { width: 1920, height: 1080 }, scenes: [{ block: 'title-hero' }] });
    expect(await readFile(join(dir, 'video.tsx'), 'utf8')).toContain('BlockProject');
  }, 120_000);

  it('adds a scene block with typed props and an overlay block from a frame, in order', async () => {
    let run = cli('add', 'big-stat', dir, '--set', 'value=48 h', '--set', 'label=from roaster to door', '--frames', '75');
    expect(run.status, run.stderr + run.stdout).toBe(0);
    run = cli('add', 'badge', dir, '--set', 'label=NEW', '--at', '15', '--frames', '40');
    expect(run.status, run.stderr + run.stdout).toBe(0);
    const blocks = await props();
    expect(blocks.scenes).toHaveLength(2);
    expect(blocks.scenes[1]).toEqual({ block: 'big-stat', props: { value: '48 h', label: 'from roaster to door' }, frames: 75 });
    expect(blocks.overlays).toEqual([{ block: 'badge', props: { label: 'NEW' }, at: 15, frames: 40 }]);
  }, 180_000);

  it('refuses a block or a prop that does not exist, and says what does', async () => {
    const before = await readFile(join(dir, 'props.json'), 'utf8');
    const noBlock = cli('add', 'no-such-block', dir);
    expect(noBlock.status).not.toBe(0);
    expect(noBlock.stderr + noBlock.stdout).toMatch(/No block "no-such-block"[\s\S]*big-stat/);
    const noProp = cli('add', 'big-stat', dir, '--set', 'nope=1');
    expect(noProp.status).not.toBe(0);
    expect(noProp.stderr + noProp.stdout).toMatch(/has no prop "nope"\. Its props: value, label, variant/);
    expect(await readFile(join(dir, 'props.json'), 'utf8')).toBe(before);   // nothing was written
  }, 180_000);

  it('changes the theme, and the result builds and passes the review like any video', async () => {
    const run = cli('theme', 'ink', dir);
    expect(run.status, run.stderr + run.stdout).toBe(0);
    expect((await props()).theme).toBe('ink');
    const made = await makeVideo({ file: join(dir, 'video.tsx'), allowCode: true, log: () => {} });
    expect(made.ok, made.problems.concat((made.review?.errors ?? []).map(e => e.message)).join('\n')).toBe(true);
    expect(made.summary).toMatchObject({ width: 1920, height: 1080 });
  }, 600_000);

  it('still copies a block\'s source into a project that is not a block project', async () => {
    const plain = join(root, 'plain');
    expect(cli('init', plain, '--no-skill').status).toBe(0);
    const run = cli('add', 'big-stat', plain);
    expect(run.status, run.stderr + run.stdout).toBe(0);
    expect(existsSync(join(plain, 'blocks', 'big-stat.tsx'))).toBe(true);
  }, 180_000);
});
