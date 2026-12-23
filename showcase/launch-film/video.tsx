// The MotionRender launch film, 28 s. A template gets three names and stays one film; then the same three names get a film each.
// One circle runs through all of it: the template's placeholder, a ferry port's lamp, a baker's dough, a wheel, the dot of the i.
// 120 bpm: a beat is 15 frames, a bar is 60. The three businesses are made up; score.mjs composes the music to these frames.
import type { ReactNode } from 'react';
import { AbsoluteFill, Audio, Sequence, springValue, useCurrentFrame } from 'motionrender/react';

export const config = { id: 'launch-film', name: 'MotionRender launch film', width: 1920, height: 1080, fps: 30, durationInFrames: 840, background: '#020b14', motionBlur: { samples: 6, shutter: 180 }, export: { loudness: -16 } };

const NAVY = '#020b14', GOLD = '#e0b13b', PAPER = '#f4f1ea';
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const ease = (v: number) => { const p = clamp(v); return p < .5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2; };
const out = (v: number) => 1 - (1 - clamp(v)) ** 3;
const rand = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const tint = (a: string, b: string, p: number) => { const n = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16); return `rgb(${[0, 1, 2].map(i => Math.round(mix(n(a, i), n(b, i), clamp(p)))).join(' ')})`; };
const TAU = Math.PI * 2;

const Stage = ({ children }: { children: ReactNode }) => <svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{ position: 'absolute', inset: 0 }}>{children}</svg>;

/** A line of type that rises out of its own baseline. */
function Line({ children, at, leave = 1e4, style }: { children: ReactNode; at: number; leave?: number; style?: object }) {
  const f = useCurrentFrame(), p = at < 0 ? 1 : springValue({ frame: f, delay: at, preset: 'snappy' }), q = ease((f - leave) / 9);
  return <div style={{ overflow: 'hidden', padding: '.1em 0 .16em', margin: '-.1em 0 -.16em', ...style }}><div style={{ whiteSpace: 'nowrap', opacity: (at >= 0 && f <= at) || q >= 1 ? 0 : 1, transform: `translateY(${(1 - p) * 130 - q * 130}%)` }}>{children}</div></div>;
}

// ---- 1. the template ---------------------------------------------------------------------------------------------------------------------------
const NAMES: [number, string, string][] = [[0, 'Harbour Light', 'Night ferries to the islands'], [30, 'Long Rise', 'Slow bread, baked daily'], [60, 'Hill Street Cycles', 'Bikes built to order'], [75, 'Northgate Dental', 'Care for every smile'], [84, 'Alder & Finch', 'Law for families'], [91, 'Pixel Pantry', 'Snacks for studios'], [97, 'Mossy Paws', 'Walks for good dogs'], [105, 'Your name here', 'Your tagline here']];
const LAMP = { x: 1390, y: 330 };
function Template() {
  const f = useCurrentFrame(), k = NAMES.reduce((n, [at], i) => (f >= at ? i : n), 0), [at, name, tag] = NAMES[k]!, t = f - at;
  const p = k === 0 ? 1 : springValue({ frame: Math.min(30, t + 3), delay: 0, preset: 'bouncy' });
  const ux = { fontFamily: 'Inter, sans-serif', textAnchor: 'middle' as const };
  // from frame 120 nothing holds the card together
  const fall = (delay: number, spin: number, side = 0) => { const s = Math.max(0, f - 118 - delay); return `translate(${side * s} ${s * s * 1.9}) rotate(${spin * s})`; };
  const go = ease((f - 122) / 24), cx = mix(960, LAMP.x, go), cy = mix(400 - 108 * (1 + .05 * clamp(f / 118)), LAMP.y, go) - Math.sin(go * Math.PI) * 60, r = mix(92 * (1 + .05 * clamp(f / 118)), 92, go) * (k && f < 118 ? .82 + .18 * p : 1), gone = clamp((f - 116) / 12);
  const grow = 1 + .05 * clamp(f / 118), push = `translate(960 400) scale(${grow}) translate(-960 -400)`;
  return <Stage>
    <rect width={1920} height={1080} fill={tint('#e6e8ee', PAPER, gone)} />
    <defs>
      <linearGradient id="stock" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7c6bff" /><stop offset="1" stopColor="#4aa8ff" /></linearGradient>
      <filter id="soft" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="26" /></filter>
    </defs>
    <g transform={push}>
    <g transform={`translate(960 400) ${fall(5, .5, 3)}`}>
      <rect x={-520} y={-268} width={1040} height={610} rx={36} fill="#8d96b8" opacity={.35} filter="url(#soft)" /><rect x={-540} y={-310} width={1080} height={620} rx={36} fill="#fff" />
    </g>
    <g transform={`translate(960 498) ${fall(0, -1.3, -5)}`}><text {...ux} y={(1 - p) * 34} opacity={k ? clamp(t / 3 + .35) : 1} fontWeight={700} fontSize={82} letterSpacing={-2.5} fill="#1b1d2a">{name}</text></g>
    <g transform={`translate(960 566) ${fall(2, 1.1, 4)}`}><text {...ux} y={(1 - p) * 24} opacity={k ? clamp(t / 4 + .3) : 1} fontWeight={500} fontSize={36} fill="#5d6275">{tag}</text></g>
    <g transform={`translate(960 640) ${fall(1, 2, -2)}`}><rect x={-120} y={-34} width={240} height={68} rx={34} fill="url(#stock)" /><text {...ux} y={11} fontWeight={700} fontSize={30} fill="#fff">Learn more</text></g>
    </g>
    <circle cx={cx} cy={cy} r={r} fill="url(#stock)" opacity={1 - ease((f - 122) / 18)} />
    <circle cx={cx} cy={cy} r={f > 164 ? mix(92, 34, ease((f - 164) / 16)) : r} fill={GOLD} opacity={ease((f - 122) / 14)} />
  </Stage>;
}
function TemplateWords() {
  const type = { fontFamily: 'Manrope, sans-serif', fontWeight: 800, letterSpacing: '-0.045em', color: NAVY, lineHeight: 1.2 };
  return <>
    <div style={{ ...type, position: 'absolute', left: 0, right: 0, top: 818, display: 'flex', justifyContent: 'center', gap: 34, fontSize: 104 }}>
      <Line at={-1} leave={112}>Change the name.</Line><Line at={66} leave={114}>Same film.</Line>
    </div>
    <div style={{ ...type, position: 'absolute', left: 120, top: 370, fontSize: 168 }}><Line at={128} leave={170}>Start with</Line><Line at={133} leave={172}>the subject.</Line></div>
  </>;
}

