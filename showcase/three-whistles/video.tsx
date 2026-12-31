// Three whistles: "turn it off after three whistles", and then the phone buzzes. 22 seconds, 9:16, one kitchen, one take, in Hindi or Telugu
// (`--var lang=te`). The pressure cooker writes the count in its own steam.
// The voice is Sreekar from Maya 2 Native (Maya Research, Apache-2.0). The words on screen are what TinyASR heard in it (`mr ai transcribe assets/voice-hi.wav`),
// and the steam changes on its timings. The whistle, the simmer and the buzz were made with FFmpeg's own generators.
// Hindi needs a Devanagari font on the computer that renders it (Nirmala UI on Windows, or Noto Sans Devanagari); the Telugu one comes with MotionRender.
import { AbsoluteFill, Audio, blinkAt, Sequence, useCurrentFrame } from 'motionrender/react';
import hindi from './assets/voice-hi.captions.json';
import telugu from './assets/voice-te.captions.json';

const FPS = 30, W = 1080, H = 1920, END = 650;
export const config = { id: 'three-whistles', name: 'Three whistles', width: W, height: H, fps: FPS, durationInFrames: END, background: '#17665c', props: { lang: 'hi' }, motionBlur: { samples: 6, shutter: 180 }, export: { loudness: -14 } };

const WALL = '#17665c', GROUT = '#125348', NIGHT = '#221a2b', CLAY = '#8e2f1f', CLAYDARK = '#6d2116', CREAM = '#fff3df', GOLD = '#ffc33d', STEEL = '#cdd8da', SHADE = '#93a6ad', LIGHT = '#eff6f5', CHILLI = '#c3202f', SKIN = '#a9643f', SKINDARK = '#8a4c2d';

// ---- the clock: whistles, the phone, and the frame each spoken line starts on ----
const W1 = 138, W2 = 210, W3 = 348, WHISTLES = [W1, W2, W3], BUZZ = 268, PHONE = 278, DOWN = 392, BURN = 528, HANDOFF = 116;
const LINES = [0, 168, 242, 284, 400, 508];
// Pages of rows, as word counts, so a line breaks where the sentence does.
const films = {
  hi: { words: hindi.words, font: '"Noto Sans Devanagari", "Nirmala UI", sans-serif', size: 112, pages: [[[2, 3], [2, 3], [4]], [[2]], [[1]], [[1, 2]], [[2], [3, 2]], [[2, 2, 1]]] },
  te: { words: telugu.words, font: '"Noto Sans Telugu", sans-serif', size: 98, pages: [[[2, 1], [2, 1], [2]], [[2]], [[1]], [[2]], [[2], [2, 1]], [[1, 2, 2]]] },
};

const clamp = (v: number) => Math.min(1, Math.max(0, v)), mix = (a: number, b: number, p: number) => a + (b - a) * p;
const ease = (v: number) => { const p = clamp(v); return p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2; };
const out = (v: number) => 1 - (1 - clamp(v)) ** 3;
const spring = (t: number, speed = 0.42, calm = 6) => (t <= 0 ? 0 : 1 - Math.exp(-t / calm) * Math.cos(t * speed));
const rand = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
/** 1 while the cooker whistles, with a soft start and end. */
const blowing = (f: number) => Math.max(...WHISTLES.map(at => Math.min(clamp((f - at) / 3), clamp((at + 32 - f) / 8))));
/** How much pressure has built up: rises before each whistle. */
const pressure = (f: number) => Math.max(0, ...WHISTLES.map(at => (f < at ? clamp((f - at + 44) / 44) ** 2 : 0)));

