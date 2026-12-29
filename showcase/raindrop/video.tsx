// Not a teardrop: a raindrop who is tired of being drawn wrong. 20 seconds, 9:16, one fall in one take, from the cloud to the pavement.
// The facts are the US Geological Survey's (usgs.gov/water-science-school/science/are-raindrops-shaped-teardrops): a drop under 1 mm in radius is a ball, a bigger one is
// flattened by the air into the shape of a hamburger bun, and the biggest spread like a parachute and break up.
// Voice: seven lines from `mr voice "…" --voice en-GB-RyanNeural --rate 4`. Every move is placed on a spoken word.
import { AbsoluteFill, Audio, blinkAt, Captions, mouthAt, Sequence, useCurrentFrame, type MouthShape } from 'motionrender/react';
import l1 from './assets/line1.wav.words.json';
import l2 from './assets/line2.wav.words.json';
import l3 from './assets/line3.wav.words.json';
import l4 from './assets/line4.wav.words.json';
import l5 from './assets/line5.wav.words.json';
import l6 from './assets/line6.wav.words.json';
import l7 from './assets/line7.wav.words.json';

const FPS = 30, W = 1080, H = 1920;
export const config = { id: 'raindrop', name: 'Not a teardrop', width: W, height: H, fps: FPS, durationInFrames: 654, background: '#f7d9cf', motionBlur: { samples: 6, shutter: 180 }, export: { loudness: -14 } };

const INK = '#2b1030', BLUE = '#2546c7', DEEP = '#1a31a0', CREAM = '#fff4e6', WINE = '#5f1a36', CORAL = '#ff6f59', GOLD = '#ffc531';
// `rows`: how many words are on screen together, so a caption breaks where the sentence does.
const lines = [{ at: 10, words: l1, rows: [6] }, { at: 72, words: l2, rows: [6] }, { at: 126, words: l3, rows: [3, 3] }, { at: 196, words: l4, rows: [3, 6, 4] }, { at: 344, words: l5, rows: [2, 5] }, { at: 424, words: l6, rows: [2, 3] }, { at: 544, words: l7, rows: [3] }];
/** The frame a word is said on. */
const said = (line: number, word: string) => { const { at, words } = lines[line - 1]!; return at + Math.round(words.find(w => w.text.toLowerCase() === word)!.start * FPS); };
const HAT = said(2, 'never'), SMALL = said(3, 'small'), GROW = said(4, 'grow'), FLAT = said(4, 'flat'), BURGER = said(4, 'burger'), BIGGER = said(5, 'bigger'), BREAK = said(5, 'pieces'), DRAW = said(6, 'draw'), SPLAT = 518, CHALK = 574;

const clamp = (v: number) => Math.min(1, Math.max(0, v)), mix = (a: number, b: number, p: number) => a + (b - a) * p;
const ease = (v: number) => { const p = clamp(v); return p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2; };
/** Arrives fast, goes a little past and settles, like something made of water. */
const wobble = (t: number, speed = 0.34) => (t <= 0 ? 0 : 1 - Math.exp(-t / 5) * Math.cos(t * speed));
const rand = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

