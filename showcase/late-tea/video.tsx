// Late tea: ten seconds in which one picture shows many moments. Poured tea is always a little late: what reaches the glass left the pot half a second ago.
// From frame 100 the chai seller is drawn the same way. Every two rows of the canvas are the same scene at a later delay, so a sway becomes a ribbon.
// It works because each frame is worked out from its number alone: `scene(t)` can be asked for any moment, about 625 of them in one frame.
import { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, Audio, useCurrentFrame } from 'motionrender/react';
import { BEAT, BEND, bend, clamp, ease, END, FPS, LATE, mix, SNAP } from './time';

const W = 1080, H = 1920;
export const config = { id: 'late-tea', name: 'Late tea', width: W, height: H, fps: FPS, durationInFrames: END, background: '#f8e2ba', export: { loudness: -14 } };

const WALL = '#f8e2ba', SUN = '#ffb020', INK = '#2a1420', SKIN = '#8d4f2e', SKINDARK = '#6f3a20', SHIRT = '#2447c9', FOLD = '#1a3496', RED = '#d3273e', REDDARK = '#a81a30', CHAI = '#b0602a', CHAILIGHT = '#dc9551', STEEL = '#cfd6dc', STEELDARK = '#8f9aa6', CREAM = '#fff4dc', LEAF = '#2c8a57';
const COUNTER = 1380, BAND = 2, LIP = 330, GLASS = 1100, V0 = 24, G = 4.6;

const back = (v: number) => { const p = clamp(v) - 1; return 1 + 2.5 * p ** 3 + 1.5 * p ** 2; };
/** The seller's dance: one sway every two beats, small at first. Exactly in the middle on the last beat. */
const sway = (t: number) => mix(0.42, 1, ease((t - 40) / 60)) * Math.sin((t * Math.PI) / BEAT) * (t < SNAP ? 1 : Math.exp(-(t - SNAP) / 7));
const spout = (t: number) => 318 + 178 * sway(t);
/** Frames the tea needs to fall from the lip to height y. */
const fall = (y: number) => (y <= LIP ? 0 : (-V0 + Math.sqrt(V0 * V0 + 2 * G * (y - LIP))) / G);
const CATCH = fall(GLASS + 90), STOP = SNAP - CATCH - 4;

type C = CanvasRenderingContext2D;
type Part = { from: number; to: number; draw: (c: C, t: number) => void };
const poly = (c: C, d: string, fill: string) => { c.fillStyle = fill; c.fill(new Path2D(d)); };
const line = (c: C, d: string, stroke: string, width: number) => { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(new Path2D(d)); };
const disc = (c: C, x: number, y: number, rx: number, ry: number, fill: string) => { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); };

/** A bent arm from shoulder to hand; `side` says which way the elbow points. */
function arm(c: C, sx: number, sy: number, hx: number, hy: number, side: number, length: number) {
  const dx = hx - sx, dy = hy - sy, d = Math.hypot(dx, dy), half = Math.max(length, d / 2 + 4), out = Math.sqrt(half * half - (d * d) / 4) * side;
  const ex = (sx + hx) / 2 - (dy / d) * out, ey = (sy + hy) / 2 + (dx / d) * out, cut = 0.42;
  line(c, `M${ex} ${ey} L${hx} ${hy}`, SKIN, 74);
  line(c, `M${sx} ${sy} L${ex} ${ey}`, SKIN, 82);
  line(c, `M${sx} ${sy} L${mix(sx, ex, 0.8)} ${mix(sy, ey, 0.8)}`, FOLD, 118);
  line(c, `M${sx} ${sy} L${mix(sx, ex, cut + 0.32)} ${mix(sy, ey, cut + 0.32)}`, SHIRT, 112);
}

/** The glass and the tea in it, standing on (x, y), its bottom centre. */
function glass(c: C, x: number, y: number, size: number, full: number, froth = 0) {
  c.save(); c.translate(x, y); c.scale(size, size);
  poly(c, 'M-62 -190 L-44 0 H44 L62 -190 Z', 'rgba(255,255,255,0.72)');
  const top = -14 - 158 * full, w = 44 + (18 * -top) / 190 - 7;
  if (full > 0) { poly(c, `M${-w} ${top} L-38 -10 H38 L${w} ${top} Z`, CHAI); disc(c, 0, top, w, 9, CHAILIGHT); }
  if (froth) for (let i = 0; i < 7; i++) disc(c, (i - 3) * 15, top - 3 - (i % 2) * 5, 13 * froth, 10 * froth, CREAM);
  for (const i of [-1, 0, 1]) line(c, `M${i * 27} -176 L${i * 20} -14`, 'rgba(255,255,255,0.42)', 7);
  line(c, 'M-62 -190 H62', '#ffffff', 8); c.restore();
}