// ---- steam that can write: the same puffs take the shape of each sign ----
type P = [number, number];
const COUNT = 40;
const along = (strokes: P[][]): P[] => {
  const parts = strokes.flatMap(s => (s.length === 1 ? [{ a: s[0]!, b: s[0]!, len: 60 }] : s.slice(1).map((b, i) => ({ a: s[i]!, b, len: Math.hypot(b[0] - s[i]![0], b[1] - s[i]![1]) }))));
  const total = parts.reduce((n, p) => n + p.len, 0);
  return Array.from({ length: COUNT }, (_, i) => { let d = (i / (COUNT - 1)) * total; for (const p of parts) { if (d <= p.len || p === parts.at(-1)) { const t = clamp(d / p.len); return [mix(p.a[0], p.b[0], t), mix(p.a[1], p.b[1], t)] as P; } d -= p.len; } return [0, 0] as P; });
};
const signs = {
  one: along([[[-78, -96], [8, -176], [8, 176]], [[-84, 176], [100, 176]]]),
  two: along([[[-108, -84], [-88, -146], [-30, -180], [40, -176], [92, -134], [98, -66], [62, 4], [-18, 88], [-108, 176], [116, 176]]]),
  three: along([[[-100, -136], [-40, -178], [40, -176], [92, -128], [84, -58], [30, -14], [-20, -4], [44, 8], [100, 60], [98, 128], [44, 176], [-36, 180], [-106, 138]]]),
  ask: along([[[-104, -92], [-84, -152], [-26, -188], [46, -182], [98, -132], [94, -62], [44, -8], [6, 34], [2, 78]], [[2, 178]]]),
  cloud: Array.from({ length: COUNT }, (_, i) => [(rand(i + 3) - 0.5) * 620, (rand(i + 60) - 0.5) * 250] as P),
};
type Stage = { at: number; sign: keyof typeof signs; gone?: number };
const VENT: P = [540, 566], SIGN: P = [540, 268];

function Steam({ f, stages, burnt }: { f: number; stages: Stage[]; burnt: number }) {
  const now = stages.filter(s => f >= s.at).at(-1);
  if (!now || (now.gone && f > now.gone + 34)) return null;
  const before = stages[stages.indexOf(now) - 1], morph = before && !before.gone;
  const puffs = Array.from({ length: COUNT }, (_, i) => {
    const wait = morph ? rand(i + 8) * 5 : (i / COUNT) * 17, t = f - now.at - wait;
    if (!morph && t <= 0) return null;
    const p = morph ? ease(t / 13) : out(t / 17), to = signs[now.sign][i]!, from: P = morph ? signs[before.sign][i]! : [VENT[0] - SIGN[0], VENT[1] - SIGN[1]];
    const leave = now.gone ? clamp((f - now.gone - rand(i) * 9) / 24) : 0, scale = 0.96;
    const r = (now.sign === 'cloud' ? 58 : mix(37, 45, rand(i + 20))) * (morph ? mix(before.sign === 'cloud' ? 58 : 41, 41, p) / 41 : 0.35 + 0.65 * p) * (1 - leave);
    const x = SIGN[0] + mix(from[0], to[0], p) * scale + Math.sin(f / 9 + i * 1.7) * 5 + leave * (rand(i + 5) - 0.5) * 260 + (morph ? 0 : Math.sin(p * Math.PI) * (rand(i + 31) - 0.5) * 130);
    const y = SIGN[1] + mix(from[1], to[1], p) * scale + Math.cos(f / 11 + i * 2.1) * 5 - leave * 230;
    return r < 1 ? null : { i, x, y, r };
  }).filter(p => p !== null);
  const tone = (a: string, b: string) => `color-mix(in srgb, ${b} ${Math.round(burnt * 100)}%, ${a})`;
  return <g>
    <g fill={tone('#b9d2c9', '#2b2033')}>{puffs.map(p => <circle key={p.i} cx={p.x + 7} cy={p.y + 13} r={p.r} />)}</g>
    <g fill={tone(CREAM, '#ab9a9c')}>{puffs.map(p => <circle key={p.i} cx={p.x} cy={p.y} r={p.r} />)}</g>
  </g>;
}