// ---- his shape: half width, height above and below the middle, how flat the underside is, how far it is pushed in ----
type Body = { a: number; t: number; b: number; flat: number; dent: number };
const ball = (r: number): Body => ({ a: r, t: r, b: r, flat: 0, dent: 0 });
const BIG = ball(205), LITTLE = ball(104), BUN: Body = { a: 268, t: 188, b: 112, flat: 1, dent: 14 }, CHUTE: Body = { a: 372, t: 300, b: 96, flat: 1, dent: 210 }, SMALLBUN: Body = { a: 196, t: 138, b: 82, flat: 1, dent: 10 }, PUDDLE: Body = { a: 330, t: 30, b: 16, flat: 0.4, dent: 0 };
const between = (a: Body, b: Body, p: number): Body => ({ a: mix(a.a, b.a, p), t: mix(a.t, b.t, p), b: mix(a.b, b.b, p), flat: clamp(mix(a.flat, b.flat, p)), dent: mix(a.dent, b.dent, p) });
function bodyAt(f: number): Body {
  if (f >= SPLAT) return between(SMALLBUN, PUDDLE, wobble(f - SPLAT, 0.5));
  if (f >= DRAW - 4) return between(LITTLE, SMALLBUN, wobble(f - DRAW + 4));
  if (f >= BREAK) return between({ ...LITTLE, a: 150, b: 70 }, LITTLE, wobble(f - BREAK));
  if (f >= BIGGER) return between(BUN, CHUTE, ease((f - BIGGER) / (BREAK - BIGGER)));
  if (f >= GROW) return between(LITTLE, BUN, ease((f - GROW) / (FLAT - GROW + 6)) + 0.05 * Math.sin((f - FLAT) * 0.5) * Math.exp(-Math.max(0, f - FLAT) / 8) * (f > FLAT ? 1 : 0));
  return between(BIG, LITTLE, wobble(f - SMALL));
}
const outline = ({ a, t, b, flat, dent }: Body) => { const k = 0.5523, c = mix(k, 0.9, flat), low = mix(k, 0.95, flat);
  return `M${-a} 0 C${-a} ${-k * t} ${-k * a} ${-t} 0 ${-t} C${k * a} ${-t} ${a} ${-k * t} ${a} 0 C${a} ${low * b} ${c * a} ${b} ${a * 0.42 * flat} ${b - dent * 0.8} Q0 ${b - dent * 1.1} ${-a * 0.42 * flat} ${b - dent * 0.8} C${-c * a} ${b} ${-a} ${low * b} ${-a} 0 Z`; };

// ---- his face ----
const openings: Partial<Record<MouthShape, [number, number]>> = { uh: [19, 14], eh: [31, 15], ah: [29, 28], oo: [13, 15], oh: [20, 24], ee: [34, 14], fv: [28, 9], l: [22, 20] };
function Face({ s, y, mouth, blink, look, cross }: { s: number; y: number; mouth: MouthShape; blink: number; look: [number, number]; cross: number }) {
  const hole = openings[mouth], shut = blink === 2 ? 0.08 : blink === 1 ? 0.55 : 1;
  return <g transform={`translate(0 ${y}) scale(${s})`}>
    {[-1, 1].map(side => <g key={side} transform={`translate(${side * 47} -24)`}>
      <ellipse rx={31} ry={37 * shut} fill={CREAM} />
      {shut > 0.3 && <circle cx={look[0] * 12} cy={look[1] * 14} r={14.5} fill={INK} />}
      <path d={`M${-side * 34} ${-47 + 17 * cross} L${side * 32} ${-52 - 8 * cross}`} stroke={INK} strokeWidth={12} strokeLinecap="round" />
    </g>)}
    {hole ? <g transform="translate(0 53)"><ellipse rx={hole[0]} ry={hole[1]} fill={mouth === 'ee' || mouth === 'fv' ? CREAM : INK} />{hole[1] > 18 && <ellipse cy={hole[1] * 0.55} rx={hole[0] * 0.55} ry={hole[1] * 0.32} fill={CORAL} />}</g>
      : <path d={mouth === 'flat' ? 'M-23 53 H23' : `M-24 ${56 + 3 * cross} Q0 ${50 - 9 * cross} 24 ${56 + 3 * cross}`} fill="none" stroke={INK} strokeWidth={10} strokeLinecap="round" />}
  </g>;
}

