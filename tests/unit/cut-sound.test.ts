import { expect, it } from 'vitest';
import { cutsOnSound, soundOnsets } from '../../packages/cli/src/cut-sound';

// Four seconds of near silence with a short tone at each time given.
const hits = (times: number[]) => { const samples = new Int16Array(8000 * 4); for (const time of times) for (let i = 0; i < 1600; i++) samples[Math.round(time * 8000) + i] = Math.round(12000 * Math.sin(i / 3) * (1 - i / 1600)); return samples; };

it('hears where sounds start, and which cuts land on one', () => {
  const onsets = soundOnsets(hits([0, 1, 2.5]));
  expect(onsets).toHaveLength(3);
  [0, 1, 2.5].forEach((time, i) => expect(Math.abs(onsets[i]! - time)).toBeLessThan(0.03));
  expect(cutsOnSound([1.02, 2.5, 3.2], onsets)).toBe(2);
  expect(soundOnsets(new Int16Array(8000))).toEqual([]);
});
