// Refill, as it runs live on the landing page: the film in one file, with the three things a visitor can change pulled out as `edit`.
// Everything else is the film as it was written: what is on screen is a function of the frame number and of these values.
import type { ReactNode } from 'react';
import { AbsoluteFill, Sequence, springValue, useCurrentFrame } from './player';

export const tables = { blue: ['#235786', '#183e61'], navy: ['#0c2236', '#04101b'], pine: ['#1d5c4c', '#123f34'] } as const;
export type Edit = { grams: number; name: string; table: keyof typeof tables };
export const daysIn = (grams: number) => Math.round(250 / grams);
/** Set before every draw. `days`: how many mornings the bag lasts; `gone`: the morning after. */
let days = 18, gone = 19, BLUE = '#235786', SHADE = '#183e61', brand = 'Refill', grams = 14;

const YELLOW = '#e0b13b', CREAM = '#fbf9f5', COFFEE = '#2c130b', CREMA = '#b8733a';
const FONT = 'DM Sans, sans-serif';
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const ease = (v: number) => { const p = clamp(v); return p < .5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2; };
const out = (v: number) => 1 - (1 - clamp(v)) ** 3;

// ---- when things happen: 100 bpm, a beat is 18 frames ---------------------------------------------------------------------------------------
const SIP = 90, DROP = 234, LAND = 252, OPEN = 270, FILL = 300, MILK = 378;

/** The bag always empties in the same 81 frames, so a shorter bag is drunk more slowly. */
const sipAt = (day: number) => SIP + (day - 1) * 81 / days;

// ---- the camera: near (one cup, on the right) or far (the month, ten cups by three) -------------------------------------------------------------
type View = { col: number; row: number; x: number; y: number; gap: number; r: number };
const near = (day: number): View => ({ col: (day - 1) % 10, row: Math.floor((day - 1) / 10), x: 1350, y: 548, gap: 2300, r: 345 });
const far: View = { col: 4.5, row: 1, x: 960, y: 694, gap: 180, r: 64 };
const moves = (): { at: number; dur: number; to: View }[] => [{ at: 62, dur: 28, to: far }, { at: 174, dur: 24, to: near(gone) }, { at: 287, dur: 25, to: far }, { at: 354, dur: 24, to: near(30) }];
const place = (v: View, day: number) => ({ x: v.x + ((day - 1) % 10 - v.col) * v.gap, y: v.y + (Math.floor((day - 1) / 10) - v.row) * v.gap, r: v.r });
function cupAt(f: number, day: number) {
  let p = place(near(1), day);
  for (const m of moves()) if (f > m.at) { const q = ease((f - m.at) / m.dur), t = place(m.to, day); p = { x: mix(p.x, t.x, q), y: mix(p.y, t.y, q), r: mix(p.r, t.r, q) }; }
  return p;
}
/** How full a cup is, 0 to 1. */
function level(f: number, day: number) {
  const refill = FILL + 4 + Math.hypot((day - 1) % 10 - (gone - 1) % 10, Math.floor((day - 1) / 10) - Math.floor((gone - 1) / 10)) * 4;
  if (day === gone && f >= OPEN) return 1;
  if (f >= refill) return out((f - refill) / 14);
  if (day > days) return 0;
  const full = day === 1 ? ease((f - 10) / 36) : 1;
  return full * (1 - out((f - sipAt(day)) / 9));
}