// ---- 2. Harbour Light: everything you see, the lamp shows you -----------------------------------------------------------------------------------
const TURN = 75;
/** A lamp turning about a vertical axis, seen in perspective, so the beam opens as it comes round to face us. */
function Beam({ id, a, x, y, reach = 2600, tone = '255 226 160', power = 1 }: { id: string; a: number; x: number; y: number; reach?: number; tone?: string; power?: number }) {
  const side = -Math.sin(a), near = Math.cos(a), Z = 1000;
  const shape = (w: number) => { const up: string[] = [], down: string[] = [];
    for (let k = 0; k <= 60; k++) { const d = reach * (k / 60) ** 1.6, depth = Z - near * d; if (depth < 4) break; const s = Z / depth, px = x + side * d * s, half = (7 + d * w) * s; up.push(`${px.toFixed(1)} ${(y - half).toFixed(1)}`); down.unshift(`${px.toFixed(1)} ${(y + half * 1.25).toFixed(1)}`); }
    return `M ${[...up, ...down].join(' L ')} Z`; };
  const far = near > .02 ? 1e4 : Math.abs(side) * reach * Z / (Z - near * reach);
  return <g opacity={power * (.55 + .45 * Math.abs(side))}>
    <radialGradient id={`${id}b`} gradientUnits="userSpaceOnUse" cx={x} cy={y} r={Math.max(40, Math.min(reach * .72, far * .96))}><stop offset="0" stopColor={`rgb(${tone})`} stopOpacity={.85} /><stop offset=".25" stopColor={`rgb(${tone})`} stopOpacity={.34} /><stop offset="1" stopColor={`rgb(${tone})`} stopOpacity={0} /></radialGradient>
    {[.15, .138, .126, .114, .102, .09, .078, .066, .054, .042, .03, .018].map(w => <path key={w} d={shape(w)} fill={`url(#${id}b)`} opacity={.13} />)}
  </g>;
}
function Harbour({ f, id }: { f: number; id: string }) {
  const a = f / TURN * TAU, left = Math.max(0, Math.sin(a)), near = Math.cos(a), full = Math.max(0, (near - .9) / .1);
  const flare = full ** 2 * (f < 20 || f > 130 ? 1 : .3), { x, y } = LAMP;
  const lit = (d: number) => clamp((Math.sin((f - d) / TURN * TAU)) * 1.5), word = (d: number) => ({ fill: tint('#aab6cc', '#fff0c9', lit(d)), opacity: Math.max(lit(d), f > TURN / 4 + d ? .8 : 0) });
  const walk = clamp((f - 4) / 128), px = mix(150, 838, walk), step = f * .62, bob = Math.sin(f * .07) * 3, serif = { fontFamily: 'Instrument Serif, serif', fontSize: 212, letterSpacing: -5 };
  return <g>
    <defs>
      <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#040914" /><stop offset=".7" stopColor="#0c1c33" /><stop offset="1" stopColor="#1b3350" /></linearGradient>
      <linearGradient id={`${id}tower`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#9fb0c8" /><stop offset=".35" stopColor="#53647f" /><stop offset="1" stopColor="#141f33" /></linearGradient>
      <radialGradient id={`${id}glow`}><stop offset="0" stopColor="#fff6dc" /><stop offset=".16" stopColor="#ffe2a0" stopOpacity={.7} /><stop offset=".5" stopColor="#ffc960" stopOpacity={.16} /><stop offset="1" stopColor="#ffc960" stopOpacity={0} /></radialGradient>
    </defs>
    <rect width={1920} height={800} fill={`url(#${id}sky)`} /><rect y={798} width={1920} height={282} fill="#060d19" />
    {Array.from({ length: 60 }, (_, i) => <circle key={i} cx={rand(i) * 1920} cy={rand(i + 90) * 620} r={.9 + rand(i + 200) * 1.3} fill="#dbe6ff" opacity={.2 + .5 * rand(i + 300)} />)}
    {near < 0 && <Beam id={id} a={a} x={x} y={y} />}
    {/* the light on the water lies under the lamp and swings with the beam */}
    {Array.from({ length: 120 }, (_, i) => { const d = rand(i + 11) ** 1.4, wy = 806 + d * 262, wx = rand(i + 400) * 2000 - 40 + Math.sin(f * .05 + i) * 9, lampside = Math.exp(-(((wx - x) / (70 + d * 170)) ** 2)), swing = Math.max(0, wx < x ? left : -Math.sin(a)) * Math.exp(-Math.abs(wx - x) / 900);
      if (wy > 940 && wy < 1006 && wx < 960) return null; // the name is there
      return <rect key={i} x={wx - 16 - d * 46} y={wy} width={32 + d * 92} height={2 + d * 3.5} rx={2} fill="#ffdf9a" opacity={clamp(.05 + lampside * (.55 + .3 * Math.sin(f * .3 + i * 2)) + swing * .4)} />; })}
    {/* rock and tower */}
    <path d={`M ${x - 270} 822 L ${x - 205} 776 L ${x - 120} 764 L ${x - 70} 722 L ${x + 84} 716 L ${x + 170} 760 L ${x + 262} 772 L ${x + 330} 822 Z`} fill="#0a1322" /><path d={`M ${x - 205} 776 L ${x - 120} 764 L ${x - 70} 722 L ${x + 84} 716 L ${x + 20} 742 L ${x - 60} 774 Z`} fill="#1c2b44" />
    <path d={`M ${x - 44} 392 L ${x + 44} 392 L ${x + 74} 732 L ${x - 74} 732 Z`} fill={`url(#${id}tower)`} />
    {[0, 1].map(i => { const t = 470 + i * 130, w = (yy: number) => 44 + (yy - 392) / 340 * 30; return <path key={i} d={`M ${x - w(t)} ${t} L ${x + w(t)} ${t} L ${x + w(t + 62)} ${t + 62} L ${x - w(t + 62)} ${t + 62} Z`} fill="#7c1f1a" opacity={.82} />; })}
    <path d={`M ${x - 10} 732 V 690 a 10 10 0 0 1 20 0 V 732 Z`} fill="#0a1322" />
    <rect x={x - 66} y={380} width={132} height={13} rx={3} fill="#233552" /><rect x={x - 42} y={288} width={84} height={92} fill="#ffe7ae" opacity={.24} />
    {[-42, -15, 13, 39].map(d => <rect key={d} x={x + d} y={286} width={3.5} height={94} fill="#0c1728" />)}<path d={`M ${x - 54} 290 Q ${x} 214 ${x + 54} 290 Z`} fill="#7c1f1a" /><circle cx={x} cy={238} r={8} fill="#7c1f1a" />
    {/* jetty, ferry and the passenger it is waiting for */}
    <rect x={-10} y={816} width={950} height={13} fill="#26344c" />{Array.from({ length: 10 }, (_, i) => <rect key={i} x={22 + i * 98} y={826} width={11} height={84} fill="#111c2f" />)}
    <g transform={`translate(1006 ${808 + bob}) rotate(${Math.sin(f * .055) * .7})`}>
      <path d="M -104 -16 H 132 L 108 34 H -78 Z" fill="#c9d3e2" /><path d="M -93 6 H 121 L 108 34 H -78 Z" fill="#a3281c" />
      <rect x={-74} y={-62} width={152} height={46} rx={5} fill="#eef2f7" /><rect x={-40} y={-92} width={74} height={32} rx={5} fill="#dbe2ec" /><rect x={42} y={-104} width={20} height={42} fill="#a3281c" />
      {[0, 1, 2, 3, 4].map(i => <rect key={i} x={-62 + i * 27} y={-50} width={17} height={20} rx={3} fill="#ffcf6b" />)}
    </g>
    {walk < 1 && <g transform={`translate(${px} ${816 - Math.abs(Math.sin(step)) * 3})`} stroke={tint('#7d8da8', '#fff0c9', lit(6))} strokeWidth={8} strokeLinecap="round" fill="none">
      <path d={`M 0 -30 L ${Math.sin(step) * 15} 0 M 0 -30 L ${-Math.sin(step) * 15} 0 M 0 -32 L 4 -60 M 3 -56 L ${-10 - Math.sin(step) * 4} -34`} /><circle cx={6} cy={-73} r={6} strokeWidth={9} /><rect x={-25 - Math.sin(step) * 4} y={-34} width={21} height={17} rx={2} fill="#b8702c" stroke="none" />
    </g>}
    <text x={120} y={390} {...serif} {...word(3)}>The last boat</text><text x={120} y={590} {...serif} {...word(0)}>waits for you.</text>
    <text x={120} y={990} fontFamily="Inter, sans-serif" fontSize={38} fontWeight={600} fill="#e7edf8">Harbour Light<tspan dx={26} fontWeight={500} fill="#a9b7cf">Night ferries to the islands</tspan></text>
    <circle cx={x} cy={y} r={200 + 500 * full} fill={`url(#${id}glow)`} opacity={.55 + .45 * Math.max(0, near)} />
    {near >= 0 && <Beam id={id} a={a} x={x} y={y} />}
    <circle cx={x} cy={y} r={34} fill="#fff6dc" />
    {flare > 0 && <rect width={1920} height={1080} fill="#fff4d8" opacity={clamp(flare * (f < 20 || f > 130 ? 1.05 : .4))} />}
  </g>;
}

// ---- 3. Long Rise: the dough is the o, and it needs room ----------------------------------------------------------------------------------------
const BREAD = { x: 960, y: 480, r: 292 };
function Loaf({ id, r, bake, cut, turn, f }: { id: string; r: number; bake: number; cut: number; turn: number; f: number }) {
  const edge = Array.from({ length: 72 }, (_, i) => { const a = i / 72 * TAU, w = 1 + .012 * Math.sin(a * 3 + f * .05) + .008 * Math.sin(a * 5 - 1) + .006 * Math.sin(a * 9 + 2); return `${(Math.cos(a) * r * w).toFixed(1)} ${(Math.sin(a) * r * w).toFixed(1)}`; }).join(' L ');
  return <g>
    <defs>
      <radialGradient id={`${id}l`} cx=".36" cy=".3" r=".78"><stop offset="0" stopColor={tint('#fffaf0', '#f0b35a', bake)} /><stop offset=".5" stopColor={tint('#f4e4c6', '#c8732a', bake)} /><stop offset=".86" stopColor={tint('#dcc296', '#8a4014', bake)} /><stop offset="1" stopColor={tint('#c4a472', '#5c260b', bake)} /></radialGradient>
      <clipPath id={`${id}c`}><path d={`M ${edge} Z`} /></clipPath>
    </defs>
    <path d={`M ${edge} Z`} fill={`url(#${id}l)`} />
    <g clipPath={`url(#${id}c)`} transform={`rotate(${turn})`}>
      {[.93, .82, .71, .6, .49, .38, .27].map((k, i) => <circle key={k} r={r * k} fill="none" stroke="#fff4dc" strokeWidth={r * .034} strokeDasharray={`${r * (.5 + rand(i) * .5)} ${r * .02} ${r * (.2 + rand(i + 9) * .4)} ${r * .045}`} opacity={.12 + .42 * bake} />)}
      {bake > 0 && Array.from({ length: 90 }, (_, i) => { const a = rand(i) * TAU, d = Math.sqrt(rand(i + 50)) * r * .95; return <circle key={i} cx={Math.cos(a) * d} cy={Math.sin(a) * d} r={r * (.004 + rand(i + 99) * .011)} fill={i % 3 ? '#5c260b' : '#fff0d2'} opacity={bake * .5} />; })}
      {cut > 0 && Array.from({ length: 8 }, (_, i) => { const q = out(cut * 1.6 - i * .075), w = r * .092 * q, L = r * mix(.2, .84, q); return <g key={i} transform={`rotate(${i * 45 + 11})`}>
        <path d={`M 0 ${-r * .13} C ${w * 1.35} ${-L * .4} ${w * 1.35} ${-L * .78} 0 ${-L} C ${-w * 1.35} ${-L * .78} ${-w * 1.35} ${-L * .4} 0 ${-r * .13} Z`} fill="#6e300d" />
        <path d={`M ${w * .12} ${-r * .15} C ${w * 1.05} ${-L * .42} ${w * .95} ${-L * .76} 0 ${-L * .97} C ${-w * .55} ${-L * .76} ${-w * .62} ${-L * .42} ${w * .12} ${-r * .15} Z`} fill={tint('#fbeccb', '#f3c885', bake)} />
      </g>; })}
    </g>
  </g>;
}
const spin = (f: number) => f > 126 ? .55 * (f - 126) ** 2 : 0; // degrees; picks up until it is a wheel
function Bakery({ f, id }: { f: number; id: string }) {
  const land = out(f / 13), rise = ease((f - 16) / 74), r = (f < 14 ? mix(1300, 150, land) : mix(150, BREAD.r, rise)) * (1 + .022 * Math.sin(f * .32) * clamp((f - 14) / 6) * clamp((112 - f) / 20)), bake = ease((f - 80) / 26), cut = clamp((f - 88) / 28);
  const come = (d: number) => springValue({ frame: f, delay: d, preset: 'snappy' }), fling = clamp((f - 128) / 18) ** 2 * 1500, gap = r + 16, type = { fontFamily: 'Fraunces, serif', fontWeight: 900, fontSize: 590, letterSpacing: -20, fill: '#ffe9c4' }, base = BREAD.y + 150, lean = (rise - rise ** 2) * 9;
  return <g>
    <defs><radialGradient id={`${id}w`} cx=".5" cy=".45" r=".75"><stop offset="0" stopColor="#a3341d" /><stop offset="1" stopColor="#6d190f" /></radialGradient></defs>
    <rect width={1920} height={1080} fill={`url(#${id}w)`} />
    <g transform={`translate(${BREAD.x - gap - (1 - come(4)) * 1100 - fling} ${base}) rotate(${-lean - fling * .02})`}><text {...type} textAnchor="end">Sl</text></g>
    <g transform={`translate(${BREAD.x + gap + (1 - come(7)) * 1100 + fling} ${base}) rotate(${lean + fling * .02})`}><text {...type}>w</text></g>
    <ellipse cx={BREAD.x + r * .1} cy={BREAD.y + r * .14} rx={r * 1.02} ry={r * 1.01} fill="#3d0a05" opacity={.42 * clamp((f - 5) / 9)} />
    {f > 6 && f < 44 && Array.from({ length: 46 }, (_, i) => { const a = rand(i + 3) * TAU, t = (f - 6) / 38, d = 165 + out(t) * (90 + rand(i + 70) * 330); return <circle key={i} cx={BREAD.x + Math.cos(a) * d} cy={BREAD.y + Math.sin(a) * d * .9 + t * t * 50} r={(3 + rand(i + 8) * 9) * (1 - t * .5)} fill="#fff4dc" opacity={(1 - t) * .75} />; })}
    <g transform={`translate(${BREAD.x} ${BREAD.y})`}><Loaf id={id} r={r} bake={bake} cut={cut} turn={spin(f)} f={f} /></g>
    {f < 14 && <rect width={1920} height={1080} fill="#fff4d8" opacity={1 - out(f / 11)} />}
    <g opacity={clamp((f - 34) / 8) * clamp((136 - f) / 7)} transform={`translate(0 ${(1 - out((f - 34) / 12)) * 40})`}><text x={960} y={908} textAnchor="middle" fontFamily="Fraunces, serif" fontWeight={600} fontSize={104} letterSpacing={-2.5} fill="#ffe9c4">is the whole recipe.</text></g>
    <text x={960} y={1000} textAnchor="middle" fontFamily="Inter, sans-serif" fontSize={38} fontWeight={600} fill="#ffe9c4" opacity={clamp((f - 14) / 8) * clamp((136 - f) / 7)}>Long Rise<tspan dx={26} fontWeight={500} fill="#f3bf9c">Slow bread, baked daily</tspan></text>
  </g>;
}

// ---- 4. Hill Street Cycles: the words are the road -----------------------------------------------------------------------------------------------
const HILL = 640, SPAN = 3400, WHEEL = 62, BASE = 190;
const ground = (x: number) => x < 0 || x > SPAN ? 0 : -HILL * (.5 - .5 * Math.cos(TAU * x / SPAN));
const slope = (x: number) => Math.atan2(ground(x + 1) - ground(x - 1), 2);
const hub = (x: number) => { const s = slope(x); return { x: x + Math.sin(s) * WHEEL, y: ground(x) - Math.cos(s) * WHEEL }; };
/** Where the front wheel is: a slow climb, the crest on beat 38, then gravity. */
const CREST = 92;
const ride = (f: number) => f < CREST ? 560 + 1140 * (f / CREST) * (1.25 - .25 * f / CREST) : 1700 + 9.3 * (f - CREST) + .2 * (f - CREST) ** 2;
const road = (drop: number) => Array.from({ length: 141 }, (_, i) => { const x = -600 + i * 34, s = slope(x); return `${(x - Math.sin(s) * drop).toFixed(1)} ${(ground(x) + Math.cos(s) * drop).toFixed(1)}`; }).join(' L ');
function Wheel({ turn, detail }: { turn: number; detail: number }) {
  return <g><g transform={`rotate(${turn})`}>
    {Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU, b = a + (i % 2 ? .5 : -.5); return <line key={i} x1={Math.cos(b) * 6} y1={Math.sin(b) * 6} x2={Math.cos(a) * 55} y2={Math.sin(a) * 55} stroke="#24304a" strokeWidth={detail > 2 ? .7 : 1.1} />; })}
    <rect x={50} y={-2} width={6} height={4} rx={1} fill={GOLD} />
  </g>
    <circle r={58.5} fill="none" stroke="#14192a" strokeWidth={6.5} /><circle r={54} fill="none" stroke="#f7f3e8" strokeWidth={2.4} /><circle r={7} fill="#14192a" /><circle r={3} fill="#f7f3e8" />
  </g>;
}
function Rider({ phase, tuck }: { phase: number; tuck: number }) {
  const bb = { x: 84, y: 8 }, hip = { x: mix(60, 50, tuck), y: mix(-116, -110, tuck) }, sh = { x: mix(126, 134, tuck), y: mix(-196, -164, tuck) }, hand = { x: 180, y: -112 }, ink = '#14192a';
  const leg = (a: number) => { const foot = { x: bb.x + Math.cos(a) * 25, y: bb.y + Math.sin(a) * 25 }, dx = foot.x - hip.x, dy = foot.y - hip.y, d = Math.min(Math.hypot(dx, dy), 153), T = 76, S = 79, base = Math.atan2(dy, dx), k = Math.acos(clamp((T * T + d * d - S * S) / (2 * T * d), -1, 1)); return { foot, knee: { x: hip.x + Math.cos(base - k) * T, y: hip.y + Math.sin(base - k) * T } }; };
  const draw = (a: number, tone: string, skin: string) => { const { foot, knee } = leg(a); return <g fill="none" strokeLinecap="round" strokeLinejoin="round"><path d={`M ${knee.x} ${knee.y} L ${foot.x} ${foot.y - 5}`} stroke={skin} strokeWidth={13} /><path d={`M ${hip.x} ${hip.y} L ${knee.x} ${knee.y}`} stroke={tone} strokeWidth={21} /><path d={`M ${foot.x - 7} ${foot.y - 2} L ${foot.x + 15} ${foot.y}`} stroke="#fff8e8" strokeWidth={9} /><path d={`M ${bb.x} ${bb.y} L ${foot.x} ${foot.y + 5}`} stroke={ink} strokeWidth={5} /></g>; };
  const elbow = { x: mix(150, 148, tuck), y: mix(-140, -118, tuck) };
  return <g>
    {draw(phase + Math.PI, '#0b0f1c', '#8a4d2e')}
    <g fill="none" stroke="#1746c9" strokeWidth={8} strokeLinecap="round" strokeLinejoin="round"><path d="M 0 0 L 66 -78 L 158 -84 L 84 8 Z M 84 8 L 62 -92" /><path d="M 190 0 L 160 -72 L 155 -98" /></g>
    <path d="M 44 -100 L 78 -100" stroke={ink} strokeWidth={9} strokeLinecap="round" /><path d="M 155 -99 L 176 -103 Q 194 -98 184 -82" fill="none" stroke={ink} strokeWidth={6} strokeLinecap="round" />
    <circle cx={84} cy={8} r={14} fill="none" stroke={ink} strokeWidth={4} /><path d="M 84 -6 L 0 -6 M 84 22 L 0 6" stroke={ink} strokeWidth={2} />
    {draw(phase, ink, '#a5613b')}
    <path d={`M ${hip.x - 5} ${hip.y - 1} Q ${mix(74, 78, tuck)} ${mix(-186, -168, tuck)} ${sh.x} ${sh.y}`} fill="none" stroke="#ffc629" strokeWidth={34} strokeLinecap="round" />
    <path d={`M ${sh.x} ${sh.y + 4} L ${elbow.x} ${elbow.y} L ${hand.x} ${hand.y}`} fill="none" stroke="#a5613b" strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" /><path d={`M ${sh.x} ${sh.y + 4} L ${mix(sh.x, elbow.x, .5)} ${mix(sh.y, elbow.y, .5)}`} stroke="#ffc629" strokeWidth={17} strokeLinecap="round" />
    <g transform={`translate(${sh.x + 25} ${sh.y - 30}) rotate(${tuck * 14})`}><circle r={19} fill="#a5613b" /><path d="M -23 1 A 23 23 0 0 1 22 -5 L 26 -1 Z" fill="#fff8e8" /><path d="M -14 -13 L 14 -15" stroke="#1746c9" strokeWidth={5} /></g>
  </g>;
}
/** `wide` 0 to 1 pulls back until the whole sentence, and the whole hill, is in view. */
function Cycles({ f, id, wide = 0 }: { f: number; id: string; wide?: number }) {
  const fx = ride(f), front = hub(fx), back = hub(fx - BASE * Math.cos(slope(fx - 90))), tilt = Math.atan2(front.y - back.y, front.x - back.x) * 180 / Math.PI;
  const pull = ease((f - 16) / 30), zoom = Math.exp(mix(Math.log(BREAD.r / WHEEL), Math.log(mix(.86, .54, wide)), pull)), down = ease((f - CREST + 6) / 22);
  // the camera starts on the wheel the loaf became, then sits back and looks ahead
  const sx = mix(mix(BREAD.x, mix(1000, 1010, down), pull), 960, wide), sy = mix(mix(BREAD.y, 455, pull), 560, wide), cx = mix(front.x, SPAN / 2, wide), cy = mix(front.y, -330, wide);
  const turn = (fx - 560) / WHEEL * 180 / Math.PI + (f < 26 ? 260 * (1 - out(f / 26)) * -1 : 0), pedal = Math.min(fx, 1760) / 74, iris = f < 9 ? BREAD.r + 1000 * ease(f / 8) : 0;
  const hillText = { fontFamily: 'Archivo, sans-serif', fontWeight: 900, fontSize: 238, letterSpacing: -8, fill: '#fff3dc' };
  const body = <g>
    <rect width={1920} height={1080} fill="#a9dcea" />
    <circle cx={mix(1500, 1380, pull)} cy={250} r={120} fill="#fff3dc" />
    {[[360, 270, 1], [1010, 200, .7], [1760, 330, 1.1], [2500, 210, .9]].map(([x, y, s], i) => <g key={i} transform={`translate(${x! - (fx - 560) * .16} ${y! - (front.y + 300) * .06}) scale(${s})`} fill="#fff" opacity={.85}><rect x={-110} y={-22} width={220} height={44} rx={22} /><rect x={-50} y={-54} width={130} height={60} rx={30} /></g>)}
    <path transform={`translate(${-(fx - 560) * .3} ${-(front.y + 300) * .3})`} d="M -400 1300 L -400 720 Q 100 420 620 690 Q 1050 900 1500 610 Q 1900 380 2400 700 Q 2700 860 3200 640 L 3200 1500 Z" fill="#62b3b8" />
    <g transform={`translate(${sx} ${sy}) scale(${zoom}) translate(${-cx} ${-cy})`}>
      <path d={`M ${road(0)} L 4200 2400 L -600 2400 Z`} fill="#dc3f17" /><path d={`M ${road(7)}`} fill="none" stroke="#14192a" strokeWidth={14} />
      <path id={`${id}road`} d={`M ${road(240)}`} fill="none" />
      <text {...hillText}><textPath href={`#${id}road`} startOffset={1180}>Made for</textPath></text><text {...hillText}><textPath href={`#${id}road`} startOffset={2570}>your hill.</textPath></text>
      {[210, 860, 1330, 3010, 3240].map((x, i) => <g key={x} transform={`translate(${x} ${ground(x)})`}><rect x={-5} y={-70} width={10} height={72} fill="#14192a" /><path d={`M 0 ${-210 - i % 3 * 22} L 44 -52 L -44 -52 Z`} fill={i % 2 ? '#1c7a5e' : '#23936f'} /></g>)}
      <g transform={`translate(${back.x} ${back.y})`}><Wheel turn={turn} detail={zoom} /></g><g transform={`translate(${front.x} ${front.y})`}><Wheel turn={turn} detail={zoom} /></g>
      <g transform={`translate(${back.x} ${back.y}) rotate(${tilt})`} opacity={clamp((f - 12) / 6)}>{[-150, -112, -70, -26].map((y, i) => <line key={y} x1={-46 - i * 14} y1={y} x2={-46 - i * 14 - (150 + 60 * rand(i + Math.floor(f / 3))) * down} y2={y} stroke="#fff" strokeWidth={6} strokeLinecap="round" opacity={.8 * down * (1 - wide)} />)}<Rider phase={pedal} tuck={down} /></g>
    </g>
    <text x={120} y={112} fontFamily="Inter, sans-serif" fontSize={38} fontWeight={600} fill="#14192a" opacity={clamp((f - 36) / 8) * Math.max(clamp((132 - f) / 8), wide)}>Hill Street Cycles<tspan dx={26} fontWeight={500} fill="#26435a">Bikes built to order</tspan></text>
  </g>;
  return iris ? <g><rect width={1920} height={1080} fill="#6d190f" /><clipPath id={`${id}iris`}><circle cx={BREAD.x} cy={BREAD.y} r={iris} /></clipPath><g clipPath={`url(#${id}iris)`}>{body}</g></g> : body;
}