function Drop({ body, id, children }: { body: Body; id: string; children?: React.ReactNode }) {
  const d = outline(body);
  return <g>
    <clipPath id={id}><path d={d} /></clipPath>
    <path d={d} fill={DEEP} />
    <g clipPath={`url(#${id})`}><path d={outline({ ...body, dent: 0 })} transform={`translate(${-body.a * 0.07} ${-(body.t + body.b) * 0.085})`} fill={BLUE} /></g>
    <path d={`M${-body.a * 0.72} ${-body.t * 0.32} Q${-body.a * 0.6} ${-body.t * 0.72} ${-body.a * 0.24} ${-body.t * 0.82}`} fill="none" stroke={CREAM} strokeWidth={Math.max(5, body.t * 0.075)} strokeLinecap="round" opacity={0.9} />
    {children}
  </g>;
}

// ---- the world goes past him: he stays in the middle of the frame until the ground arrives ----
const FALL = 34, MID = 790, GROUND = 905;
const groundAt = (f: number, near = 1) => GROUND + Math.max(0, SPLAT - f) * FALL * near;
const clouds = [{ x: 190, y: 420, s: 1.5 }, { x: 900, y: 1180, s: 1.15 }, { x: 120, y: 2050, s: 1.2 }, { x: 930, y: 3000, s: 1.6 }, { x: 260, y: 4300, s: 1.1 }, { x: 860, y: 5600, s: 1.3 }, { x: 150, y: 6800, s: 1.4 }];
const bits = [[-300, -250, 62], [270, -330, 74], [-360, 60, 48], [350, 10, 66], [-210, 280, 56], [230, 260, 46], [30, -430, 50]] as const;   // what he falls into: where each piece ends up, and its size
const seeds = [[-0.5, -0.66], [-0.22, -0.7], [0.03, -0.84], [0.28, -0.7], [0.54, -0.62]] as const;

