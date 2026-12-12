import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { initProject } from '../../packages/cli/src/init';
import { makeVideo } from '../../packages/cli/src/make';

// composition.json is no longer a video format: every command that takes a video says so and points at `mr convert`, which writes video.tsx + props.json beside it (and refuses, writing nothing,
// when the generated viewer cannot draw something the composition uses).
let root = '', project = '';
const cli = (...args: string[]) => spawnSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'packages/cli/src/index.ts', ...args], { encoding: 'utf8', cwd: join(__dirname, '..', '..') });
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'ove-convert-'));
  project = join(root, 'old');
  await initProject(project, { skill: false, react: false });   // an old-style project: a composition.json starter
}, 60_000);
afterAll(() => rm(root, { recursive: true, force: true }));

describe('an old composition.json', () => {
  it('is refused by render, still, inspect, validate and make, with the way out', async () => {
    expect(existsSync(join(project, 'composition.json'))).toBe(true);
    for (const args of [['render', join(project, 'composition.json'), '--output', join(root, 'x.mp4')], ['still', join(project, 'composition.json'), '--output', join(root, 'x.png')], ['inspect', join(project, 'composition.json')], ['validate', join(project, 'composition.json')]]) {
      const run = cli(...args);
      expect(run.status, args[0]).not.toBe(0);
      expect(run.stderr + run.stdout, args[0]).toMatch(/no longer renders[\s\S]*mr convert/);
    }
    const made = await makeVideo({ file: join(project, 'composition.json') });
    expect(made.ok).toBe(false);
    expect(made.problems.join('\n')).toMatch(/mr convert/);
  }, 300_000);

  it('converts into video.tsx + props.json beside it, leaving the original, and the result builds and draws', async () => {
    const run = cli('convert', join(project, 'composition.json'));
    expect(run.status, run.stderr + run.stdout).toBe(0);
    expect(existsSync(join(project, 'video.tsx'))).toBe(true);
    expect(JSON.parse(await readFile(join(project, 'props.json'), 'utf8')).composition.scenes.length).toBeGreaterThan(0);
    expect(existsSync(join(project, 'composition.json'))).toBe(true);
    const still = cli('still', join(project, 'video.tsx'), '--frame', '10', '--output', join(root, 'converted.png'));
    expect(still.status, still.stderr + still.stdout).toBe(0);
    expect(existsSync(join(root, 'converted.png'))).toBe(true);
  }, 300_000);

  it('will not overwrite a video.tsx without --force', () => {
    const run = cli('convert', join(project, 'composition.json'));
    expect(run.status).not.toBe(0);
    expect(run.stderr + run.stdout).toMatch(/already has a video\.tsx or props\.json/);
  }, 120_000);

  it('refuses a composition the viewer cannot draw, and writes nothing', async () => {
    const odd = join(root, 'odd');
    await mkdir(odd, { recursive: true });
    await writeFile(join(odd, 'composition.json'), JSON.stringify({ version: '1.0', id: 'odd', name: 'odd', width: 320, height: 180, fps: 30, durationFrames: 30,
      scenes: [{ id: 's', name: 's', durationFrames: 30, layers: [{ id: 'r', type: 'rect', width: 50, height: 50, fill: '#ffffff', matte: { src: 'm.png' } }] }] }));
    const run = cli('convert', join(odd, 'composition.json'));
    expect(run.status).not.toBe(0);
    expect(run.stderr + run.stdout).toMatch(/cannot draw yet/);
    expect(existsSync(join(odd, 'video.tsx'))).toBe(false);
    expect(existsSync(join(odd, 'props.json'))).toBe(false);
  }, 120_000);
});
