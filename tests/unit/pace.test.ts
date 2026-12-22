import { describe, expect, it } from 'vitest';
import { paceOf, thumbChange } from '../../packages/core/src/pace';

// Pace is read from the change between sampled frames: one value per half second here (fps 30, a sample every 15 frames).
const fps = 30, frames = (n: number) => Array.from({ length: n + 1 }, (_, i) => i * 15);
const uneven = (levels: number[]) => ({ change: levels, frames: frames(levels.length) });

describe('thumbChange', () => {
  it('is the mean grey-level change between neighbouring thumbnails', () => {
    expect(thumbChange([[0, 0, 0, 0], [4, 4, 0, 0], [4, 4, 8, 8]])).toEqual([2, 4]);
  });
});

describe('paceOf', () => {
  it('finds a quiet passage that still moves, and the busiest moment', () => {
    const { change, frames: f } = uneven([8, 9, 8, 10, 1.2, 1.1, 1.3, 1.2, 1.0, 9, 8, 30, 9, 8]);   // 2.5 s at about a tenth of the usual
    const pace = paceOf(change, f, fps)!;
    expect(pace.quiet).toHaveLength(1);
    expect(pace.quiet[0]).toMatchObject({ from: 60, to: 135, seconds: 2.5 });
    expect(pace.quiet[0]!.level).toBeLessThan(0.2);
    expect(pace.busiest).toMatchObject({ frame: 165 });
    expect(pace.busiest!.times).toBeGreaterThan(3);
    expect(pace.flat).toBe(false);
  });

  it('leaves out a short breath, stillness (the frozen check\'s) and a ranges another check reports', () => {
    expect(paceOf(...args([8, 9, 8, 1.2, 1.1, 9, 8, 9, 8, 9]))!.quiet).toEqual([]);            // one second: a breath
    expect(paceOf(...args([8, 9, 8, 0.1, 0.1, 0.1, 0.1, 0.1, 9, 8, 9, 8]))!.quiet).toEqual([]);  // not moving at all
    const f = frames(14), quiet = [8, 9, 8, 10, 1.2, 1.1, 1.3, 1.2, 1.0, 9, 8, 30, 9, 8];
    expect(paceOf(quiet, f, fps, { skip: [{ from: 60, to: 135 }] })!.quiet).toEqual([]);
  });

  it('does not call a closing hold a fault, but does when it is long', () => {
    expect(paceOf(...args([8, 9, 8, 9, 8, 9, 8, 9, 1.0, 1.0, 1.1]))!.quiet).toEqual([]);                  // 1.5 s of tail
    expect(paceOf(...args([8, 9, 8, 9, 8, 9, 8, 9, 1.0, 1.0, 1.1, 1.0, 1.0]))!.quiet).toHaveLength(1);       // 2.5 s of tail
  });

  it('says when the whole video changes at one level, and has nothing to say about a short or still one', () => {
    expect(paceOf(...args(Array.from({ length: 16 }, (_, i) => 6 + (i % 3) * 0.5)))!.flat).toBe(true);
    expect(paceOf(...args([8, 9, 8]))).toBeUndefined();
    expect(paceOf(...args(Array.from({ length: 12 }, () => 0.1)))).toBeUndefined();
  });
});

function args(levels: number[]): [number[], number[], number] { return [levels, frames(levels.length), fps]; }
