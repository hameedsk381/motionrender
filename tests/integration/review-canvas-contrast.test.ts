import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadComposition, reviewComposition } from '@ove/core';
import { buildVideoSource } from '../../packages/cli/src/build';

// Text over a <canvas> is judged against the pixels the canvas paints, not the video's base colour: a custom film often paints its whole ground on one canvas.
let dir = '';
const video = (paint: string, text: string) => `import { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, useCurrentFrame } from '@ove/react';
export const config = { id: 'ground', width: 640, height: 360, fps: 30, durationInFrames: 60, background: '#dad7ee' };
export default function V() {
  const frame = useCurrentFrame(), ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => { const ctx = ref.current!.getContext('2d')!; ctx.clearRect(0, 0, 640, 360); ${paint} });
  return <AbsoluteFill><canvas ref={ref} width={640} height={360} style={{ position: 'absolute', inset: 0 }} />
    <div style={{ position: 'absolute', left: 60 + frame, top: 140, fontSize: 48, lineHeight: 1.2, fontWeight: 800, color: '${text}' }}>Read me</div></AbsoluteFill>;
}
`;
const contrast = async (name: string, paint: string, text: string, code = 'contrast') => {
  const file = join(dir, `${name}.tsx`); await writeFile(file, video(paint, text));
  const quiet = console.log; console.log = () => {};
  const built = await buildVideoSource(file).finally(() => { console.log = quiet; });
  const result = await reviewComposition(loadComposition(built.raw), { baseDir: built.baseDir, allowCode: true, sheetFrames: 1, every: 15, audio: false });
  return result.issues.filter(issue => issue.code === code);
};
beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'ove-canvas-contrast-')); }, 60_000);
afterAll(() => rm(dir, { recursive: true, force: true }));

describe('contrast over a canvas', () => {
  it('accepts cream text on a dark canvas although the video\'s base colour is pale', async () => {
    expect(await contrast('dark', "ctx.fillStyle = '#0f3d47'; ctx.fillRect(0, 0, 640, 360);", '#fff3dc')).toEqual([]);
  }, 120_000);
  it('warns about dark text on a dark canvas although the base colour would be fine', async () => {
    expect(await contrast('hidden', "ctx.fillStyle = '#17161f'; ctx.fillRect(0, 0, 640, 360);", '#23212e')).toHaveLength(1);
  }, 120_000);
  it('looks through a see-through canvas to the ground', async () => {
    expect(await contrast('clear', "ctx.fillStyle = '#17161f'; ctx.fillRect(0, 0, 40, 40);", '#e9e7f5')).toHaveLength(1);
  }, 120_000);
  it('finds a word drawn in the canvas that runs off the frame, and leaves one that fits alone', async () => {
    const word = (x: number) => `ctx.fillStyle = '#17161f'; ctx.font = '800 90px sans-serif'; ctx.save(); ctx.translate(${x}, 0); ctx.fillText('RENDER', 0, 300); ctx.restore();`;
    const off = await contrast('off', word(420), '#17161f', 'off-frame');
    expect(off).toHaveLength(1); expect(off[0]).toMatchObject({ severity: 'error' }); expect(off[0]!.message).toContain('"RENDER" runs off the frame');
    expect(await contrast('fits', word(60), '#17161f', 'off-frame')).toEqual([]);
  }, 180_000);
});
