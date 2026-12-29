// Same overalls: MotionRender's stagehand changes the set. 11 seconds. Bo hauls on a rope, the painted cloth flies up, and another world stands behind it.
// Bo is drawn in bo.tsx (four poses) and cut out with `mr character drawings --name bo`. The lines are from
//   mr voice "…" --voice en-GB-SoniaNeural --output assets/lineN.wav --fps 24
import { AbsoluteFill, Audio, blinkAt, Character, characterAssets, mouthAt, Sequence, settle, springValue, useCurrentFrame } from 'motionrender/react';
import bo from './bo.json';
import l1 from './assets/line1.wav.words.json';
import l2 from './assets/line2.wav.words.json';
import l3 from './assets/line3.wav.words.json';
import l4 from './assets/line4.wav.words.json';

const FPS = 24;
export const config = { id: 'stagehand', name: 'Same overalls', width: 1920, height: 1080, fps: FPS, durationInFrames: 264, background: '#2c2228', motionBlur: { samples: 6, shutter: 180 }, export: { loudness: -16 }, assets: characterAssets(bo) };

const lines = [{ at: 6, words: l1 }, { at: 74, words: l2 }, { at: 118, words: l3 }, { at: 168, words: l4 }];
const said = (line: number, word: string) => { const { at, words } = lines[line - 1]!; return at + Math.round(words.find(w => w.text.toLowerCase() === word)!.start * FPS); };
const PULLS = [63, 107, 151], SHRUG = said(4, 'same') - 3;
const clamp = (v: number) => Math.min(1, Math.max(0, v)), rand = (n: number) => { const v = Math.sin(n * 91.7 + 3.1) * 43758.5453; return v - Math.floor(v); };

/** What Bo is doing: a reach up the rope, a haul that lasts nine frames, then back to talking. */
function poseAt(f: number) { if (f >= SHRUG) return 'shrug'; for (const pull of PULLS) { if (f >= pull - 9 && f < pull) return 'reach'; if (f >= pull && f < pull + 9) return 'pull'; } return 'talk'; }
/** How far up a cloth is once its rope is hauled: a jerk, then away. */
const lift = (f: number, pull: number) => { const t = Math.max(0, f - pull); return t * 12 + t * t * 7.4; };

function Word({ at, children, ...rest }: { at: number; children: string } & React.SVGProps<SVGTextElement>) {
  const f = useCurrentFrame(); if (f < at) return null;
  return <text {...rest} opacity={clamp((f - at + 1) / 2)}>{children}</text>;
}
/** A painted cloth on a wooden batten. */
function Cloth({ pull, children }: { pull: number; children: React.ReactNode }) {
  const f = useCurrentFrame(), up = lift(f, pull); if (up > 1300) return null;
  const sway = f > pull ? Math.sin((f - pull) * 0.9) * 0.5 : 0;
  return <g transform={`translate(0 ${-up}) rotate(${sway} 960 0)`}>
    <rect x={-40} y={0} width={2000} height={934} fill="#000" opacity={0.22} transform="translate(0 16)" />
    <svg x={-20} y={-20} width={1960} height={944} viewBox="-20 -20 1960 944">{children}</svg>
    <rect x={-40} y={910} width={2000} height={24} rx={12} fill="#d9b27c" /><rect x={-40} y={926} width={2000} height={8} rx={4} fill="#a87b49" />
  </g>;
}