// ---- things on the table, drawn at a cup radius of 100 -----------------------------------------------------------------------------------------
const sun = (f: number) => { const a = mix(.35, 1.0, f / 450); return { x: Math.cos(a), y: Math.sin(a) }; };
function Cup({ f, day }: { f: number; day: number }) {
  const { x, y, r } = cupAt(f, day); if (x < -r * 3 || x > 1920 + r * 3 || y < -r * 3 || y > 1080 + r * 3) return null;
  const s = sun(f), full = level(f, day), rad = full * 86, sipped = f >= sipAt(day) && day <= days && full < .98;
  const t = f - sipAt(day), hop = day <= days && t > -4 && t < 12 ? Math.sin(clamp((t + 4) / 16) * Math.PI) : 0;
  const fillHop = f > FILL && f < 352 && full > 0 && full < 1 ? Math.sin(full * Math.PI) * .7 : 0, lift = 1 + .13 * Math.max(hop, fillHop), turn = -32 + (day * 47 % 23) - 11 + hop * 26;
  const reach = 62 + 60 * Math.max(hop, fillHop), shade = f < (day === gone ? OPEN : OPEN + 22) ? SHADE : '#b98a1e', ring = 14 * Math.sin(f * .5) * (f < 60 ? clamp((50 - f) / 14) : 0);
  const handle = 'M 84 -27 C 156 -44 156 44 84 27';
  return <g transform={`translate(${x} ${y}) scale(${r / 100})`}>
    <g stroke={shade} fill="none" strokeLinecap="round">
      <line x1={0} y1={0} x2={s.x * reach} y2={s.y * reach} strokeWidth={200 * lift} />
      <path d={handle} transform={`translate(${s.x * reach * .8} ${s.y * reach * .8}) rotate(${turn})`} strokeWidth={20} />
    </g>
    <g transform={`scale(${lift})`}>
      <g transform={`rotate(${turn})`}><path d={handle} fill="none" stroke="#cfd6e6" strokeWidth={25} /><path d={handle} fill="none" stroke={CREAM} strokeWidth={18} /></g>
      <circle r={100} fill={CREAM} />
      <clipPath id={`in${day}`}><circle r={89} /></clipPath>
      <g clipPath={`url(#in${day})`}>
        <circle r={89} fill="#b9c2da" /><circle cx={s.x * 15} cy={s.y * 15} r={86} fill="#e3e7f1" />
        <circle r={66} fill="#f3f4f8" />
        {sipped && <circle r={78} fill="none" stroke={CREMA} strokeWidth={3.5} strokeDasharray="190 22 120 60 60 40" opacity={.75} transform={`rotate(${day * 71})`} />}
        {x > r * .45 && <text y={1} textAnchor="middle" dominantBaseline="central" fontFamily={FONT} fontWeight={800} fontSize={72} letterSpacing={-3} fill={day > days ? '#c8321c' : BLUE}>{day}</text>}
        {rad > .5 && <>
          <circle r={rad} fill={CREMA} /><circle r={Math.max(0, rad - 4.5)} fill="#6b3216" /><circle r={Math.max(0, rad - 9)} fill={COFFEE} />
          {ring !== 0 && [.35, .62].map(k => <circle key={k} cx={4} cy={-4} r={Math.max(0, rad * k + ring * .3)} fill="none" stroke="#7a3d1d" strokeWidth={2.2} />)}
          {rad > 40 && !(day === 30 && f > MILK) && <path d={`M ${-rad * .7} ${-rad * .22} A ${rad * .74} ${rad * .74} 0 0 1 ${-rad * .22} ${-rad * .7}`} fill="none" stroke="#fff" strokeOpacity={.34} strokeWidth={5} strokeLinecap="round" />}
        </>}
        {day === 30 && f > MILK - 4 && <Hearts f={f} />}
      </g>
      {day === gone && <Drop f={f} />}
    </g>
  </g>;
}
/** Latte art: hearts pushed one inside the other, a push of the jug each. */
function Hearts({ f }: { f: number }) {
  const heart = 'M 0 60 C -18 38 -64 16 -64 -18 C -64 -50 -22 -60 0 -30 C 22 -60 64 -50 64 -18 C 64 16 18 38 0 60 Z';
  return <g transform="rotate(-14) translate(0 2)">
    {[1.06, .84, .62, .4, .19].map((size, k) => { const q = out((f - MILK - k * 5) / 13); return q > 0 && <path key={k} d={heart} fill={k % 2 ? COFFEE : '#fbe9cd'} transform={`scale(${size * q})`} />; })}
  </g>;
}
/** The last drop in the house: it falls away from us, so it shrinks. */
function Drop({ f }: { f: number }) {
  if (f < DROP - 20 || f >= OPEN) return null;
  const p = clamp((f - DROP + 20) / 20), after = f - DROP;
  if (after < 0) return <circle cx={mix(8, 0, p)} cy={mix(-240, 44, p)} r={mix(34, 5, p)} fill={COFFEE} />;
  return <g transform="translate(0 44)">
    <ellipse rx={8 + 3 * out(after / 5)} ry={7 + 2 * out(after / 5)} fill={COFFEE} />
    {[0, 1, 2, 3, 4].map(k => <circle key={k} cx={Math.cos(k * 1.26 + .4) * 19 * out(after / 5)} cy={Math.sin(k * 1.26 + .4) * 15 * out(after / 5)} r={1.8} fill={COFFEE} />)}
  </g>;
}
/** A stream poured from above the frame. */
function Stream({ f, from, to, day, color, glint }: { f: number; from: number; to: number; day: number; color: string; glint: string }) {
  if (f < from || f > to) return null;
  const c = cupAt(f, day), a = out((f - from) / 6), b = ease((f - to + 9) / 9), sx = c.x + 250, sy = -60, tx = c.x + 14 + 8 * Math.sin(f * .7), ty = c.y - 14;
  const pt = (p: number) => ({ x: mix(mix(sx, c.x + 40, p), mix(c.x + 40, tx, p), p), y: mix(mix(sy, c.y - 330, p), mix(c.y - 330, ty, p), p) });
  const left: string[] = [], right: string[] = []; for (let k = 0; k <= 24; k++) { const p = mix(b, a, k / 24), q = pt(p), w = mix(46, 13, p) + 1.6 * Math.sin(p * 18 - f * 1.4); left.push(`${q.x - w} ${q.y}`); right.unshift(`${q.x + w * .8} ${q.y}`); }
  const line = Array.from({ length: 13 }, (_, k) => { const p = mix(b, a, k / 12), q = pt(p); return `${q.x - mix(20, 5, p)} ${q.y}`; });
  return <g><path d={`M ${[...left, ...right].join(' L ')} Z`} fill={color} stroke={color} strokeWidth={8} strokeLinejoin="round" /><path d={`M ${line.join(' L ')}`} fill="none" stroke={glint} strokeWidth={7} strokeLinecap="round" /></g>;
}
/** The box falls on the empty morning. Its four flaps open, keep opening, and become the table. */
function Flaps({ f }: { f: number }) {
  if (f < OPEN || f > OPEN + 24) return null;
  const { x, y } = cupAt(f, gone), h = 450, tip = mix(-h, h * .55, out((f - OPEN) / 7)) + 2300 * ease((f - OPEN - 3) / 20) , wide = clamp((tip + h) / (h * 1.55)) * h * .82 + Math.max(0, tip - h * .55) * 1.25;
  const tones = ['#eaca7b', '#d8a52c', '#e4b950', '#cf9b24'], p = ease((f - OPEN - 8) / 14);
  return <g transform={`translate(${x} ${y})`}>
    <rect x={-h} y={-h} width={h * 2} height={h * 2} fill="#b98a1e" />
    {tones.map((c, k) => <g key={k} transform={`rotate(${k * 90})`}><path d={`M ${-h} ${h - 1} L ${h} ${h - 1} L ${wide} ${h + tip} L ${-wide} ${h + tip} Z`} fill={c} /></g>)}
    <rect x={-3000} y={-3000} width={6000} height={6000} fill={YELLOW} opacity={p} />
  </g>;
}
function Box({ f }: { f: number }) {
  if (f < LAND - 12 || f >= OPEN) return null;
  const { x, y } = cupAt(f, gone), p = clamp((f - LAND + 12) / 12) ** 2, size = mix(3.6, 1, p), s = sun(f), since = f - LAND, squash = since >= 0 ? 1 + .05 * Math.exp(-since / 3) * Math.cos(since * 1.3) : 1, far = mix(900, 90, p), h = 450;
  return <>
    <g transform={`translate(${x + s.x * far} ${y + s.y * far}) rotate(${mix(-26, 0, p)})`} opacity={mix(.15, 1, p)}><rect x={-h} y={-h} width={h * 2} height={h * 2} rx={8} fill={SHADE} /></g>
    <g transform={`translate(${x} ${y}) rotate(${mix(-26, 0, p)}) scale(${size * squash})`}>
      <rect x={-h} y={-h} width={h * 2} height={h * 2} rx={8} fill={YELLOW} />
      <path d={`M ${-h} ${-h} L ${h} ${h} M ${h} ${-h} L ${-h} ${h}`} stroke="#c4942a" strokeWidth={5} />
      <rect x={-270} y={-150} width={540} height={300} rx={14} fill={CREAM} />
      <text y={-22} textAnchor="middle" dominantBaseline="central" fontFamily={FONT} fontWeight={800} fontSize={Math.min(170, 900 / Math.max(5, brand.length))} letterSpacing={-6} fill={COFFEE}>{brand}</text>
      <text y={98} textAnchor="middle" dominantBaseline="central" fontFamily={FONT} fontWeight={600} fontSize={52} fill={COFFEE}>For day {gone}</text>
    </g>
  </>;
}
function Table() {
  const f = useCurrentFrame(), jolt = f >= LAND && f < LAND + 14 ? Math.exp(-(f - LAND) / 3.5) * Math.cos((f - LAND) * 1.5) * 16 : 0;
  const days = Array.from({ length: 30 }, (_, i) => i + 1);
  return <svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{ position: 'absolute', inset: 0 }}>
    <rect width={1920} height={1080} fill={f > OPEN + 22 ? YELLOW : BLUE} />
    <g transform={`translate(0 ${jolt})`}>
      <Flaps f={f} />
      {days.map(d => <Cup key={d} f={f} day={d} />)}
      <Stream f={f} from={6} to={46} day={1} color={COFFEE} glint="#7a3d1d" />
      <Stream f={f} from={MILK - 8} to={MILK + 26} day={30} color="#fbe9cd" glint="#ffffff" />
      <Box f={f} />
    </g>
  </svg>;
}

