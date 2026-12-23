import { afterAll, beforeAll, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRenderer, loadComposition } from '@ove/core';
import { buildVideoSource } from '../../packages/cli/src/build';

// A video.tsx is one full-frame layer whose box never moves, so blur has to follow what the component draws, not where its layer is.
let dir = '';
beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'ove-blur-')); });
afterAll(() => rm(dir, { recursive: true, force: true }));

const source = (blur: boolean) => `import { AbsoluteFill, useCurrentFrame } from 'motionrender/react';
export const config = { id: 'blur', width: 160, height: 90, fps: 30, durationInFrames: 20, background: '#101820'${blur ? ', motionBlur: { samples: 4, shutter: 180 }' : ''} };
export default function V() { const f = useCurrentFrame(); return <AbsoluteFill><div style={{ position: 'absolute', left: Math.max(0, f - 8) * 12, top: 30, width: 20, height: 20, background: '#ff7a1a' }} /></AbsoluteFill>; }
`;
const frames = async (name: string, blur: boolean) => {
  const file = join(dir, `${name}.tsx`); await writeFile(file, source(blur));
  const built = await buildVideoSource(file), renderer = await createRenderer(loadComposition(built.raw), { baseDir: built.baseDir, allowCode: true });
  try { const out: string[] = []; for (const f of [3, 13]) out.push(createHash('sha256').update(await renderer.renderFrame(f)).digest('hex')); return out; } finally { await renderer.close(); }
};

it('blurs what moves inside a video.tsx, and leaves a still frame sharp', async () => {
  const blurred = await frames('blurred', true), sharp = await frames('sharp', false);
  expect(blurred[0]).toBe(sharp[0]);
  expect(blurred[1]).not.toBe(sharp[1]);
}, 120_000);

// A picture carries only the font files that hold a character it shows. An attribute that lists characters of every file makes it carry them all, which must not change the picture.
it('draws accents, CSS characters and forced capitals the same with only the fonts it needs', async () => {
  const page = (all: string) => `import { AbsoluteFill } from 'motionrender/react';
export const config = { id: 'fonts', width: 640, height: 300, fps: 30, durationInFrames: 2, background: '#ffffff' };
export default function V() { return <AbsoluteFill data-all="${all}" style={{ fontSize: 30 }}><style>{'.a::before{content:"\\\\141 "}'}</style>
  {['Inter', 'Fraunces', 'Syne', 'Manrope', 'JetBrains Mono'].map(n => <div key={n} className="a" style={{ fontFamily: n, textTransform: n === 'Syne' ? 'uppercase' : 'none' }}>Łódź ₹499 → “ÿ”</div>)}</AbsoluteFill>; }
`;
  const draw = async (name: string, all: string) => { const file = join(dir, `${name}.tsx`); await writeFile(file, page(all)); const built = await buildVideoSource(file), renderer = await createRenderer(loadComposition(built.raw), { baseDir: built.baseDir, allowCode: true });
    try { return createHash('sha256').update(await renderer.renderFrame(0)).digest('hex'); } finally { await renderer.close(); } };
  expect(await draw('needed', '')).toBe(await draw('every', 'ŁЖѢΩἀạ₫'));
}, 120_000);
