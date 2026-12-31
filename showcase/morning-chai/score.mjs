// The sound: a quiet kitchen in the morning, birds outside the window on the left, steam near the cup, and the drop when it lands (scene.ts: SPLASH).
// All of it is worked out here. Run in this folder: node score.mjs   (writes assets/morning.wav)
import { writeFileSync } from 'node:fs';
const R = 48000, SECONDS = 4, N = R * SECONDS, SPLASH = 1.362, TAU = Math.PI * 2, clamp = v => Math.min(1, Math.max(0, v)), out = new Float32Array(N * 2);
let seed = 11; const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
const add = (at, length, pan, fn) => { const from = Math.round(at * R); for (let i = 0; i < length * R; i++) { const k = from + i; if (k < 0 || k >= N) continue; const v = fn(i / R); out[k * 2] += v * Math.sqrt(1 - pan); out[k * 2 + 1] += v * Math.sqrt(pan); } };
// room and steam, a little different in each ear
for (const c of [0, 1]) { let low = 0, air = 0, prev = 0; for (let i = 0; i < N; i++) { const t = i / R, n = noise(); low += 0.012 * (n - low); air += 0.5 * (n - air); const hiss = air - prev; prev = air; out[i * 2 + c] += 0.16 * low + 0.011 * hiss * (0.7 + 0.3 * Math.sin(t * 2.1 + c) * Math.sin(t * 5.3)); } }
// two birds, far off: short falling and rising whistles with a faint copy for the distance
const chirp = (at, from, to, length, v, pan) => { for (const [late, soft] of [[0, 1], [0.071, 0.35], [0.133, 0.2]]) add(at + late, length, pan, t => { const p = t / length; return v * soft * Math.sin(TAU * (from * t + ((to - from) * t * p) / 2) + 2.2 * Math.sin(TAU * 31 * t)) * Math.sin(Math.PI * p) ** 1.5; }); };
for (const [at, v] of [[0.32, 1], [0.47, 0.8], [0.60, 0.9], [2.55, 0.8], [2.69, 1], [2.86, 0.7]]) chirp(at, 4300, 3500, 0.085, 0.016 * v, 0.2);
for (const [at, v] of [[2.02, 0.8], [2.16, 0.9], [3.34, 0.7], [3.47, 0.8]]) chirp(at, 2900, 3700, 0.11, 0.010 * v, 0.32);
// the drop: a click as it breaks the surface, then the bubble under it, whose note rises as it closes; the steel cup rings very faintly
add(SPLASH, 0.02, 0.5, t => 0.05 * noise() * Math.exp(-t * 420));
add(SPLASH + 0.028, 0.22, 0.5, t => 0.14 * Math.sin(TAU * (760 * t + 1900 * t * t)) * Math.exp(-t * 26) * clamp(t * 900));
add(SPLASH + 0.15, 0.12, 0.52, t => 0.035 * Math.sin(TAU * (1240 * t + 2600 * t * t)) * Math.exp(-t * 42) * clamp(t * 900));
for (const [hz, v] of [[2140, 1], [3390, 0.6], [5230, 0.35]]) add(SPLASH + 0.004, 0.9, 0.5, t => 0.010 * v * Math.sin(TAU * hz * t) * Math.exp(-t * 6));
const peak = out.reduce((p, v) => Math.max(p, Math.abs(v)), 0), d = Buffer.alloc(44 + N * 4);
d.write('RIFF', 0); d.writeUInt32LE(36 + N * 4, 4); d.write('WAVEfmt ', 8); d.writeUInt32LE(16, 16); d.writeUInt16LE(1, 20); d.writeUInt16LE(2, 22); d.writeUInt32LE(R, 24); d.writeUInt32LE(R * 4, 28); d.writeUInt16LE(4, 32); d.writeUInt16LE(16, 34); d.write('data', 36); d.writeUInt32LE(N * 4, 40);
out.forEach((v, i) => { const t = (i >> 1) / R, edge = clamp(t / 0.25) * clamp((SECONDS - t) / 0.35); d.writeInt16LE(Math.round((v / peak) * 0.4 * 32767 * edge), 44 + i * 2); });
writeFileSync(new URL('./assets/morning.wav', import.meta.url), d); console.log('morning.wav, raw peak', peak.toFixed(2));
