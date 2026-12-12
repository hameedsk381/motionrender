import { expect, it } from 'vitest';
import { join } from 'node:path';
import { loadComposition, reviewComposition } from '@ove/core';
import { sceneCuts } from '@ove/program';
import { buildVideoSource } from '../../packages/cli/src/build';

// A video written as code has one composition scene, so its rhythm comes from its named scenes (the cuts in its manifest): five panels of one length read as no rhythm at all.
it('flags equal named scenes in a video written as code', async () => {
  const quiet = console.log; console.log = () => {};
  const built = await buildVideoSource(join(process.cwd(), 'tests/integration/fixtures/rhythm-fixture.tsx')).finally(() => { console.log = quiet; });
  const options = { baseDir: built.baseDir, allowCode: true, sheetFrames: 1, every: 30, audio: false };
  const withCuts = await reviewComposition(loadComposition(built.raw), { ...options, cuts: sceneCuts(built.manifest) });
  expect(withCuts.issues.some((i: any) => i.code === 'uniform-scenes' && /All 5 scenes/.test(i.message))).toBe(true);
  const without = await reviewComposition(loadComposition(built.raw), options);
  expect(without.issues.some((i: any) => i.code === 'uniform-scenes')).toBe(false);
}, 240_000);