// ---- the cooker ----
function Cooker({ f }: { f: number }) {
  const blow = blowing(f), push = pressure(f), s = f / FPS;
  const shake = Math.sin(f * 2.3) * (push * 5 + blow * 5), lift = blow * 46 + push * 6 * Math.abs(Math.sin(f * 1.9));
  const squash = blow * 0.035 + push * 0.02;
  const hidden = f >= PHONE + 8 && f < DOWN + 8, asked = f >= LINES[4]! + 30 && f < LINES[5]! - 8, last = f >= LINES[5]!;
  const glance = hidden ? -1 : f < HANDOFF + 6 ? 0.8 * ease((f - 8) / 8) : asked ? Math.sin((f - LINES[4]!) / 9) > 0 ? 0.95 : -0.95 : 0;
  const up = hidden ? 0.2 : f < HANDOFF + 6 ? -0.7 * ease((f - 8) / 8) : (f > W1 + 22 && f < W2 - 14) || (f > W2 + 22 && f < BUZZ) ? -0.95 : last && f < 590 ? -0.95 : f >= BUZZ && f < PHONE + 8 ? 0.9 : asked ? 0.1 : 0;
  const blink = blow > 0.3 ? 2 : blinkAt(s, [1.7, 4.4, 9.1, 11.3, 14.4, 18.7, 21.6, 22.3]);
  const cross = hidden ? 1 : last ? 0.2 : asked ? -0.8 : 0;
  return <g transform={`translate(${540 + shake} 1046)`}>
    {/* flame */}
    {Array.from({ length: 9 }, (_, i) => { const h = 34 + 12 * Math.sin(f * 0.9 + i * 2.2) + 8 * Math.sin(f * 0.53 + i), x = (i - 4) * 46; return <path key={i} d={`M${x - 17} 18 Q${x - 19} ${-h * 0.35} ${x} ${-h} Q${x + 19} ${-h * 0.35} ${x + 17} 18 Z`} fill={i % 2 ? '#79d2ff' : '#3a9be8'} />; })}
    <g transform={`scale(${1 + squash} ${1 - squash})`}>
      {/* the long handle and the small one */}
      <path d="M206 -372 L470 -388 Q500 -388 500 -360 Q500 -334 470 -334 L206 -322 Z" fill={NIGHT} /><path d="M232 -362 L462 -376" stroke="#4d4058" strokeWidth={9} strokeLinecap="round" />
      <path d="M-206 -352 H-276 Q-298 -352 -298 -330 Q-298 -308 -276 -308 H-206 Z" fill={NIGHT} />
      {/* pot */}
      <path d="M-222 -330 H222 V-62 Q222 -8 168 -8 H-168 Q-222 -8 -222 -62 Z" fill={SHADE} />
      <path d="M-222 -330 H150 Q166 -170 118 -8 H-168 Q-222 -8 -222 -62 Z" fill={STEEL} />
      <path d="M-184 -290 Q-196 -160 -172 -66" fill="none" stroke={LIGHT} strokeWidth={20} strokeLinecap="round" />
      {/* lid */}
      <path d="M-206 -352 Q-190 -442 0 -446 Q190 -442 206 -352 Z" fill={SHADE} /><path d="M-206 -352 Q-190 -442 0 -446 Q104 -444 140 -352 Z" fill={LIGHT} />
      <rect x={-240} y={-364} width={480} height={42} rx={21} fill={STEEL} /><rect x={-240} y={-338} width={480} height={16} rx={8} fill={SHADE} />
      {/* the weight that whistles */}
      <rect x={-9} y={-486} width={18} height={50} fill={SHADE} />
      <g transform={`translate(${Math.sin(f * 2.9) * 7 * blow} ${-lift}) rotate(${Math.sin(f * 2.1) * (9 * blow + 5 * push)} 0 -466)`}><rect x={-34} y={-520} width={68} height={56} rx={13} fill={NIGHT} /><rect x={-22} y={-538} width={44} height={24} rx={9} fill={CHILLI} /></g>
      {/* face */}
      <g transform="translate(0 -196)">
        {[-1, 1].map(side => <g key={side} transform={`translate(${side * 82} -16)`}>
          {blink === 2 ? <path d={blow > 0.3 ? `M${-side * -30} -20 L${-side * 26} 0 L${side * 30} 20` : 'M-34 4 Q0 20 34 4'} fill="none" stroke={NIGHT} strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" />
            : <g><ellipse rx={43} ry={blink === 1 ? 24 : 49} fill="#fffdf7" /><circle cx={glance * 19} cy={up * 21} r={blink === 1 ? 17 : 21} fill={NIGHT} /><circle cx={glance * 19 - 7} cy={up * 21 - 8} r={6} fill="#fffdf7" /></g>}
          <path d={`M${-side * 40} ${-64 + 20 * Math.max(0, cross) + 8 * Math.min(0, cross)} Q0 ${-80 + 10 * cross} ${side * 38} ${-70 - 9 * cross}`} fill="none" stroke={NIGHT} strokeWidth={13} strokeLinecap="round" />
        </g>)}
        <ellipse cx={-150} cy={52} rx={30} ry={19} fill="#f08f7d" opacity={0.35 + 0.65 * Math.max(push, blow)} /><ellipse cx={150} cy={52} rx={30} ry={19} fill="#f08f7d" opacity={0.35 + 0.65 * Math.max(push, blow)} />
        {blow > 0.2 || (asked && f > LINES[4]! + 44) ? <ellipse cy={68} rx={blow > 0.2 ? 27 : 15} ry={blow > 0.2 ? 30 : 17} fill={NIGHT} />
          : <path d={hidden || last ? 'M-30 70 H30' : `M-38 58 Q0 ${88 - push * 34} 38 58`} fill="none" stroke={NIGHT} strokeWidth={12} strokeLinecap="round" />}
      </g>
    </g>
  </g>;
}

