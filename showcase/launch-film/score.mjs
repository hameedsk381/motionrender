// Composes the score for the launch film (120 bpm, 28 s, stereo). Every film has its own instruments, as every film has its own look;
// one five-note tune in D goes through all of them. fr() is a frame of the picture.
import { writeFileSync } from 'node:fs';
const R = 48000, LEN = 28, N = LEN * R, TAU = Math.PI * 2;
const L = new Float32Array(N), Rr = new Float32Array(N), sendL = new Float32Array(N), sendR = new Float32Array(N);
const hz = midi => 440 * 2 ** ((midi - 69) / 12);
let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
function add(at, dur, gain, pan, wet, voice) {
  const from = Math.round(at * R), n = Math.min(N - from, Math.round(dur * R)), l = Math.cos((pan + 1) * Math.PI / 4), r = Math.sin((pan + 1) * Math.PI / 4);
  for (let i = 0; i < n; i++) { const t = i / R, fade = Math.min(1, t * 700, (dur - t) * 60), v = voice(t) * gain * fade; L[from + i] += v * l; Rr[from + i] += v * r; sendL[from + i] += v * l * wet; sendR[from + i] += v * r * wet; }
}
// an electric piano, a double bass, brushes, a cup
const keys = (at, m, g = .16, pan = 0, dur = 1.4) => { const f = hz(m); add(at, dur, g, pan, .3, t => Math.sin(TAU * f * t + 1.3 * Math.exp(-5 * t) * Math.sin(TAU * f * t)) * Math.exp(-2.6 * t) + .16 * Math.sin(TAU * f * 14 * t) * Math.exp(-38 * t)); };
const bass = (at, m, g = .42) => { const f = hz(m); add(at, .7, g, 0, .03, t => (Math.sin(TAU * f * t) + .4 * Math.sin(TAU * 2 * f * t) * Math.exp(-5 * t) + .15 * Math.sin(TAU * 3 * f * t) * Math.exp(-12 * t)) * Math.exp(-4 * t)); };
const brush = (at, g = .1, d = 26) => { let last = 0; add(at, .3, g, .3, .2, t => { const w = rnd(), v = w - .6 * last; last = w; return v * Math.min(1, t * 90) * Math.exp(-d * t); }); };
const kick = (at, g = .7) => add(at, .35, g, 0, .03, t => Math.sin(TAU * (48 * t + 2.6 * (1 - Math.exp(-34 * t)))) * Math.exp(-10 * t));
const cup = (at, m, g = .2, pan = 0, wet = .4) => { const f = hz(m); add(at, 1.2, g, pan, wet, t => (Math.sin(TAU * f * t) * Math.exp(-7 * t) + .5 * Math.sin(TAU * f * 2.71 * t) * Math.exp(-15 * t) + .25 * Math.sin(TAU * f * 5.15 * t) * Math.exp(-32 * t))); };
/** liquid: soft noise with bubbles that rise in pitch as the cup fills */
const pour = (at, dur, g) => { let lo = 0; add(at, dur, g, .15, .15, t => { lo += .16 * (rnd() - lo); return lo * Math.min(1, t * 6, (dur - t) * 5); }); for (let k = 0; k < dur * 26; k++) { const u = k / (dur * 26), f = 420 + 700 * u + 260 * rnd(); add(at + u * dur, .07, g * .3, rnd() * .3, .3, t => Math.sin(TAU * f * t * (1 + 3 * t)) * Math.exp(-50 * t)); } };
const fr = f => f / 30;
const TUNE = [62, 69, 67, 64, 74];
/** air: filtered noise whose loudness and place follow a function of time */
const air = (at, dur, g, cut, env, wet = .3, pan = 0) => { let lo = 0; add(at, dur, g, pan, wet, t => { const c = typeof cut === 'function' ? cut(t) : cut; lo += c * (rnd() - lo); return lo * env(t); }); };
const tick = (at, g = .12, f = 2400, pan = 0) => add(at, .05, g, pan, .15, t => Math.sin(TAU * f * t) * Math.exp(-110 * t));
const strings = (at, dur, m, g = .05, pan = 0) => { const f = hz(m); add(at, dur, g, pan, .6, t => { let v = 0; for (let k = 1; k < 7; k++) v += Math.sin(TAU * f * k * t * (1 + .0016 * Math.sin(5.1 * t + k)) + k) / k ** 1.5 + Math.sin(TAU * f * 1.004 * k * t) / k ** 1.6; return v * Math.min(1, t / .5, (dur - t) / .5); }); };
const boom = (at, g = .9) => { add(at, 2.2, g, 0, .35, t => Math.sin(TAU * (36 * t + 3 * (1 - Math.exp(-14 * t)))) * Math.exp(-2.4 * t)); air(at, .5, g * .7, .09, t => Math.exp(-9 * t)); };
const pluck = (at, m, g = .2, pan = 0) => { const f = hz(m); add(at, .5, g, pan, .08, t => (Math.sin(TAU * f * t) + .35 * Math.sin(TAU * 4 * f * t) * Math.exp(-25 * t)) * Math.exp(-11 * t)); };
const snare = (at, g = .3) => { let last = 0; add(at, .22, g, 0, .15, t => { const w = rnd(), v = w - .4 * last; last = w; return v * Math.exp(-20 * t) + .6 * Math.sin(TAU * 190 * t) * Math.exp(-26 * t); }); };

