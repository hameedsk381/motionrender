import { describe, expect, it } from 'vitest';
import { slideFurniture } from '../../packages/core/src/slide-furniture';

const label = (text: string, at: { y?: number; size?: number } = {}) => slideFurniture({ text, y0: at.y ?? 40, y1: (at.y ?? 40) + 30, size: at.size ?? 24 }, 1920, 1080);

describe('slideFurniture', () => {
  it('finds counters, scene names and timecodes set small at the edge of the frame', () => {
    for (const text of ['02 / 05', '02 / SPEAK', '01 — The wait', 'Scene 3', 'CHAPTER II', '00:01:12:08']) expect(label(text), text).toBe(text);
    expect(label('02 / 05', { y: 1020 })).toBe('02 / 05');
  });
  it('leaves content alone', () => {
    for (const text of ['24/7', '9:41', '12 – 14 June', '2026', '3 steps', 'Part of the plan', '10% off', 'Acme']) expect(label(text), text).toBeUndefined();
    expect(label('02 / 05', { y: 500 })).toBeUndefined();   // in the middle of the picture
    expect(label('9/10', { size: 200 })).toBeUndefined();   // the point of the picture
  });
});