const parts: Part[] = [
  // marigolds on a string, under the awning
  { from: 130, to: 330, draw: (c, t) => {
    const s = sway(t - 6) * 26;
    line(c, `M-20 170 Q270 ${330 + s * 0.3} 540 190 Q810 ${330 - s * 0.3} 1100 170`, LEAF, 9);
    for (let i = 0; i < 23; i++) { const p = i / 22, q = p < 0.5 ? p * 2 : p * 2 - 1, y = (1 - q) ** 2 * (p < 0.5 ? 170 : 190) + 2 * q * (1 - q) * (330 + (p < 0.5 ? s : -s) * 0.3) + q * q * (p < 0.5 ? 190 : 170); disc(c, p * 1100 - 10 + s * 0.12, y + 14, 25, 23, i % 2 ? '#ff7a1a' : RED); disc(c, p * 1100 - 10 + s * 0.12, y + 12, 11, 10, i % 2 ? SUN : '#ff7a1a'); }
  } },
  // shirt
  { from: 700, to: COUNTER + 4, draw: (c, t) => {
    const s = sway(t) * 92, x = 640;
    poly(c, `M${x - 150 + s} 800 Q${x + s} 730 ${x + 150 + s} 800 Q${x + 196 + s * 0.7} 1010 ${x + 172} 1410 H${x - 172} Q${x - 196 + s * 0.7} 1010 ${x - 150 + s} 800 Z`, SHIRT);
    poly(c, `M${x + 62 + s} 768 Q${x + 150 + s} 780 ${x + 150 + s} 800 Q${x + 196 + s * 0.7} 1010 ${x + 172} 1410 H${x + 96} Q${x + 130 + s * 0.7} 1010 ${x + 62 + s} 768 Z`, FOLD);
    line(c, `M${x + s} 830 Q${x + s * 0.75} 1080 ${x} 1410`, FOLD, 7);
    for (const y of [930, 1040, 1150, 1260]) disc(c, x + s * (1 - ((y - 800) / 610) ** 1.6) + 18, y, 9, 9, CREAM);
  } },
  // neck, towel, head
  { from: 380, to: 1130, draw: (c, t) => {
    const s = sway(t), x = 640 + s * 92, hx = 640 + s * 128, tilt = s * 0.16, end = sway(t - 5) * 60;
    line(c, `M${x} 800 L${hx} 640`, SKINDARK, 92);
    line(c, `M${x - 78} 800 Q${x - 116 - end * 0.3} 930 ${x - 92 - end} 1080`, CREAM, 70); line(c, `M${x + 78} 800 Q${x + 112 - end * 0.3} 900 ${x + 92 - end} 1010`, CREAM, 70);
    line(c, `M${x - 84} 795 Q${x} 862 ${x + 84} 795`, CREAM, 62);
    for (const k of [0.3, 0.55, 0.8]) { line(c, `M${x - 126 - end * k} ${800 + 280 * k} h70`, RED, 12); line(c, `M${x + 62 - end * k} ${800 + 210 * k} h70`, RED, 12); }
    c.save(); c.translate(hx, 600); c.rotate(tilt);
    const blink = [31, 88, 147, 203].some(at => t >= at && t < at + 4), look = t > SNAP ? 0 : clamp((spout(t) - 100) / 440) * 14 - 24, happy = t > SNAP ? 1 : 0, watch = happy ? 0 : 6;
    disc(c, -116, 20, 26, 36, SKINDARK); disc(c, 116, 20, 26, 36, SKINDARK);
    poly(c, 'M-118 -40 Q-122 120 0 142 Q122 120 118 -40 Q116 -140 0 -142 Q-116 -140 -118 -40 Z', SKIN);
    poly(c, 'M-126 -6 Q-150 -168 -20 -178 Q30 -206 92 -160 Q146 -130 124 -4 Q106 -26 104 -72 Q20 -58 -62 -96 Q-104 -70 -126 -6 Z', INK);
    for (const side of [-1, 1]) {
      if (blink) line(c, `M${side * 48 - 24} 2 Q${side * 48} 14 ${side * 48 + 24} 2`, INK, 9);
      else { disc(c, side * 48, 0, 29, 32, '#fffdf6'); disc(c, side * 48 + look, watch, 16, 17, INK); disc(c, side * 48 + look - 5, watch - 6, 5, 5, '#fffdf6'); }
      line(c, `M${side * 48 - 30} ${-48 - happy * 10 + side * 3} Q${side * 48} ${-64 - happy * 12} ${side * 48 + 30} ${-48 - happy * 10 - side * 3}`, INK, 13);
    }
    line(c, 'M0 8 Q-22 46 4 50', SKINDARK, 10);
    if (happy) { poly(c, 'M-46 84 Q0 98 46 84 Q36 126 0 126 Q-36 126 -46 84 Z', INK); poly(c, 'M-38 88 Q0 100 38 88 L34 100 Q0 110 -34 100 Z', '#fffdf6'); }
    else disc(c, 0, 102, 13, 11, INK);
    poly(c, 'M0 60 Q-30 50 -58 70 Q-84 88 -96 62 Q-90 108 -46 96 Q-14 92 0 80 Q14 92 46 96 Q90 108 96 62 Q84 88 58 70 Q30 50 0 60 Z', INK);
    c.restore();
  } },
  // the arm that holds the glass, late by the time the tea takes to fall
  { from: 760, to: COUNTER, draw: (c, t) => {
    const p = back((t - SNAP) / 12), x = mix(spout(t - CATCH), 540, p), y = mix(GLASS + 196, 1330, p), size = mix(1, 2, p), s = sway(t) * 92;
    arm(c, 640 + 128 + s, 838, x + mix(70, 116, p), y - 84 * size, -1, 300);
    if (p > 0) disc(c, x + 40, y - 92 * size, 60 * size * p, 48 * size * p, SKINDARK);
    glass(c, x, y, size, mix(0.16, 0.92, clamp((t - CATCH) / (STOP - 4))), clamp((t - 60) / 150));
    for (let i = 0; i < 4; i++) line(c, `M${x + 72 * size * 0.92} ${y - (128 - i * 29) * size} Q${x + 30 * size} ${y - (132 - i * 29) * size} ${x + 4 * size} ${y - (122 - i * 29) * size}`, i % 2 ? '#96562f' : SKIN, 27 * size);
  } },
  // the tea: at every height it is where the lip was when that drop left it
  { from: LIP - 10, to: GLASS + 190, draw: (c, t) => {
    const left: string[] = [], right: string[] = [], shine: string[] = [];
    for (let y = LIP; y <= GLASS + 176; y += 14) {
      const born = t - fall(y); if (born > STOP || y > GLASS + 170 - 110 * clamp(t / STOP)) continue;
      const w = mix(23, 9, clamp((y - LIP) / 500) ** 0.6) + Math.sin(born * 2.1) * 1.6, x = spout(born);
      left.push(`${x - w} ${y}`); right.unshift(`${x + w} ${y}`); shine.push(`${x - w * 0.35} ${y}`);
    }
    if (left.length > 1) { poly(c, `M${left.join('L')}L${right.join('L')}Z`, CHAI); line(c, `M${shine.join('L')}`, CHAILIGHT, 6); }
  } },
  // the arm that pours
  { from: 150, to: 960, draw: (c, t) => {
    const p = ease((t - SNAP) / 12), x = mix(spout(t), 120, p), y = mix(LIP, 770, p), s = sway(t) * 92, turn = mix(-1.95 - 0.12 * Math.sin(t / 5), -0.1, p);
    arm(c, 640 - 128 + s, 838, x + mix(52, 128, p), y + mix(-128, 84, p), -1, 300);
    c.save(); c.translate(x, y); c.rotate(turn);
    // the pot, its lip at (0, 0), its body hanging down from there when upright
    poly(c, 'M0 0 H132 L118 40 Q160 100 130 158 Q66 190 2 158 Q-28 100 14 40 Z', STEEL); poly(c, 'M92 0 H132 L118 40 Q160 100 130 158 Q100 174 78 174 Q124 100 84 40 Z', STEELDARK);
    line(c, 'M12 70 Q-4 104 14 136', '#ffffff', 11); line(c, 'M-6 0 H138', '#eef2f5', 15); if (p < 1) disc(c, 30, 2, 34, 9, CHAI);
    for (let i = 0; i < 4; i++) line(c, `M${134 - i * 3} ${66 + i * 27} Q${86} ${60 + i * 28} 52 ${70 + i * 26}`, i % 2 ? '#96562f' : SKIN, 26);
    c.restore();
  } },
];