export default function NotATeardrop() {
  const f = useCurrentFrame(), body = bodyAt(f), down = f >= SPLAT, s = f / FPS;
  const line = lines.find((l, i) => f >= l.at && f < (lines[i + 1]?.at ?? 9999)), mouth = line ? mouthAt(line.words, (f - line.at) / FPS) : 'rest';
  const blink = blinkAt(s, [1.9, 4.05, 6.2, 9.6, 11.1, 13.95, 15.2, 18.9, 20.4]), sway = down ? 0 : Math.sin(f / 13) * 9, lean = down ? 0 : Math.sin(f / 17) * 3.2;
  const knock = down ? Math.exp(-(f - SPLAT) / 4) * Math.cos((f - SPLAT) * 1.4) * 26 : 0;
  const puffed = clamp((f - BIGGER) / (BREAK - BIGGER)) * (f < BREAK ? 1 : 0), shiver = puffed > 0.4 ? Math.sin(f * 2.4) * 7 * puffed : 0;
  const y = down ? mix(MID, GROUND - 18, clamp((f - SPLAT + 2) / 2)) : MID + Math.sin(f / 21) * 10;
  const inBun = f < GROW || f >= BREAK ? 0 : ease((f - GROW) / (FLAT - GROW));
  const faceSize = down ? 1.02 : mix(Math.min(mix(1.5, 1.24, inBun), body.a / 118, (body.t + body.b) / 205) * (f < SMALL ? 0.94 : 1), 0.98, puffed), faceY = down ? -58 : f >= DRAW ? -12 : f < GROW || f >= BREAK ? 4 : mix(mix(4, -4, inBun), -208, puffed);
  const hat = f - HAT, hatUp = hat <= 0 ? 0 : 14 * hat + 1.7 * hat * hat;
  const cross = down ? 0.2 : f < HAT ? 0.75 : f < SMALL ? 1 : f >= BIGGER && f < BREAK ? -0.5 : f >= 424 ? -0.2 : 0.15;
  const look: [number, number] = f < HAT ? [0, -0.1 - 0.75 * ease((f - 46) / 8)] : f < HAT + 20 ? [0.2, -0.9] : f >= GROW + 14 && f < FLAT + 18 ? [0, 0.85] : f >= BREAK + 6 && f < 424 ? [Math.sin(f / 5) * 0.9, 0] : f >= SPLAT - 14 && f < SPLAT ? [0, 1] : [0, 0];
  const size = clamp((f - SMALL - 8) / 8) * (1 - clamp((f - GROW + 4) / 6)), air = clamp((f - GROW - 8) / 10) * (1 - clamp((f - BURGER + 14) / 12));
  const ground = groundAt(f), far = groundAt(f, 0.62), low = ease((f - 420) / 90);

  return <AbsoluteFill style={{ background: `linear-gradient(#f9ddd2, ${low > 0.5 ? '#f5b3a0' : '#f7cbbd'})` }}>
    {lines.map(({ at }, i) => <Sequence key={at} from={at}><Audio src={`assets/line${i + 1}.wav`} /></Sequence>)}
    <Audio src="sfx:bed-calm" volume={0.13} />
    {([[HAT, 'pop', 0.5], [HAT + 1, 'whoosh', 0.3], [SMALL, 'pop', 0.3], [BURGER, 'tick', 0.4], [BURGER + 4, 'tick', 0.4], [BURGER + 8, 'tick', 0.4], [BREAK, 'pop', 0.7], [SPLAT - 14, 'whoosh', 0.35], [SPLAT, 'thump', 0.9], [CHALK, 'tick', 0.3], [CHALK + 9, 'tick', 0.35], [CHALK + 13, 'tick', 0.35], [CHALK + 17, 'tick', 0.3], [CHALK + 32, 'ding', 0.35]] as const).map(([at, sound, volume]) => <Sequence key={`${sound}${at}`} from={at} durationInFrames={sound === 'ding' ? 48 : 24}><Audio src={`sfx:${sound}`} volume={volume} /></Sequence>)}

    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute', left: 0, top: 0 }}>
      <g transform={`translate(0 ${knock})`}>
        {clouds.map(({ x, y: cy, s: k }) => { const at = cy - Math.min(f, SPLAT) * FALL * 0.42; return at < -400 || at > H + 400 ? null : <g key={cy} transform={`translate(${x} ${at}) scale(${k})`} fill={CREAM} opacity={0.85}><ellipse cx={-70} rx={92} ry={58} /><ellipse cx={34} cy={-34} rx={104} ry={82} /><ellipse cx={132} cy={8} rx={82} ry={50} /><rect x={-150} y={8} width={350} height={50} rx={25} /></g>; })}
        {!down && Array.from({ length: 22 }, (_, i) => { const length = 90 + rand(i) * 190, speed = 44 + rand(i + 40) * 26, span = H + 700, at = span - ((rand(i + 80) * span + f * speed) % span) - 300; const side = i % 3 === 0, x = side ? (rand(i + 9) < 0.5 ? rand(i + 60) * 100 : W - rand(i + 60) * 100) : rand(i + 9) * W; return <line key={i} x1={x} x2={x} y1={at} y2={at + length} stroke={side ? CORAL : CREAM} strokeWidth={5} strokeLinecap="round" opacity={0.75} />; })}

        {/* the street, far roofs then near ones */}
        {far < H + 900 && <g fill="#e98672">{[0, 1, 2, 3, 4, 5].map(i => <rect key={i} x={i * 190 - 30} y={far - 420 - rand(i + 3) * 300} width={172} height={1400} />)}</g>}
        {ground < H + 1100 && <g>
          {[{ x: -60, w: 300, h: 760 }, { x: 800, w: 340, h: 640 }].map(({ x, w, h }) => <g key={x}><rect x={x} y={ground - h} width={w} height={h} fill={WINE} />{Array.from({ length: 12 }, (_, i) => <rect key={i} x={x + 78 + (i % 3) * 70 - (x < 0 ? 0 : 20)} y={ground - h + 70 + Math.floor(i / 3) * 120} width={40} height={62} rx={4} fill={rand(i + x) > 0.45 ? GOLD : '#7c2b49'} />)}</g>)}
          <rect x={-20} y={ground} width={W + 40} height={1400} fill={INK} /><rect x={-20} y={ground} width={W + 40} height={16} fill="#6b3a63" />
          <g transform={`translate(946 ${ground})`}><path d="M0 -8 V-238" stroke={INK} strokeWidth={9} /><path d="M-22 0 V-96 Q0 -132 22 -96 V0 Z" fill={CREAM} /><circle cy={-146} r={25} fill="#c97f5f" /><path d="M-128 -196 Q0 -352 128 -196 Q96 -218 64 -196 Q32 -218 0 -196 Q-32 -218 -64 -196 Q-96 -218 -128 -196 Z" fill={GOLD} /></g>
        </g>}
        {down && Array.from({ length: 16 }, (_, i) => { const span = 1300, at = (rand(i + 5) * span + (f - SPLAT) * 46) % span - 300; return at > GROUND - 14 ? null : <ellipse key={i} cx={rand(i + 20) * W} cy={at} rx={9} ry={7} fill={BLUE} />; })}
        {down && [150, 420, 700, 930].map((x, i) => { const t = (f - SPLAT + i * 11) % 34; return <ellipse key={x} cx={x} cy={GROUND + 34 + (i % 2) * 44} rx={8 + t * 2.6} ry={2 + t * 0.55} fill="none" stroke="#8f7bd0" strokeWidth={4} opacity={Math.max(0, 1 - t / 26)} />; })}

        {/* chalk on the pavement: the lesson, in the end */}
        {f >= CHALK && <g fill="none" stroke={CREAM} strokeWidth={13} strokeLinecap="round" strokeLinejoin="round">
          {([['M330 1290 Q300 1360 262 1412 A84 84 0 1 0 398 1412 Q360 1360 330 1290 Z', 0, CREAM], ['M206 1312 L454 1548', 9, CORAL], ['M454 1312 L206 1548', 13, CORAL], [outline(SMALLBUN), 17, CREAM], ['M700 1236 L742 1280 L826 1186', 30, GOLD]] as const).map(([d, wait, stroke], i) => <path key={i} d={d} transform={i === 3 ? 'translate(748 1470) scale(.74)' : undefined} strokeWidth={i === 3 ? 17.5 : 13} stroke={stroke} pathLength={1} strokeDasharray="1 1.2" strokeDashoffset={1.1 * (1 - ease((f - CHALK - wait) / (i === 0 || i === 3 ? 14 : 6)))} />)}
        </g>}

        {/* the pieces */}
        {f >= BREAK && !down && bits.map(([x, by, r], i) => { const p = wobble(f - BREAK, 0.2), drift = Math.max(0, f - 452) ** 1.7 * (0.5 + rand(i) * 0.7) * Math.sign(x || 1); return <g key={i} transform={`translate(${540 + x * p + drift * 0.9 + Math.sin(f / 9 + i) * 10} ${MID + by * p + Math.sin(f / 11 + i * 2) * 14 - Math.abs(drift) * 0.7})`}><Drop body={ball(r * (0.4 + 0.6 * clamp(p)))} id={`bit${i}`}><Face s={r / 118} y={2} mouth={(f + i * 7) % 24 < 12 ? 'oh' : 'uh'} blink={blinkAt(s + i * 0.31, [13.6, 14.9])} look={[x > 0 ? -0.6 : 0.6, by > 0 ? -0.6 : 0.5]} cross={-0.7} /></Drop></g>; })}

        {/* him */}
        {down && Array.from({ length: 9 }, (_, i) => { const t = f - SPLAT, vx = (i - 4) * 8.5, vy = 25 + rand(i + 2) * 17, h = vy * t - 1.9 * t * t; return h < 0 ? null : <circle key={i} cx={540 + vx * t} cy={GROUND - 20 - h} r={16 - rand(i) * 7} fill={BLUE} />; })}
        <g transform={`translate(${540 + sway + shiver} ${y}) rotate(${lean})`}>
          {air > 0 && [-2, -1, 0, 1, 2].map(i => { const p = ((f * 0.055 + i * 0.13) % 1 + 1) % 1, top = body.b + 26 + (1 - p) * 170; return <path key={i} d={`M${i * 88 - 24} ${top + 26} L${i * 88} ${top} L${i * 88 + 24} ${top + 26} M${i * 88} ${top + 4} V${top + 88}`} fill="none" stroke={CORAL} strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" opacity={air * Math.min(1, p * 4, (1 - p) * 5)} />; })}
          {hatUp < 1500 && <g transform={`translate(${hat > 0 ? hat * 5 : 0} ${-hatUp}) rotate(${hat > 0 ? hat * 7 : 0} 0 ${-300})`}><path d={`M${-BIG.a * 0.86} ${-BIG.a * 0.5} Q${-BIG.a * 0.42} ${-BIG.a * 1.24} 0 ${-BIG.a * 2.15} Q${BIG.a * 0.42} ${-BIG.a * 1.24} ${BIG.a * 0.86} ${-BIG.a * 0.5} Q0 ${-BIG.a * (hat > 0 ? 0.9 : 0.4)} ${-BIG.a * 0.86} ${-BIG.a * 0.5} Z`} fill={BLUE} /></g>}
          <Drop body={body} id="him">
            {f >= BURGER && f < BREAK && seeds.map(([x, sy], i) => { const on = wobble(f - BURGER - i * 3, 0.6); return on <= 0 ? null : <ellipse key={i} cx={x * body.a} cy={sy * body.t} rx={19 * on} ry={11 * on} transform={`rotate(${x * 50} ${x * body.a} ${sy * body.t})`} fill={GOLD} />; })}
          </Drop>
          {f >= DRAW && !down && <path d={outline({ ...body, a: body.a + 34, t: body.t + 34, b: body.b + 30 })} pathLength={1} strokeDasharray="1 1.2" strokeDashoffset={1.1 * (1 - ease((f - DRAW) / 26))} fill="none" stroke={CREAM} strokeWidth={15} strokeLinecap="round" />}
          {down && [-1, 1].map(side => <path key={side} d={`M${side * 48 - 44} ${body.b * 0.3} V-82 a44 46 0 0 1 88 0 V${body.b * 0.3} Z`} fill={BLUE} />)}
          <Face s={faceSize} y={faceY} mouth={mouth} blink={blink} look={look} cross={cross} />
          {size > 0 && <g opacity={size}><path d={`M${-LITTLE.a} ${-178} V${-138} M${LITTLE.a} ${-178} V${-138} M${-LITTLE.a} ${-158} H${LITTLE.a}`} stroke={INK} strokeWidth={8} strokeLinecap="round" /><text y={-206} textAnchor="middle" fontFamily="Archivo, sans-serif" fontWeight={800} fontSize={52} fill={INK}>under 2 mm</text></g>}
        </g>
      </g>
    </svg>

    {lines.map(({ at, words, rows }, i) => <Sequence key={at} from={at} durationInFrames={(lines[i + 1]?.at ?? 654) - at}>
      {rows.map((count, row) => { const from = rows.slice(0, row).reduce((sum, n) => sum + n, 0); return <Captions key={from} words={words.slice(from, from + count)} maxWords={9} size={88} color={i === 6 ? CREAM : INK} highlight={i === 6 ? GOLD : BLUE} upcoming={i === 6 ? 'rgba(255,244,230,0.62)' : 'rgba(43,16,48,0.6)'} style={{ position: 'absolute', left: 100, top: i === 6 ? 1050 : i === 5 && row === 1 ? 330 : 1220, width: 850, fontFamily: 'Archivo, sans-serif', letterSpacing: -2, lineHeight: 1.15 }} />; })}
    </Sequence>)}
  </AbsoluteFill>;
}
