import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseComposition, renderStill } from '@ove/core';
import { buildReact, reactFolder } from '../../packages/cli/src/build';

// A video's project often has a React of its own beside the one MotionRender finds. Two copies in one video cannot work together: every hook failed, and the
// video came out almost empty with only a warning. One copy is used for all of it now, and a component that crashes stops the render.
const here = createRequire(import.meta.url), packageDir = (name: string, from = here) => dirname(from.resolve(`${name}/package.json`));
const video = (body: string, imports = '') => `import { useState } from 'react';
import { AbsoluteFill, useCurrentFrame } from 'motionrender/react';
${imports}
export const config = { id: 'one', width: 320, height: 180, fps: 30, durationInFrames: 10, background: '#000000' };
export default function V() { const frame = useCurrentFrame(), [colour] = useState('#ff0000'); ${body} }
`;
const red = "return <AbsoluteFill style={{ background: colour, opacity: frame < 99 ? 1 : 0 }} />;";
let root = '', blank = 0;
beforeAll(async () => { root = await mkdtemp(join(tmpdir(), 'ove-one-react-')); });
afterAll(() => rm(root, { recursive: true, force: true }));

async function project(name: string, source: string, install: (modules: string) => Promise<void> = async () => {}) {
  const dir = join(root, name), file = join(dir, 'video.tsx');
  await mkdir(join(dir, 'node_modules'), { recursive: true }); await install(join(dir, 'node_modules')); await writeFile(file, source);
  return { dir, file };
}
async function still({ dir, file }: { dir: string; file: string }) {
  const { raw } = await buildReact(file, join(dir, 'composition.json'));
  return renderStill(parseComposition(raw), { frame: 3, baseDir: dir, allowCode: true });
}
const copyOf = (name: string, modules: string) => cp(packageDir(name), join(modules, name), { recursive: true, dereference: true });

describe('one React for the whole video', () => {
  it('draws a video whose folder has its own react, with and without react-dom beside it', async () => {
    const plain = await still(await project('plain', video(red)));
    blank = (await still(await project('blank', video('return <AbsoluteFill style={{ background: colour, opacity: frame < 99 ? 0 : 1 }} />;')))).length;
    const both = await project('both', video(red), async modules => { await copyOf('react', modules); await copyOf('react-dom', modules); });
    const alone = await project('alone', video(red), modules => copyOf('react', modules));
    expect((await still(both)).equals(plain)).toBe(true);
    expect((await still(alone)).equals(plain)).toBe(true);
    expect(blank).not.toBe(plain.length);
    expect(reactFolder([both.dir, process.cwd()])).toBe(both.dir);
  }, 120_000);

  it('gives a library that carries its own react the one the video uses', async () => {
    const nested = await project('nested', video("return <Swatch colour={colour} frame={frame} />;", "import { Swatch } from 'swatch';"), async modules => {
      const lib = join(modules, 'swatch'); await mkdir(join(lib, 'node_modules'), { recursive: true }); await copyOf('react', join(lib, 'node_modules'));
      await writeFile(join(lib, 'package.json'), '{"name":"swatch","version":"1.0.0","main":"index.js"}');
      await writeFile(join(lib, 'index.js'), "const React = require('react'); exports.Swatch = ({ colour }) => { const [c] = React.useState(colour); return React.createElement('div', { style: { position: 'absolute', inset: 0, background: c } }); };");
    });
    expect((await still(nested)).length).toBeGreaterThan(0);
  }, 120_000);

  it('says so when a library has a second react built into it', async () => {
    const built = await project('built-in', video("return <Swatch />;", "import { Swatch } from 'swatch';"), async modules => {
      const lib = join(modules, 'swatch'); await mkdir(lib, { recursive: true });
      await cp(join(packageDir('react'), 'cjs', 'react.production.js'), join(lib, 'inside.js'));
      await writeFile(join(lib, 'package.json'), '{"name":"swatch","version":"1.0.0","main":"index.js"}');
      await writeFile(join(lib, 'index.js'), "const React = require('./inside.js'); exports.Swatch = () => { React.useState(0); return null; };");
    });
    await expect(still(built)).rejects.toThrow(/two copies of React.*npm ls react/s);
  }, 120_000);

  it('stops, with the reason, when a component crashes while it is drawn', async () => {
    const crash = await project('crash', video("if (typeof window !== 'undefined') throw new Error('the chart has no data'); return null;"));
    await expect(still(crash)).rejects.toThrow(/the chart has no data/);
  }, 120_000);

  it('does not take react and react-dom of different versions for a pair', async () => {
    const odd = await project('odd', video(red), async modules => { for (const [name, version] of [['react', '18.3.1'], ['react-dom', '19.0.0']] as const) { await mkdir(join(modules, name)); await writeFile(join(modules, name, 'package.json'), JSON.stringify({ name, version })); } });
    expect(reactFolder([odd.dir])).toBeUndefined();
    expect(reactFolder([odd.dir, process.cwd()])).toBe(process.cwd());
  });
});
