// The clock both the picture (video.tsx) and the sound (score.mjs) run on, in frames at 30 fps. A beat is 20 frames.
export const FPS = 30, BEAT = 20, END = 300, BEND = 5 * BEAT, SNAP = 12 * BEAT;
/** How many frames late the bottom of the picture is when time is bent the most. */
export const LATE = 48;
export const clamp = (v: number) => Math.min(1, Math.max(0, v));
export const mix = (a: number, b: number, p: number) => a + (b - a) * p;
export const ease = (v: number) => { const p = clamp(v); return p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2; };
/** 0 while time is straight, 1 when it is bent; it snaps back so that the last band is on time on the beat. */
export const bend = (f: number) => (f < SNAP - 8 ? ease((f - BEND) / 60) : 1 - ease((f - SNAP + 8) / 8));