/** Steam rushing out around the weight, and after the third whistle nobody counted, smoke. */
function Jet({ f }: { f: number }) {
  const smoke = f >= BURN;
  return <g>{Array.from({ length: 26 }, (_, i) => {
    const cycle = smoke ? 46 : 13, t = (f + i * (cycle / 26) * 3.7) % cycle, born = f - t, on = smoke ? born >= BURN : blowing(born) > 0.5;
    if (!on) return null;
    const p = t / cycle, side = i % 2 ? 1 : -1;
    return smoke ? <circle key={i} cx={540 + side * (208 + 90 * p + rand(i) * 40)} cy={694 - 190 * p - rand(i + 4) * 30} r={(13 + 40 * p) * (1 - p ** 3)} fill="#3a2f42" opacity={0.85 * (1 - p)} />
      : <circle key={i} cx={540 + side * (26 + (90 + rand(i) * 130) * out(p))} cy={560 - (30 + rand(i + 7) * 130) * p} r={(14 + 34 * p) * (1 - p ** 2)} fill={CREAM} opacity={0.95 - 0.5 * p} />;
  })}</g>;
}

/** Mother's hand: three. */
function Hand({ f }: { f: number }) {
  const p = spring(f + 9, 0.32, 5) * (1 - ease((f - HANDOFF) / 14)), nod = Math.sin(clamp((f - 44) / 34) * Math.PI * 4) * 5;
  if (f > HANDOFF + 16) return null;
  return <g transform={`translate(${mix(640, 0, p)} 0) rotate(${nod} 1080 760)`}>
    <path d="M850 540 L1000 626" stroke={SKIN} strokeWidth={96} strokeLinecap="round" /><path d="M1016 556 L962 652 L1140 790 V590 Z" fill={CHILLI} /><path d="M1016 556 L962 652" stroke={GOLD} strokeWidth={20} strokeLinecap="round" />
    {[0, 1, 2].map(i => <path key={i} d={`M${928 + i * 21} ${528 + i * 12} Q${922 + i * 21} ${592 + i * 12} ${874 + i * 21} ${622 + i * 12}`} fill="none" stroke={i === 1 ? '#2fa38c' : GOLD} strokeWidth={14} strokeLinecap="round" />)}
    <g stroke={SKIN} strokeLinecap="round" fill="none"><path d="M786 456 L712 246" strokeWidth={47} /><path d="M822 432 L796 204" strokeWidth={49} /><path d="M862 432 L884 232" strokeWidth={46} /></g>
    <path d="M746 470 Q760 408 830 410 Q900 412 904 482 Q904 560 850 600 Q770 590 746 470 Z" fill={SKIN} />
    <path d="M752 500 Q806 470 866 520" fill="none" stroke={SKIN} strokeWidth={48} strokeLinecap="round" /><path d="M764 532 Q812 502 862 546" fill="none" stroke={SKINDARK} strokeWidth={8} strokeLinecap="round" />
    <g fill="#e8545b"><ellipse cx={708} cy={234} rx={13} ry={19} transform="rotate(-18 708 234)" /><ellipse cx={795} cy={194} rx={14} ry={20} transform="rotate(-6 795 194)" /><ellipse cx={885} cy={222} rx={13} ry={19} transform="rotate(7 885 222)" /></g>
  </g>;
}