function still(c: C) {
  c.fillStyle = WALL; c.fillRect(0, 0, W, H); disc(c, 610, 690, 440, 440, SUN);
}
function front(c: C, f: number) {
  c.fillStyle = CREAM; c.fillRect(0, 0, W, 116);
  for (let i = 0; i < 9; i++) { c.fillStyle = i % 2 ? CREAM : RED; c.fillRect(i * 120, 0, 120, 116); disc(c, i * 120 + 60, 114, 60, 52, i % 2 ? CREAM : RED); }
  c.fillStyle = RED; c.fillRect(0, COUNTER, W, H - COUNTER); c.fillStyle = CREAM; c.fillRect(0, COUNTER - 8, W, 34); c.fillStyle = REDDARK; c.fillRect(0, COUNTER + 26, W, 14);
  for (let i = 0; i < 6; i++) line(c, `M${90 + i * 180} 1690 l70 80 l-70 80 l-70 -80 Z`, i % 2 ? SUN : CREAM, 9);
  // the ones already served
  for (const [x, at] of [[884, 0], [990, 30]] as const) { glass(c, x, COUNTER - 4, 0.72, 0.86, 1); for (let i = 0; i < 3; i++) { const p = ((f + at + i * 22) % 66) / 66; disc(c, x + Math.sin(p * 7 + i) * 12, COUNTER - 160 - p * 130, 6 + 14 * p, 8 + 16 * p, `rgba(255,255,255,${0.5 * Math.sin(p * Math.PI)})`); } }
}

