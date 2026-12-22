import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadComposition, reviewComposition } from '@ove/core';
import { buildVideoSource } from '../../packages/cli/src/build';

// The review reads pace from the frames it already draws: a passage that moves at a fraction of the video's usual pace is pointed out (as information: a breath may be meant),
// and a video that keeps one level the whole way is told so. A box slides fast, then drifts for three seconds, then slides fast again.
let dir = '';
const video = (slow: boolean) => `import { AbsoluteFill, useCurrentFrame } from '@ove/react';
export const config = { id: 'pace', width: 640, height: 360, fps: 30, durationInFrames: 360, background: '#0f172a' };
export default function V() {
  const frame = useCurrentFrame();
  const left = ${slow ? 'frame < 120 ? (frame * 9) % 330 : frame < 210 ? 100 + (frame - 120) : (frame * 9) % 330' : '(frame * 9) % 330'};
  return <AbsoluteFill><div style={{ position: 'absolute', left, top: 30, width: 300, height: 300, background: '#f1f5f9' }} /></AbsoluteFill>;
}
`;
const review = async (slow: boolean) => {
  await writeFile(join(dir, 'video.tsx'), video(slow));
  const quiet = console.log; console.log = () => {};
  const built = await buildVideoSource(join(dir, 'video.tsx')).finally(() => { console.log = quiet; });
  return reviewComposition(loadComposition(built.raw), { baseDir: built.baseDir, allowCode: true, sheetFrames: 1, every: 15, audio: false });
};
beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'ove-pace-')); }, 60_000);
afterAll(() => rm(dir, { recursive: true, force: true }));

describe('pace in the design review', () => {
  it('points out the slow passage with its times, and reports the profile', async () => {
    const result = await review(true);
    const quiet = result.issues.filter(issue => issue.code === 'pace-quiet');
    expect(quiet).toHaveLength(1);
    expect(quiet[0]).toMatchObject({ severity: 'info', frame: 120 });
    expect(quiet[0]!.message).toMatch(/From 4.0 s to 6.5 s \(2.5 s\)/);
    expect(result.pace!.quiet[0]).toMatchObject({ from: 120, to: 195 });
    expect(result.pace!.flat).toBe(false);
  }, 300_000);

  it('does not mention pace for a video that keeps one pace, except to say so', async () => {
    const result = await review(false);
    expect(result.issues.some(issue => issue.code === 'pace-quiet')).toBe(false);
    expect(result.issues.some(issue => issue.code === 'pace-flat')).toBe(true);
    expect(result.pace!.flat).toBe(true);
  }, 300_000);
});
