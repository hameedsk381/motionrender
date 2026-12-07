import { expect, it } from 'vitest';
import { createRenderer, loadComposition } from '@ove/core';

// A frame that draws what the frame before it drew reuses that PNG (the same buffer); a frame that moves is drawn; grain, drawn from the frame number, is never reused.
const video = (grain?: number) => loadComposition({
  version: '1.0', id: 'hold', name: 'Hold', width: 160, height: 90, fps: 30, durationFrames: 20, background: '#101418', ...(grain ? { grain } : {}),
  scenes: [{ id: 's', name: 'S', durationFrames: 20, layers: [
    { id: 'dot', type: 'circle', x: 20, y: 45, width: 20, fill: '#e0402a', animations: [{ property: 'x', keyframes: [{ frame: 0, value: 20 }, { frame: 5, value: 120 }] }] },
    { id: 'label', type: 'text', x: 6, y: 6, fontSize: 14, content: 'Hold', color: '#f4efe6' },
  ] }],
});

it('reuses a held frame and draws a moving one', async () => {
  const renderer = await createRenderer(video(), { concurrency: 2 });
  try {
    const [moving1, moving2, held1, held2, held3] = await Promise.all([2, 3, 8, 9, 15].map(f => renderer.renderFrame(f)));
    expect(moving1).not.toBe(moving2);
    expect(moving1.equals(moving2)).toBe(false);
    expect(held2).toBe(held1);
    expect(held3).toBe(held1);
  } finally { await renderer.close(); }
});

it('does not reuse frames when grain is drawn from the frame number', async () => {
  const renderer = await createRenderer(video(0.2), { concurrency: 1 });
  try {
    const [a, b] = [await renderer.renderFrame(8), await renderer.renderFrame(9)];
    expect(b).not.toBe(a);
    expect(a.equals(b)).toBe(false);
  } finally { await renderer.close(); }
});