// 0 s: the template. The same cheerful bar for every name, and it cannot keep up
const NAMES = [0, 30, 60, 75, 84, 91, 97];
NAMES.forEach((n, i) => { const len = ((NAMES[i + 1] ?? 105) - n) / 30, notes = [74, 78, 81, 78, 83, 81, 78, 74]; tick(fr(n), .2, 1900); for (let k = 0; k * .125 < len - .02; k++) pluck(fr(n) + k * .125, notes[k % 8], .19, k % 2 ? .25 : -.25); pluck(fr(n), 50, .3); });
[.5, 1.5, 2.5].forEach(t => { snare(t, .13); snare(t + .012, .08); });
tick(3.5, .24, 1400); // "Your name here": nothing plays
// 4 s: it falls to pieces; one true note is left
[0, 1, 2, 5].forEach((d, i) => { add(fr(119 + d), .5, .16, i / 2 - .6, .3, t => Math.sin(TAU * (500 - 330 * t) * t * (1 + i * .3)) * Math.exp(-7 * t)); });
air(4.45, .35, .5, .1, t => Math.exp(-10 * t)); kick(4.5, .4);
keys(4.4, 62, .3); keys(4.9, 69, .17, .2); strings(4.6, 1.6, 50, .03); air(5.3, .7, .35, t => .02 + .3 * (t / .7) ** 2, t => (t / .7) ** 2);

// 6 s: Harbour Light. A horn, low strings, and the beam going past
boom(6); [38, 45].forEach(m => strings(6, 5, m, .075)); [57, 62, 65].forEach((m, i) => strings(6.6, 4.4, m, .026, i * .6 - .6));
add(6.15, 1.9, .16, -.3, .8, t => { const f = 73.4; let v = 0; for (let k = 1; k < 9; k++) v += Math.sin(TAU * f * k * t) / k; return v * Math.min(1, t * 5, (1.9 - t) * 3) * .5; });
for (let p = 0; p < 2; p++) for (const [side, mid] of [[-.85, .25], [.85, .75]]) { const c = 6 + (p + mid) * 2.5; air(c - .55, 1.1, .16, t => .04 + .22 * Math.exp(-(((t - .55) / .2) ** 2)), t => Math.exp(-(((t - .55) / .24) ** 2)), .4, side); }
[[6.6, 0], [7.6, 1], [8.35, 2], [9.1, 3], [10.1, 4]].forEach(([t, k]) => cup(t, TUNE[k] + 12, .12, .35, .9));
for (let s = 0; s < 25; s++) air(6.2 + s * Math.PI / .62 / 30, .07, .22, .25, t => Math.exp(-60 * t), .3, -.7 + s * .035); // the passenger's steps on the boards
air(10.2, .85, .8, t => .02 + .5 * (t / .85) ** 3, t => (t / .85) ** 3);

// 11 s: Long Rise. Upright bass and felt keys, in no hurry; a note that swells with the dough
air(11, .3, .7, .1, t => Math.exp(-12 * t)); kick(11.05, .8);
[[11, 38, [54, 57, 61, 66]], [12, 43, [59, 62, 66, 69]], [13, 40, [55, 59, 62, 66]], [14, 45, [55, 61, 64, 69]], [15, 38, [54, 57, 62, 66]]].forEach(([t, b, c]) => { bass(t, b, .46); bass(t + .75, b + 7, .2); c.forEach((m, k) => keys(t + k * .02, m, .1, k * .5 - .75)); brush(t + .5, .13, 14); });
TUNE.forEach((m, i) => keys(11.5 + i * .5, m + 12, .15, .2));
add(11.55, 2.4, .1, 0, .5, t => { const u = t / 2.4, f = 73.4 * 2 ** (u * u * (3 - 2 * u)); return (Math.sin(TAU * f * t) + .3 * Math.sin(TAU * 2 * f * t)) * Math.sin(Math.PI * u); });
for (let k = 0; k < 90; k++) { const t = 13.7 + rnd() * .5 + .5 + k / 90 * .8; air(t, .02, .13 + .16 * Math.abs(rnd()), .8, u => Math.exp(-300 * u), .1, rnd() * .6); } // the crust sings
for (let i = 0; i < 8; i++) air(fr(330 + 88 + i * 1.3), .06, .2, .6, t => Math.exp(-50 * t), .1, i * .2 - .7); // eight cuts
for (let t = 0, gap = .13; t < .78; t += gap, gap *= .88) tick(15.2 + t, .07 + t * .1, 3100, t - .3);
air(15.2, .8, .45, t => .03 + .4 * (t / .8) ** 2, t => (t / .8) ** 2);