/** The phone: a last-over six, of all the numbers. */
function Phone({ f }: { f: number }) {
  if (f < PHONE || f > DOWN + 16) return null;
  const y = 1500 * (1 - spring(f - PHONE, 0.2, 5)) + 1700 * ease((f - DOWN) / 14), hit = f - PHONE - 34, swing = ease((hit + 5) / 9), fly = clamp(hit / 26);
  return <g transform={`translate(304 ${1010 + y}) rotate(-5)`}>
    <rect x={-262} y={-520} width={524} height={1060} rx={62} fill={NIGHT} /><rect x={-262} y={-520} width={524} height={1060} rx={62} fill="none" stroke="#5a4a66" strokeWidth={6} />
    <clipPath id="screen"><rect x={-238} y={-494} width={476} height={1008} rx={42} /></clipPath>
    <g clipPath="url(#screen)">
      <rect x={-238} y={-494} width={476} height={1008} fill="#1f3f8f" /><path d="M-238 -180 Q0 -230 238 -180 V514 H-238 Z" fill="#3f9b46" /><path d="M-70 -196 H70 L150 514 H-150 Z" fill="#d9b779" />
      {Array.from({ length: 44 }, (_, i) => <circle key={i} cx={-226 + (i % 11) * 45} cy={-268 + Math.floor(i / 11) * 21 - (hit > 0 ? Math.abs(Math.sin(f * 0.5 + i)) * 16 : 0)} r={12} fill={[GOLD, CREAM, '#ff7b5c', '#7fd0ff'][Math.floor(rand(i) * 4)]} />)}
      <g transform="translate(10 60)">
        <path d="M-22 60 L-44 168 M24 60 L52 168" stroke={CREAM} strokeWidth={30} strokeLinecap="round" /><rect x={-46} y={-66} width={92} height={136} rx={34} fill="#2c7be5" /><circle cy={-104} r={36} fill={SKIN} /><path d="M-40 -108 A40 40 0 0 1 40 -108 L62 -102 H-40 Z" fill="#123a86" />
        <g transform={`translate(24 -28) rotate(${mix(118, -128, swing)})`}><path d="M0 0 V46" stroke={SKIN} strokeWidth={22} strokeLinecap="round" /><rect x={-9} y={40} width={18} height={44} fill={NIGHT} /><rect x={-19} y={78} width={38} height={132} rx={12} fill="#f0d29a" /></g>
      </g>
      {hit > 6 && <text y={-296} textAnchor="middle" fontFamily="Archivo, sans-serif" fontWeight={900} fontSize={240 * spring(hit - 6, 0.5, 5)} fill={GOLD}>6!</text>}
      <circle cx={hit < 0 ? mix(-60, 80, clamp((hit + 20) / 20)) : mix(80, -150, fly)} cy={hit < 0 ? mix(-190, 70, clamp((hit + 20) / 20)) : mix(70, -640, out(fly))} r={hit < 0 ? 12 : 12 + 46 * fly} fill={CHILLI} />
      <path d="M-238 210 H238 V514 H-238 Z" fill={NIGHT} opacity={0.82} />
    </g>
  </g>;
}

