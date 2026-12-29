import { expect, it } from 'vitest';
import { join } from 'node:path';
import { loadComposition, reviewComposition } from '@ove/core';
import { buildVideoSource } from '../../packages/cli/src/build';

it('flags a small counter at the edge of a video written as code and two words that touch, and not the other words of the picture', async () => {
  const quiet = console.log; console.log = () => {};
  const built = await buildVideoSource(join(process.cwd(), 'tests/integration/fixtures/slide-label-fixture.tsx')).finally(() => { console.log = quiet; });
  const { issues } = await reviewComposition(loadComposition(built.raw), { baseDir: built.baseDir, allowCode: true, sheetFrames: 1, every: 30, audio: false });
  const labels = issues.filter(issue => issue.code === 'slide-label');
  expect(labels).toHaveLength(1);
  expect(labels[0]!.message).toContain('"02 / 05"');
  expect(labels[0]!.message).not.toContain('24/7');
  expect(issues.filter(issue => issue.code === 'words-touch').map(issue => issue.message.slice(0, 32))).toEqual(['"come" and "inside" run together:'.slice(0, 32)]);
}, 240_000);