// ---- words -------------------------------------------------------------------------------------------------------------------------------------
function Rise({ children, delay, leave = 1e4 }: { children: ReactNode; delay: number; leave?: number }) {
  const f = useCurrentFrame(), p = springValue({ frame: f, delay, preset: 'snappy' }), q = ease((f - leave) / 8);
  return <span style={{ display: 'block', overflow: 'hidden', padding: '.08em 0 .12em', margin: '-.08em 0 -.12em' }}><span style={{ display: 'block', whiteSpace: 'nowrap', opacity: f <= delay || q >= 1 ? 0 : 1, transform: `translateY(${(1 - p) * 125 - q * 125}%)` }}>{children}</span></span>;
}
function Words({ lines, color, size = 150, top, note, delay = 0, leave }: { lines: string[]; color: string; size?: number; top: number; note?: string; delay?: number; leave?: number }) {
  return <div style={{ position: 'absolute', left: 110, top, color, fontFamily: FONT, fontWeight: 800, fontSize: size, lineHeight: 1.2, letterSpacing: '-0.045em' }}>
    {lines.map((l, i) => <Rise key={l} delay={delay + i * 4} leave={leave === undefined ? undefined : leave + i * 2}>{l}</Rise>)}
    {note && <div style={{ marginTop: 26, fontWeight: 600, fontSize: 52, lineHeight: 1.3, letterSpacing: '-0.015em' }}>{note.split('\n').map((l, i) => <Rise key={l} delay={delay + 12 + i * 4} leave={leave}>{l}</Rise>)}</div>}
  </div>;
}