// ---- 5. three films, one dot ---------------------------------------------------------------------------------------------------------------------
const DOT = { x: 692, y: 402, r: 25 }, W = 560, H = 315, TOP = 210, PANEL = [80, 680, 1280], LANDS = 120;
function Ending() {
  const f = useCurrentFrame(), s = W / 1920, shrink = ease(f / 26), close = (i: number) => ease((f - 88 - i * 3) / 13);
  // each film goes on playing in its panel; the ride drops into slow motion as it gets there
  const slow = 150 + (f < 12 ? f - f * f / 25 : 6.2 + (f - 12) * .05), hero = [{ x: LAMP.x, y: LAMP.y }, BREAD, { x: 1760, y: 650 }];
  const films = [<Harbour key="a" id="pa" f={52 + f * .75} />, <Bakery key="b" id="pb" f={22 + f * .92} />, <Cycles key="c" id="pc" f={slow} wide={shrink} />];
  const glow = f > LANDS ? Math.exp(-(f - LANDS) / 16) : 0;
  return <Stage>
    <defs><radialGradient id="dotglow"><stop offset="0" stopColor={GOLD} stopOpacity={.7} /><stop offset="1" stopColor={GOLD} stopOpacity={0} /></radialGradient></defs>
    <rect width={1920} height={1080} fill={NAVY} />
    {f < 108 && films.map((film, i) => {
      const last = i === 2, k = last ? mix(1, s, shrink) : s, x = last ? mix(0, PANEL[2]!, shrink) : PANEL[i]! - (1 - out((f - 8 - (1 - i) * 5) / 20)) * (900 + i * 700), y = last ? mix(0, TOP, shrink) : TOP, q = close(i), h = hero[i]!;
      if (q >= 1) return null;
      return <g key={i} transform={`translate(${x} ${y}) scale(${k})`}><clipPath id={`round${i}`}><circle cx={h.x} cy={h.y} r={mix(1900, 80, q)} /></clipPath><clipPath id={`panel${i}`}><rect width={1920} height={1080} rx={last ? 48 * shrink : 48} /></clipPath><g clipPath={`url(#panel${i})`}><g clipPath={`url(#round${i})`}>{film}</g></g></g>;
    })}
    {f > 90 && <Beam id="dot" a={(f - LANDS) / 90 * TAU + Math.PI} x={DOT.x} y={DOT.y} reach={1500} tone="224 177 59" power={.4 * clamp((f - LANDS - 14) / 20)} />}
    {glow > 0 && <circle cx={DOT.x} cy={DOT.y} r={240} fill="url(#dotglow)" opacity={glow} />}
    {f > 92 && hero.map((h, i) => {
      const on = clamp((f - 93 - i * 3) / 7), go = clamp((f - 98 - i * 2) / (LANDS - 98 - i * 2)), from = { x: PANEL[i]! + h.x * s, y: TOP + h.y * s }, arc = Math.sin(go * Math.PI) * (70 + i * 25), e = go * go * (3 - 2 * go);
      return <circle key={i} cx={mix(from.x, DOT.x, e)} cy={mix(from.y, DOT.y, go * go) - arc} r={mix(28, DOT.r, go) * (glow ? 1 + .5 * glow * Math.cos((f - LANDS) * .7) : 1)} fill={GOLD} opacity={on} />;
    })}
  </Stage>;
}
function EndWords() {
  const f = useCurrentFrame(), type = { fontFamily: 'Manrope, sans-serif', fontWeight: 800, letterSpacing: '-0.045em', lineHeight: 1.2, color: PAPER };
  const up = (d: number) => ({ transform: `translateY(${(1 - springValue({ frame: f, delay: d, preset: 'snappy' })) * 120}%)`, display: 'inline-block', opacity: f > d ? 1 : 0 });
  const word = { ...type, position: 'absolute' as const, top: 362, fontSize: 200, lineHeight: 1.25, whiteSpace: 'nowrap' as const, overflow: 'hidden' };
  return <>
    <div style={{ ...type, position: 'absolute', left: 80, top: 610, fontSize: 132 }}><Line at={18} leave={86}>Same three names.</Line><Line at={42} leave={88} style={{ color: GOLD }}>Three different films.</Line></div>
    {f > 100 && <>
      <div style={{ ...word, right: 1920 - DOT.x + 26 }}><span style={up(106)}>Mot</span></div>
      <div style={{ ...word, left: DOT.x - 60, width: 120, textAlign: 'center' }}><span style={up(108)}>ı</span></div>
      <div style={{ ...word, left: DOT.x + 24 }}><span style={up(110)}>onRender</span></div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 650, textAlign: 'center', fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: 60, letterSpacing: '-0.025em', lineHeight: 1.3, color: PAPER }}><Line at={132}>Every film written for its subject.</Line></div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 790, textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontWeight: 500, fontSize: 40, lineHeight: 1.3, color: '#eaca7b' }}><Line at={147}>npx motionrender init my-film</Line></div>
    </>}
  </>;
}

const Film = ({ of }: { of: 'a' | 'b' | 'c' }) => { const f = useCurrentFrame(); return <Stage>{of === 'a' ? <Harbour f={f} id="a" /> : of === 'b' ? <Bakery f={f} id="b" /> : <Cycles f={f} id="c" />}</Stage>; };
export default function LaunchFilm() {
  return <AbsoluteFill>
    <Audio src="score.wav" />
    <Sequence name="The template" from={0} durationInFrames={180}><Template /><TemplateWords /></Sequence>
    <Sequence name="Harbour Light" from={180} durationInFrames={150}><Film of="a" /></Sequence>
    <Sequence name="Long Rise" from={330} durationInFrames={150}><Film of="b" /></Sequence>
    <Sequence name="Hill Street Cycles" from={480} durationInFrames={150}><Film of="c" /></Sequence>
    <Sequence name="MotionRender" from={630} durationInFrames={210}><Ending /><EndWords /></Sequence>
  </AbsoluteFill>;
}