function Kitchen({ f }: { f: number }) {
  const ring = WHISTLES.reduce((n, at) => n + (f > at ? Math.exp(-(f - at) / 26) * Math.sin((f - at) * 0.36) : 0), 0);
  return <g>
    <rect x={-300} y={-300} width={W + 600} height={1500} fill={WALL} />
    <g stroke={GROUT} strokeWidth={7}>{Array.from({ length: 11 }, (_, i) => <path key={i} d={`M-300 ${-270 + i * 135} H${W + 300}`} />)}{Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${-270 + i * 135} -300 V1130`} />)}</g>
    <path d="M-300 -300 H330 L820 1130 H20 Z" fill="#fff3df" opacity={0.09} />
    {/* spices */}
    <rect x={-300} y={496} width={566} height={26} rx={6} fill="#7a3b1e" /><path d="M196 522 V572 L150 522 Z" fill="#5e2b14" />
    {([[52, CHILLI], [160, GOLD], [-56, '#7d9a3a']] as const).map(([x, colour]) => <g key={x} transform={`translate(${x} 496)`}><rect x={-44} y={-126} width={88} height={126} rx={16} fill="#dfeae6" opacity={0.55} /><path d="M-36 -80 Q0 -92 36 -78 V-18 Q36 -8 26 -8 H-26 Q-36 -8 -36 -18 Z" fill={colour} /><rect x={-40} y={-150} width={80} height={30} rx={8} fill={NIGHT} /></g>)}
    {/* ladles that swing with every whistle */}
    <path d="M846 96 H1500" stroke={NIGHT} strokeWidth={15} strokeLinecap="round" />
    {[912, 1010].map((x, i) => <g key={x} transform={`translate(${x} 100) rotate(${ring * (i ? -9 : 11)})`}><path d="M0 0 V218" stroke={SHADE} strokeWidth={13} strokeLinecap="round" />{i ? <rect x={-34} y={206} width={68} height={92} rx={14} fill={STEEL} /> : <path d="M-44 214 H44 Q44 276 0 276 Q-44 276 -44 214 Z" fill={STEEL} />}</g>)}
    {/* stove and counter */}
    <rect x={214} y={1072} width={652} height={64} rx={16} fill={NIGHT} /><rect x={330} y={1050} width={420} height={26} rx={10} fill="#463a50" />
    <circle cx={300} cy={1104} r={18} fill={STEEL} /><path d="M300 1104 V1090" stroke={CHILLI} strokeWidth={7} strokeLinecap="round" /><circle cx={780} cy={1104} r={18} fill={STEEL} /><path d="M780 1104 L790 1094" stroke={CHILLI} strokeWidth={7} strokeLinecap="round" />
    <rect x={-300} y={1134} width={W + 600} height={62} fill="#efe0c8" /><rect x={-300} y={1180} width={W + 600} height={20} fill="#c8b394" />
    <rect x={-300} y={1200} width={W + 600} height={1100} fill={CLAY} /><rect x={-300} y={1200} width={W + 600} height={26} fill={CLAYDARK} opacity={0.6} />
    <path d="M540 1640 V2300 M-300 1640 H1400" stroke={CLAYDARK} strokeWidth={10} /><circle cx={478} cy={1744} r={21} fill={GOLD} /><circle cx={602} cy={1744} r={21} fill={GOLD} />
  </g>;
}

function Words({ f, film }: { f: number; film: (typeof films)['hi'] }) {
  const at = (start: number) => Math.round(start * FPS);
  let index = 0;
  const pages = film.pages.flatMap((line, l) => line.map((rows, i) => { const from = index; index += rows.reduce((n, c) => n + c, 0); return { rows, from, start: i ? at(film.words[from]!.start) - 1 : Math.max(LINES[l]!, at(film.words[from]!.start) - 3) }; }));
  const page = pages.filter(p => f >= p.start).at(-1);
  // A whistle, or the phone coming and going, wipes the last line.
  if (!page || [W1, W2, PHONE, DOWN].some(clear => page.start < clear && f >= clear)) return null;
  let word = page.from;
  return <div style={{ position: 'absolute', left: 60, top: 1208, width: 960, height: 360, display: 'flex', flexDirection: 'column', justifyContent: 'center', fontFamily: film.font, fontWeight: 800, fontSize: film.size * (page.rows.length > 2 ? 0.88 : 1), lineHeight: 1.24, color: CREAM, textAlign: 'center' }}>
    {page.rows.map(count => <div key={word} style={{ whiteSpace: 'nowrap' }}>{Array.from({ length: count }, () => { const w = film.words[word]!, i = word++, t = f - at(w.start) + 2, next = film.words[i + 1], live = t >= 0 && (!next || f < at(next.start) - 2);
      return <span key={i} style={{ display: 'inline-block', margin: '0 0.13em', opacity: t >= 0 ? 1 : 0, color: live ? GOLD : CREAM, transform: `translateY(${(1 - out((t + 1) / 6)) * 34}px)` }}>{w.text.replace(/[.,'"]+$/, '')}</span>; })}</div>)}
  </div>;
}

export default function ThreeWhistles({ lang }: { lang: string }) {
  const f = useCurrentFrame(), film = lang === 'te' ? films.te : films.hi;
  // The question is the fourth word of the fifth line ("second?") and its last ("third?"), wherever the voice says them.
  const fifth = film.pages.slice(0, 4).flat(2).reduce((n, c) => n + c, 0), sixth = fifth + film.pages[4]!.flat().reduce((n, c) => n + c, 0);
  const second = Math.round(film.words[fifth + 3]!.start * FPS), third = Math.round(film.words[sixth - 1]!.start * FPS);
  const stages: Stage[] = [{ at: W1 + 3, sign: 'one', gone: W2 - 10 }, { at: W2 + 3, sign: 'two', gone: PHONE + 4 }, { at: W3 + 3, sign: 'cloud' }, { at: second - 8, sign: 'two' }, { at: third - 8, sign: 'three' }, { at: third + 24, sign: 'ask' }];
  const zoom = Math.exp(mix(Math.log(1.2), 0, ease(f / 46)) + 0.025 * ease((f - third - 20) / 120)), cy = f < 60 ? 240 : 900;
  const jolt = blowing(f) * Math.sin(f * 2.7) * 4, buzz = f >= BUZZ && f < BUZZ + 18 ? Math.sin(f * 2.6) * 7 : 0;
  return <AbsoluteFill style={{ background: CLAY }}>
    <Audio src={`assets/voice-${lang === 'te' ? 'te' : 'hi'}.wav`} />
    <Audio src="sfx:bed-calm" volume={0.08} />
    <Audio src="assets/simmer.wav" volume={0.5} />
    {[W1, W2].map(at => <Sequence key={at} from={at} durationInFrames={36}><Audio src="assets/whistle.wav" volume={0.5} /></Sequence>)}
    <Sequence from={W3} durationInFrames={36}><Audio src="assets/whistle-far.wav" volume={0.42} /></Sequence>
    <Sequence from={BUZZ} durationInFrames={18}><Audio src="assets/buzz.wav" volume={0.5} /></Sequence>
    {([[PHONE, 'whoosh', 0.35], [PHONE + 34, 'pop', 0.6], [DOWN, 'whoosh', 0.35], [second - 8, 'tick', 0.35], [third - 8, 'tick', 0.35], [third + 26, 'pop', 0.45]] as const).map(([at, sound, volume]) => <Sequence key={`${sound}${at}`} from={at} durationInFrames={24}><Audio src={`sfx:${sound}`} volume={volume} /></Sequence>)}
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute', left: 0, top: 0 }}>
      <g transform={`translate(${540 + buzz} ${cy + jolt}) scale(${zoom}) translate(-540 ${-cy})`}>
        <Kitchen f={f} />
        <Steam f={f} stages={stages} burnt={ease((f - BURN) / 50)} />
        <Jet f={f} />
        <Cooker f={f} />
        <Hand f={f} />
      </g>
      <Phone f={f} />
    </svg>
    <Words f={f} film={film} />
  </AbsoluteFill>;
}