export default function Refill({ edit }: { edit: Edit }) {
  grams = edit.grams; days = daysIn(grams); gone = days + 1; brand = edit.name.trim() || 'Refill'; [BLUE, SHADE] = tables[edit.table];
  return <AbsoluteFill>
    <Table />
    <Sequence from={0} durationInFrames={72}><Words lines={['One cup', 'every', 'morning.']} color={CREAM} top={278} delay={4} leave={58} /></Sequence>
    <Sequence from={72} durationInFrames={114}><Words lines={[`A bag is ${days} mornings.`]} color={CREAM} top={90} delay={8} leave={100} note={`250 g, at ${grams} g a cup`} /></Sequence>
    <Sequence from={186} durationInFrames={66}><Words lines={['Then', 'comes', `day ${gone}.`]} color={CREAM} top={278} delay={6} leave={46} /></Sequence>
    <Sequence from={252} durationInFrames={48}><BoxWords /></Sequence>
    <Sequence from={300} durationInFrames={60}><Words lines={['30 mornings out of 30.']} color={COFFEE} top={130} delay={8} leave={51} /></Sequence>
    <Sequence from={360} durationInFrames={90}><Words lines={[brand]} color={COFFEE} size={Math.min(290, 1500 / Math.max(5, brand.length))} top={290} delay={14} note={'Coffee that lands\nbefore you run out.'} /></Sequence>
  </AbsoluteFill>;
}
/** These words are on screen while the table changes colour under them, so they change with it. */
function BoxWords() {
  const f = useCurrentFrame();
  return <Words lines={['Unless', 'we get', 'there first.']} color={f + 252 > OPEN + 6 ? COFFEE : CREAM} top={278} delay={1} leave={37} />;
}