// 16 s: Hill Street Cycles. Drums that pedal; at the crest everything lets go
const drive = (from, beats, lvl) => { for (let b = 0; b < beats; b++) { const t = from + b * .5; kick(t, .85); if (b % 2) snare(t, .32); for (const h of [0, .125, .25, .375]) brush(t + h, h === .25 ? .15 : .075 * lvl, 55); } };
drive(16, 6, 1); const line16 = [38, 38, 50, 38, 41, 41, 53, 43]; for (let i = 0; i < 24; i++) bass(16 + i * .125 * 1, line16[i % 8], i % 2 ? .2 : .36);
[0, .75, 1.5, 2.25].forEach((t, i) => [62, 66 - (i % 2), 69].forEach((m, k) => pluck(16 + t, m, .15, k * .6 - .6))); TUNE.forEach((m, i) => { pluck(17 + i * .375, m + 12, .2, .3); keys(17 + i * .375, m, .1, -.3); });
for (let k = 0; k < 12; k++) tick(19 + k * .04 * (1 + k * .02), .1, 2700, .4); cup(19.02, 86, .22, 0, .9); // the crest: only the freewheel
kick(19.5, 1); drive(19.5, 3, 1.6); for (let i = 0; i < 12; i++) bass(19.5 + i * .125, [38, 38, 45, 38, 41, 41, 48, 41, 43, 43, 50, 45][i], .36);
TUNE.forEach((m, i) => { pluck(19.5 + i * .25, m + 19, .2, -.3); pluck(19.5 + i * .25, m + 12, .16, .3); }); air(19.4, 1.7, .5, t => .05 + .22 * t, t => Math.min(1, t) * Math.min(1, (1.7 - t) * 3), .2);

// 21 s: the three films side by side, each on its own side of the room, each with its own instrument
boom(21, .7); [38, 45, 50].forEach(m => strings(21, 4.2, m, .045)); [21.3, 22.05, 22.8, 23.3].forEach((t, i) => { cup(t, TUNE[i] + 12, .15, -.8, .8); keys(t + .25, TUNE[i] + 12, .16, 0); pluck(t + .5, TUNE[i] + 12, .19, .8); });
bass(22, 43, .4); bass(23, 45, .4); air(24, 1, .4, t => .03 + .3 * t * t, t => t * t);
// 25 s: the dot lands
kick(25, 1); boom(25, .6); cup(25, 86, .3, 0, .9); cup(25, 98, .12, 0, .9);
[38, 45, 50, 57, 62, 66].forEach((m, i) => { strings(25, 3, m, .034, i * .3 - .75); keys(25 + i * .02, m, .13, i * .3 - .75); });
[69, 74, 78].forEach((m, i) => keys(25.5 + i * .5, m, .13, i * .4 - .4)); cup(26.5, 90, .1, .4, .9);

// a small room: four combs and two allpasses a side
function room(input, sizes) { const out = new Float32Array(N);
  for (const d of sizes) { const buf = new Float32Array(d); let p = 0, lp = 0; for (let i = 0; i < N; i++) { const y = buf[p]; lp += .5 * (y - lp); buf[p] = input[i] + lp * .74; out[i] += y * .2; p = (p + 1) % d; } }
  for (const d of [1051, 337]) { const buf = new Float32Array(d); let p = 0; for (let i = 0; i < N; i++) { const b = buf[p], x = out[i]; out[i] = b - .5 * x; buf[p] = x + .5 * out[i]; p = (p + 1) % d; } }
  return out; }
const wl = room(sendL, [1873, 2167, 2617, 2957]), wr = room(sendR, [1931, 2251, 2563, 3073]);
let peak = 0; for (let i = 0; i < N; i++) { const end = Math.min(1, (N - i) / (R * .9)); L[i] = Math.tanh((L[i] + wl[i]) * 1.9) * end; Rr[i] = Math.tanh((Rr[i] + wr[i]) * 1.9) * end; peak = Math.max(peak, Math.abs(L[i]), Math.abs(Rr[i])); }
const wav = Buffer.alloc(44 + N * 4); wav.write('RIFF', 0); wav.writeUInt32LE(36 + N * 4, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22); wav.writeUInt32LE(R, 24); wav.writeUInt32LE(R * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { wav.writeInt16LE(Math.round(L[i] / peak * 30000), 44 + i * 4); wav.writeInt16LE(Math.round(Rr[i] / peak * 30000), 46 + i * 4); }
writeFileSync('score.wav', wav);
console.log('peak', peak.toFixed(2));
