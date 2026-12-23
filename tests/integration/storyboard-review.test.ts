import { expect, it } from 'vitest';
import { loadComposition, reviewComposition } from '@ove/core';

it('includes the planned motion and decisive frame of a storyboarded scene in the review', async () => {
  const composition = loadComposition({ version: '1.0', id: 'rain', name: 'Rain', width: 640, height: 360, fps: 30, durationFrames: 30, background: '#ffffff',
    storyboardRanges: [{ id: 'rain', startFrame: 0, durationFrames: 30, storyboard: { visible: 'Rain connected to two destinations', change: 'Two branches extend from the source', takeaway: 'Rain follows two paths', moment: 0.75 } }],
    scenes: [{ id: 'rain', name: 'Rain', startFrame: 0, durationFrames: 30, layers: [{ id: 't', type: 'text', content: 'Rain', x: 60, y: 120, fontSize: 80, color: '#111111' }] }] });
  const result = await reviewComposition(composition, { sheetFrames: 2, every: 15, audio: false });
  expect(result.checkpoints?.[0]).toMatchObject({ frame: 22, motionFrames: [14, 22, 29], takeaway: 'Rain follows two paths' });
  expect(result.sheetFrames).toEqual(expect.arrayContaining([14, 22, 29]));
});
