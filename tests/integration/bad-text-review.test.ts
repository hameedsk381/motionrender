import { expect, it } from 'vitest';
import { loadComposition, reviewComposition } from '@ove/core';

// A value printed as text ("NaN", "undefined") is a prop mistake the page renders without complaint: the review has to read it off the screen.
const video = (content: string) => loadComposition({
  version: '1.0', id: 'bad-text', name: 'Bad text', width: 1280, height: 720, fps: 30, durationFrames: 60, background: '#16181d',
  scenes: [{ id: 'one', name: 'One', durationFrames: 60, layers: [{ id: 'figure', type: 'text', content, x: 100, y: 200, fontSize: 96, color: '#f4efe6' }] }],
});

it('flags NaN and undefined drawn as text, and leaves ordinary words alone', async () => {
  const bad = await reviewComposition(video('NaN'), { sheetFrames: 1, every: 30, audio: false });
  expect(bad.issues.some((i: any) => i.code === 'bad-text' && i.severity === 'error')).toBe(true);
  const fine = await reviewComposition(video('Banana nan undefinedly'), { sheetFrames: 1, every: 30, audio: false });
  expect(fine.issues.some((i: any) => i.code === 'bad-text')).toBe(false);
});

it('draws a strip of four frames around every cut when seams are asked for', async () => {
  const two = loadComposition({
    version: '1.0', id: 'seams', name: 'Seams', width: 640, height: 360, fps: 30, durationFrames: 90, background: '#16181d',
    scenes: [
      { id: 'a', name: 'A', durationFrames: 45, layers: [{ id: 't1', type: 'text', content: 'First', x: 40, y: 120, fontSize: 64, color: '#f4efe6' }] },
      { id: 'b', name: 'B', durationFrames: 45, layers: [{ id: 't2', type: 'text', content: 'Second', x: 40, y: 120, fontSize: 64, color: '#f4efe6' }] },
    ],
  });
  const result = await reviewComposition(two, { sheetFrames: 2, every: 30, audio: false, seams: true });
  expect(result.seamFrames).toEqual([39, 44, 45, 51]);
  expect(result.seamSheet?.length).toBeGreaterThan(1000);
  expect((await reviewComposition(two, { sheetFrames: 2, every: 30, audio: false })).seamSheet).toBeUndefined();
});