function Desert() {
  const serif = { fontFamily: 'Fraunces, serif', fontWeight: 800, fontSize: 140, letterSpacing: -4, fill: '#7a2718' };
  return <Cloth pull={PULLS[0]!}>
    <rect x={-20} y={-20} width={1960} height={944} fill="#f7d38b" /><circle cx={1370} cy={500} r={330} fill="#f08a4b" /><circle cx={1370} cy={500} r={245} fill="#f5a35f" />
    <path d="M-20 700 Q300 560 640 690 T1300 640 T1940 700 V940 H-20 Z" fill="#dd6a3c" /><path d="M-20 800 Q420 690 900 800 T1940 770 V940 H-20 Z" fill="#b8472c" />
    {[[180, 760, 1], [1770, 752, 0.95]].map(([x, y, s]) => <g key={x} transform={`translate(${x} ${y}) scale(${s})`} fill="none" stroke="#2f6b4f" strokeWidth={44} strokeLinecap="round" strokeLinejoin="round"><path d="M0 60 V-120 M0 -10 H-70 V-70 M0 -40 H66 V-104" /></g>)}
    <Word at={said(1, 'every')} x={150} y={200} {...serif}>Every</Word><Word at={said(1, 'film')} x={518} y={200} {...serif}>film</Word><Word at={said(1, 'gets')} x={150} y={384} {...serif}>gets its</Word><Word at={said(1, 'own')} x={150} y={568} {...serif}>own</Word><Word at={said(1, 'set')} x={432} y={568} {...serif}>set.</Word>
  </Cloth>;
}
function Sea() {
  const f = useCurrentFrame(), wave = (y: number, w: number, shift: number) => `M${-120 + shift} ${y} ${Array.from({ length: Math.ceil(2200 / w) }, () => `q${w / 2} ${-w * 0.42} ${w} 0`).join(' ')} V960 H-120 Z`;
  return <Cloth pull={PULLS[1]!}>
    <rect x={-20} y={-20} width={1960} height={944} fill="#10264f" />{Array.from({ length: 60 }, (_, i) => rand(i) * 1920 < 1130 && rand(i + 50) * 520 < 460 ? null : <circle key={i} cx={rand(i) * 1920} cy={rand(i + 50) * 520} r={2.5 + rand(i + 90) * 4} fill="#f3e7c3" />)}
    <circle cx={1738} cy={210} r={92} fill="#f3e7c3" /><circle cx={1772} cy={188} r={82} fill="#10264f" />
    <path d={wave(700, 190, Math.sin(f / 9) * 22)} fill="#1c5a86" /><g transform={`translate(${620 + Math.sin(f / 11) * 10} ${694 + Math.sin(f / 7) * 7}) rotate(${Math.sin(f / 8) * 3})`}><path d="M-120 0 H120 L84 62 H-84 Z" fill="#e4553c" /><path d="M-6 -10 V-190 L104 -26 Z" fill="#f3e7c3" /><path d="M-18 -26 V-150 L-92 -26 Z" fill="#f0c25a" /></g>
    <path d={wave(790, 230, -Math.sin(f / 10) * 26)} fill="#2a83a8" /><path d={wave(870, 170, Math.sin(f / 8) * 20)} fill="#5bb5c0" />
    <Word at={said(2, 'new')} x={140} y={400} fontFamily="Instrument Serif, serif" fontSize={340} letterSpacing={-8} fill="#f3e7c3">New</Word><Word at={said(2, 'one')} x={692} y={400} fontFamily="Instrument Serif, serif" fontSize={340} letterSpacing={-8} fill="#f3e7c3">one.</Word>
  </Cloth>;
}
function Jungle() {
  const f = useCurrentFrame(), leaf = (x: number, y: number, turn: number, size: number, fill: string, i: number) => <g key={i} transform={`translate(${x} ${y}) rotate(${turn + Math.sin(f / 14 + i) * 2}) scale(${size})`}><path d="M0 0 C-120 -120 -110 -330 0 -470 C110 -330 120 -120 0 0 Z" fill={fill} /><path d="M0 -10 V-430 M0 -130 L-62 -200 M0 -130 L62 -200 M0 -240 L-58 -306 M0 -240 L58 -306" stroke="#f7b6bd" strokeWidth={9} strokeLinecap="round" fill="none" /></g>;
  return <Cloth pull={PULLS[2]!}>
    <rect x={-20} y={-20} width={1960} height={944} fill="#f7b6bd" />
    {([[60, 960, 18, 1.25, '#12694c'], [330, 980, -14, 0.92, '#1f8a5b'], [620, 990, 12, 0.72, '#0d4f3c'], [1880, 960, -20, 1.3, '#12694c'], [1640, 990, 10, 0.95, '#1f8a5b'], [1960, -40, 214, 1, '#0d4f3c'], [1560, -60, 168, 0.62, '#1f8a5b']] as const).map(([x, y, turn, size, fill], i) => leaf(x, y, turn, size, fill, i))}
    <Word at={said(3, 'and')} x={140} y={230} fontFamily="Syne, sans-serif" fontWeight={800} fontSize={160} letterSpacing={-6} fill="#8c1d4a">And</Word><Word at={said(3, 'another')} x={140} y={430} fontFamily="Syne, sans-serif" fontWeight={800} fontSize={160} letterSpacing={-6} fill="#8c1d4a">another.</Word>
  </Cloth>;
}
function Bare() {
  const f = useCurrentFrame(), swing = Math.sin(f / 13) * 3.5, type = { fontFamily: 'Archivo, sans-serif', fontWeight: 800, letterSpacing: -5, fill: '#fbf3e2' };
  return <g>
    <rect width={1920} height={940} fill="#4a3039" />
    {Array.from({ length: 13 }, (_, row) => Array.from({ length: 12 }, (_, i) => rand(row * 13 + i) > 0.45 ? <rect key={`${row}-${i}`} x={i * 176 - (row % 2) * 88} y={row * 72 + 5} width={166} height={62} rx={5} fill={rand(row + i * 7) > 0.5 ? '#553842' : '#523540'} /> : null))}
    <g stroke="#7a5a50" strokeWidth={18} strokeLinecap="round"><path d="M1690 930 L1764 330 M1836 930 L1868 330" />{[0, 1, 2, 3, 4, 5].map(i => <path key={i} d={`M${1704 + i * 11} ${830 - i * 88} H${1842 + i * 4}`} />)}</g>
    <g transform={`rotate(${swing} 1010 -40)`}><path d="M1010 -40 V120" stroke="#1d1518" strokeWidth={8} /><path d="M986 118 H1034 L1028 150 H992 Z" fill="#1d1518" /><circle cx={1010} cy={176} r={34} fill="#ffe7a3" /></g>
    <Word at={said(4, 'and')} x={140} y={240} {...type} fontSize={110} opacity={1}>And me?</Word>
    <Word at={said(4, 'same')} x={134} y={450} {...type} fontSize={200}>Same</Word><Word at={said(4, 'overalls')} x={134} y={640} {...type} fontSize={200} >overalls.</Word>
  </g>;
}

