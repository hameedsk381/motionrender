import { expect, it } from 'vitest';
import { join } from 'node:path';
import { loadComposition, reviewComposition } from '@ove/core';
import { buildVideoSource } from '../../packages/cli/src/build';

// Review reads the colour a text sits on: a solid background around it, or (new) a shape drawn behind it, such as a button, a badge or a card drawn as a rectangle or a circle. A block draws
// its ground as a layer too, so the full-frame ground counts. Light text on a red circle is fine; light text on a light ground is not.
it('finds the shape behind a text, and still catches text that is too faint for its ground', async () => {
  const quiet = console.log; console.log = () => {};
  const built = await buildVideoSource(join(process.cwd(), 'tests/integration/fixtures/ground-fixture.tsx')).finally(() => { console.log = quiet; });
  const review = await reviewComposition(loadComposition(built.raw), { baseDir: built.baseDir, allowCode: true, sheetFrames: 1, every: 15, audio: false });
  const contrast = review.issues.filter((i: any) => /contrast/i.test(i.message));
  expect(contrast.map((i: any) => i.message).join('\n')).toMatch(/"Faint"/);
  expect(contrast.some((i: any) => /"OK"/.test(i.message))).toBe(false);
}, 180_000);