function paint(c: C, f: number) {
  c.lineCap = 'round'; c.lineJoin = 'round'; still(c);
  const late = bend(f) * LATE;
  if (late < 0.01) for (const part of parts) part.draw(c, f);
  else for (let y = 130; y < COUNTER; y += BAND) {
    const t = f - (late * (y - 130)) / (COUNTER - 130);
    c.save(); c.beginPath(); c.rect(0, y, W, BAND); c.clip();
    for (const part of parts) if (part.from < y + BAND && part.to > y) part.draw(c, t);
    c.restore();
  }
  front(c, f);
  if (f >= SNAP + 2) for (let i = 0; i < 4; i++) { const p = ((f - SNAP + i * 17) % 60) / 60; disc(c, 540 + Math.sin(p * 6 + i * 2) * 34, 960 - p * 250, 12 + 34 * p, 16 + 38 * p, `rgba(255,255,255,${0.62 * Math.sin(p * Math.PI) * clamp((f - SNAP) / 14)})`); }
}

const lines = [{ from: 0, to: BEND - 6, text: ['Down here, the tea is', 'half a second late.'] }, { from: BEND, to: SNAP - 4, text: ['What if he was,', 'too?'] }, { from: SNAP, to: END + 99, text: ['Your chai is', 'right on time.'] }];

export default function LateTea() {
  const f = useCurrentFrame(), canvas = useRef<HTMLCanvasElement>(null), now = lines.find(l => f >= l.from && f < l.to);
  // willReadFrequently keeps the canvas off the graphics card: hundreds of thin strips draw about six times faster that way.
  useLayoutEffect(() => { const c = canvas.current?.getContext('2d', { willReadFrequently: true }); if (c) paint(c, f); }, [f]);
  return <AbsoluteFill style={{ background: WALL }}>
    <Audio src="assets/score.wav" />
    <canvas ref={canvas} width={W} height={H} style={{ position: 'absolute', left: 0, top: 0 }} />
    {now && <div style={{ position: 'absolute', left: 60, top: 1425, width: 960, textAlign: 'center', fontFamily: 'Archivo, sans-serif', fontWeight: 900, fontSize: 70, lineHeight: 1.04, letterSpacing: -1.5, color: CREAM }}>
      {now.text.map((text, i) => { const p = now.from ? ease((f - now.from + 3 - i * 5) / 9) : 1; return <div key={text} style={{ whiteSpace: 'nowrap', opacity: p, transform: `translateY(${(1 - p) * 26}px)` }}>{text}</div>; })}
    </div>}
  </AbsoluteFill>;
}
