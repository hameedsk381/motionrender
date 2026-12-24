// Ottavo: an eight-sided coffee pot, in 10 seconds. A side for every day of the week, and one to spare; "ottavo" is Italian for the eighth.
// The pot is the middle letter of each day, then, seen from above, the O of its own name. It is 25 lines of Sculta (pot.sculta) exported to assets/pot.glb:
//   npx -y sculta-3d eval --strict --scene --out assets/pot.glb pot.sculta
// The brand is made up. 120 beats a minute: a beat is 15 frames.
import { AbsoluteFill, Audio, Model, Sequence, springValue, useCurrentFrame } from 'motionrender/react';

export const config = { id: 'eight-sides', name: 'Ottavo', width: 1920, height: 1080, fps: 30, durationInFrames: 300, background: '#e8562a', motionBlur: { samples: 6, shutter: 180 }, export: { loudness: -15 } };

const BEAT = 15, ORANGE = '#e8562a', CREAM = '#f5ead6', INK = '#231815';
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const at = (day: number) => (day === 0 ? 0 : BEAT * (day + 1));       // Monday gets two beats to be read, the rest one each
const EIGHTH = BEAT * 9, TIP = BEAT * 10, NAME = TIP + 20;              // the eighth turn, the pot tips over, the name is there
const clamp = (v: number) => Math.min(1, Math.max(0, v)), mix = (a: number, b: number, p: number) => a + (b - a) * p;
const ease = (v: number) => { const p = clamp(v); return p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2; };
/** One side of the pot: a quick turn that goes a little too far and settles, like a ratchet. */
const click = (t: number) => (t <= 0 ? 0 : 1 - Math.exp(-t / 1.9) * Math.cos(t * 0.62));
const O = { x: 455, y: 480, zoom: 0.72 };

function Letter({ children, side, from, to }: { children: string; side: -1 | 1; from: number; to: number }) {
  const f = useCurrentFrame(), up = from === 0 ? 1 : springValue({ frame: f, delay: from - 1, preset: 'snappy' }), off = ease((f - EIGHTH) / 9) * (to === EIGHTH ? 1 : 0);
  if (f < from || (f >= to && to !== EIGHTH) || off >= 1) return null;
  return <text x={960 + side * (283 + off * 1500)} y={790 + (1 - up) * 240} opacity={clamp(up * 1.6)} textAnchor={side < 0 ? 'end' : 'start'} fontFamily="Archivo, sans-serif" fontWeight={900} fontSize={700} letterSpacing={0} fill={CREAM}>{children}</text>;
}

export default function EightSides() {
  const f = useCurrentFrame(), tip = ease((f - TIP) / 22);
  const turns = [1, 2, 3, 4, 5, 6].reduce((sum, day) => sum + click(f - at(day)), 0) + click(f - EIGHTH);
  // An octagon of the new ground opens from behind the pot as it tips: the pot's own shape, seen from above.
  const open = ease((f - TIP - 2) / 20) * 1700, octagon = Array.from({ length: 8 }, (_, i) => { const a = (22.5 + i * 45) * Math.PI / 180; return `${mix(960, O.x, tip) + Math.cos(a) * open} ${mix(540, O.y, tip) + Math.sin(a) * open}`; }).join(' ');
  const knock = [1, 2, 3, 4, 5, 6].reduce((sum, day) => { const t = f - at(day); return t < 0 || t > 12 ? sum : sum + Math.exp(-t / 2.5) * 10; }, 0);
  return <AbsoluteFill>
    <svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{ position: 'absolute', inset: 0 }}>
      <defs><radialGradient id="floor"><stop offset="0" stopColor="#7d2208" stopOpacity={0.6} /><stop offset="1" stopColor="#7d2208" stopOpacity={0} /></radialGradient></defs>
      <rect width={1920} height={1080} fill={ORANGE} />
      {DAYS.map((day, i) => { const to = i === 6 ? EIGHTH : at(i + 1); return <g key={day}><Letter side={-1} from={at(i)} to={to}>{day[0]!}</Letter><Letter side={1} from={at(i)} to={to}>{day[2]!}</Letter></g>; })}
      <ellipse cx={960} cy={1012} rx={330} ry={44} fill="url(#floor)" opacity={1 - tip} />
      {open > 0 && <polygon points={octagon} fill={CREAM} />}
      {f >= NAME - 8 && [...'ttavo'].map((letter, i) => { const p = springValue({ frame: f, delay: NAME - 8 + i * 2, preset: 'snappy' }), x = [676, 854, 1026, 1274, 1498][i]!; return <text key={i} x={x - (1 - p) * 220} y={O.y + 150} opacity={clamp(p * 2)} fontFamily="Archivo, sans-serif" fontWeight={900} fontSize={420} fill={INK}>{letter}</text>; })}
    </svg>
    <Model src="assets/pot.glb" layer="front" studio={1} yaw={turns * 45 + mix(0, 45, tip)} tilt={mix(11, 90, tip)} zoom={mix(1.28, O.zoom, tip)} light={mix(1, 0.85, tip)}
      left={mix(0, O.x - 960, tip)} top={mix(6, O.y - 540, tip) + knock} width={1920} height={1080} />
    <div style={{ position: 'absolute', left: 0, right: 0, top: 790, textAlign: 'center', overflow: 'hidden', fontFamily: 'Archivo, sans-serif', fontWeight: 700, fontSize: 84, lineHeight: 1.3, letterSpacing: '-0.02em', color: INK }}>
      {f >= NAME + BEAT && <div style={{ transform: `translateY(${(1 - springValue({ frame: f, delay: NAME + BEAT, preset: 'snappy' })) * 110}%)` }}>Seven mornings, and one to spare.</div>}
    </div>
    {[1, 2, 3, 4, 5, 6].map(day => <Sequence key={day} from={at(day)} durationInFrames={14}><Audio src="sfx:tick" volume={0.9} /></Sequence>)}
    {[0, 2, 4, 6].map(beat => <Sequence key={beat} from={beat * BEAT} durationInFrames={24}><Audio src="sfx:thump" volume={0.5} /></Sequence>)}
    <Sequence from={0} durationInFrames={300}><Audio src="sfx:bed-pulse" volume={0.35} /></Sequence>
    <Sequence from={EIGHTH} durationInFrames={24}><Audio src="sfx:whoosh" volume={0.7} /></Sequence>
    <Sequence from={NAME} durationInFrames={60}><Audio src="sfx:impact" volume={0.7} /></Sequence>
    <Sequence from={NAME + BEAT} durationInFrames={60}><Audio src="sfx:shimmer" volume={0.4} /></Sequence>
  </AbsoluteFill>;
}