const SIZE = 0.68, LEFT = 960, TOP = 58, ROPE = LEFT + 1001 * SIZE;
export default function SameOveralls() {
  const f = useCurrentFrame(), pose = poseAt(f), line = [...lines].reverse().find(({ at }) => f >= at), since = Math.min(...[...PULLS, ...PULLS.map(p => p + 9), SHRUG].map(at => (f >= at ? f - at : 999)));
  const hauled = PULLS.reduce((sum, pull) => sum + clamp(springValue({ frame: f, delay: pull - 1, preset: 'snappy' })) * 477, 0), bare = f >= PULLS[2]!, swing = settle(since / FPS);
  return <AbsoluteFill>
    {lines.map(({ at }, i) => <Sequence key={at} from={at}><Audio src={`assets/line${i + 1}.wav`} /></Sequence>)}
    <Audio src="sfx:bed-calm" volume={0.1} />
    {PULLS.map(pull => <Sequence key={pull} from={pull} durationInFrames={20}><Audio src="sfx:whoosh" volume={0.5} /></Sequence>)}
    {PULLS.map(pull => <Sequence key={pull} from={pull} durationInFrames={20}><Audio src="sfx:thump" volume={0.3} /></Sequence>)}
    <Sequence from={said(4, 'overalls')} durationInFrames={40}><Audio src="sfx:ding" volume={0.22} /></Sequence>
    <svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{ position: 'absolute', left: 0, top: 0 }}>
      <defs><radialGradient id="pool"><stop offset="0" stopColor="#ffe7a3" stopOpacity={0.5} /><stop offset="1" stopColor="#ffe7a3" stopOpacity={0} /></radialGradient></defs>
      <Bare />{bare && <ellipse cx={1370} cy={520} rx={520} ry={600} fill="url(#pool)" />}<Jungle /><Sea /><Desert />
      {/* the boards */}
      <rect y={930} width={1920} height={150} fill="#c08a55" />{[0, 1, 2, 3].map(i => <rect key={i} y={930 + i * 38} width={1920} height={4} fill="#9a693c" />)}{Array.from({ length: 14 }, (_, i) => <rect key={i} x={(i * 337 + (i % 4) * 90) % 1920} y={934 + (i % 4) * 38} width={5} height={34} fill="#9a693c" />)}
      <ellipse cx={LEFT + 612 * SIZE} cy={984} rx={190} ry={17} fill="#5d3a22" opacity={0.45} />
      {/* the rope: the marks on it show it running */}
      <path d={`M${ROPE} -20 V986`} stroke="#e8d2a4" strokeWidth={15} /><path d={`M${ROPE} -20 V986`} stroke="#a98650" strokeWidth={15} strokeDasharray="9 25" strokeDashoffset={-hauled} />
      {/* the curtains */}
      {[0, 1].map(side => <g key={side} transform={side ? 'translate(1920 0) scale(-1 1)' : undefined}><path d="M-10 -10 H88 Q66 300 80 620 Q86 820 62 1000 H-10 Z" fill="#8f2032" /><path d="M20 -10 Q12 480 22 1000 M54 -10 Q40 460 46 1000" stroke="#6d1526" strokeWidth={9} fill="none" /></g>)}
    </svg>
    <Character sheet={bo} pose={pose} mouth={line ? mouthAt(line.words, (f - line.at) / FPS) : 'rest'} blink={blinkAt(f / FPS, [1.2, 3.75, 5.7, 7.6, 9.75])} mouthTilt={pose === 'shrug' ? 8 : pose === 'reach' ? 2 : -3} height={1400 * SIZE}
      style={{ position: 'absolute', left: LEFT, top: TOP, transformOrigin: `${610 * SIZE}px ${1356 * SIZE}px`, transform: `scale(${1 - swing * 0.012}, ${1 + swing * 0.02})` }} />
  </AbsoluteFill>;
}
