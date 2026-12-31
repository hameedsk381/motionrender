// The sound: takes the played score (assets/music.flac, written in compose.py), makes it run late by the picture's own curve (time.ts), and adds the pour.
// Run in this folder: npx tsx score.mjs   (writes assets/score.wav)
import { execFileSync } from 'node:child_process'; import { writeFileSync } from 'node:fs';
import { bend, clamp, END, FPS, SNAP } from './time.ts';
const R = 48000, N = Math.round((END / FPS) * R), S = SNAP / FPS, TAU = Math.PI * 2;
const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', 'assets/music.flac', '-f', 'f32le', '-ac', '2', '-ar', String(R), '-'], { maxBuffer: 1 << 28 }), m = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
let seed = 7; const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
const out = new Float32Array(N * 2); let a = 0, b1 = 0, b2 = 0; const stop = S - 0.05;
for (let i = 0; i < N; i++) {
  const t = i / R, at = Math.max(0, (t - 0.5 * bend(t * FPS)) * R), k = Math.floor(at), q = at - k, on = clamp((stop - t) * 9) * clamp(t * 20);
  a += 0.35 * (noise() - a); const hz = 700 + 1500 * (t / stop) ** 1.5, g = 0.985, y = 0.03 * a + 2 * g * Math.cos((TAU * hz) / R) * b1 - g * g * b2; b2 = b1; b1 = y;
  const pour = on * (0.035 * a + 0.11 * y) * (0.8 + 0.2 * Math.sin(t * 31) * Math.sin(t * 13)), end = clamp((N - i) / (0.35 * R));
  for (const c of [0, 1]) out[i * 2 + c] = ((m[k * 2 + c] ?? 0) * (1 - q) + (m[k * 2 + 2 + c] ?? 0) * q + pour) * end;
}
const peak = out.reduce((p, v) => Math.max(p, Math.abs(v)), 0), d = Buffer.alloc(44 + N * 4);
d.write('RIFF', 0); d.writeUInt32LE(36 + N * 4, 4); d.write('WAVEfmt ', 8); d.writeUInt32LE(16, 16); d.writeUInt16LE(1, 20); d.writeUInt16LE(2, 22); d.writeUInt32LE(R, 24); d.writeUInt32LE(R * 4, 28); d.writeUInt16LE(4, 32); d.writeUInt16LE(16, 34); d.write('data', 36); d.writeUInt32LE(N * 4, 40);
out.forEach((v, i) => d.writeInt16LE(Math.round((v / peak) * 0.89 * 32767), 44 + i * 2)); writeFileSync('assets/score.wav', d);
// where the landing really is: the steepest rise in level near the snap
const lvl = t => { let s = 0; for (let i = 0; i < 240; i++) s += Math.abs(m[(Math.round(t * R) + i) * 2] ?? 0); return s; }; let best = [0, 0];
for (let t = S - 0.15; t < S + 0.15; t += 0.0025) { const r = lvl(t) - lvl(t - 0.01); if (r > best[0]) best = [r, t]; } console.log('landing in the played score at', best[1].toFixed(3), 's; the picture snaps at', S.toFixed(3));
