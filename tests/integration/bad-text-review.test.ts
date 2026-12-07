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

// Colour that was not planned: four strong hues drawn as shapes (not text), and two navies that are almost but not quite the same.
const swatches = (fills: string[]) => loadComposition({
  version: '1.0', id: 'hues', name: 'Hues', width: 320, height: 180, fps: 30, durationFrames: 30, background: '#14161c',
  scenes: [{ id: 's', name: 'S', durationFrames: 30, layers: fills.map((fill, i) => ({ id: `r${i}`, type: 'rect', x: 10 + i * 75, y: 40, width: 60, height: 60, fill })) }],
});
it('warns about more than three colour families drawn, and about near-duplicate colours', async () => {
  const loud = await reviewComposition(swatches(['#e0402a', '#22c55e', '#2f5bff', '#ec4899']), { sheetFrames: 1, every: 15, audio: false });
  expect(loud.issues.some((i: any) => i.code === 'palette-hues')).toBe(true);
  const planned = await reviewComposition(swatches(['#2f5bff', '#3a66ff', '#ffb020', '#2f5bff']), { sheetFrames: 1, every: 15, audio: false });
  expect(planned.issues.some((i: any) => i.code === 'palette-hues')).toBe(false);
  expect(planned.issues.find((i: any) => i.code === 'near-duplicate-colours')?.message).toMatch(/#2f5bff and #3a66ff/);
  const exact = await reviewComposition(swatches(['#2f5bff', '#ffb020']), { sheetFrames: 1, every: 15, audio: false });
  expect(exact.issues.some((i: any) => i.code === 'near-duplicate-colours')).toBe(false);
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
