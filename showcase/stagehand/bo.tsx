// Bo, MotionRender's stagehand, drawn as code: one figure whose parts are the same in every pose, so nothing changes size or colour between drawings.
// Each pose is a still on flat green, which `mr character` cuts out:
//   mr still bo.tsx --var pose=talk --output drawings/talk.png      (talk, reach, pull, shrug)
//   mr character drawings --name bo
// Bo is original work of this project and carries its licence (MIT).
import { AbsoluteFill } from 'motionrender/react';

export const config = { id: 'bo', name: 'Bo', width: 1200, height: 1400, fps: 24, durationInFrames: 24, background: '#00ff00', props: { pose: 'talk' } };

const INK = '#0b1622', SKIN = '#bd7748', SHADE = '#a0603a', TEE = '#f6efe0', BLUE = '#2a669e', DARKBLUE = '#1e4d7a', GOLD = '#e9b63a', HAIR = '#1c2333';
type P = [number, number];
type Arm = { elbow: P; hand: P; grip: 'hip' | 'palm' | 'fist' | 'loose' };
type Pose = { lean: number; tilt: number; sink: number; left: Arm; right: Arm; shut?: boolean; brows: [number, number]; smile: number };
const poses: Record<string, Pose> = {
  talk: { lean: 0, tilt: -3, sink: 0, left: { elbow: [352, 878], hand: [486, 992], grip: 'hip' }, right: { elbow: [858, 890], hand: [968, 772], grip: 'palm' }, brows: [0, 0], smile: 12 },
  reach: { lean: -3, tilt: 5, sink: 0, left: { elbow: [404, 880], hand: [420, 1030], grip: 'loose' }, right: { elbow: [952, 700], hand: [1032, 380], grip: 'fist' }, brows: [-12, -12], smile: 6 },
  pull: { lean: 7, tilt: 7, sink: 84, left: { elbow: [372, 800], hand: [300, 930], grip: 'loose' }, right: { elbow: [930, 776], hand: [1000, 930], grip: 'fist' }, shut: true, brows: [12, 12], smile: -6 },
  shrug: { lean: 0, tilt: 8, sink: 0, left: { elbow: [366, 906], hand: [262, 776], grip: 'palm' }, right: { elbow: [856, 906], hand: [958, 776], grip: 'palm' }, brows: [-20, -20], smile: -4 },
};

function Hand({ at, from, grip, side }: { at: P; from: P; grip: Arm['grip']; side: 1 | -1 }) {
  const [x, y] = at, angle = Math.atan2(y - from[1], x - from[0]) * 180 / Math.PI;
  const finger = (d: string, key: number) => <path key={key} d={d} fill="none" stroke={SKIN} strokeWidth={27} strokeLinecap="round" />;
  if (grip === 'palm') return <g transform={`translate(${x} ${y}) scale(${side} 1) rotate(${-16})`}><ellipse rx={44} ry={36} fill={SKIN} />{['M20 -8 Q58 -30 74 -52', 'M28 4 Q74 -8 96 -24', 'M24 16 Q70 16 92 6', 'M-20 -18 Q-26 -50 -10 -70'].map(finger)}</g>;
  if (grip === 'fist') return <g transform={`translate(${x} ${y})`}><rect x={-44} y={-40} width={88} height={82} rx={34} fill={SKIN} />{[-20, 0, 20].map(dy => <path key={dy} d={`M-30 ${dy} H22`} stroke={SHADE} strokeWidth={6} strokeLinecap="round" />)}</g>;
  if (grip === 'hip') return <g transform={`translate(${x} ${y}) rotate(${-30})`}><ellipse rx={42} ry={34} fill={SKIN} />{['M10 -6 L52 -4', 'M10 10 L54 16', 'M4 22 L40 36'].map(finger)}</g>;
  return <g transform={`translate(${x} ${y}) rotate(${angle - 90})`}><ellipse rx={36} ry={42} fill={SKIN} />{['M-16 18 L-22 58', 'M0 24 L0 66', 'M16 18 L22 58', `M${side * -28} -6 L${side * -46} 22`].map(finger)}</g>;
}
function ArmPart({ arm, shoulder, side }: { arm: Arm; shoulder: P; side: 1 | -1 }) {
  const [sx, sy] = shoulder, [ex, ey] = arm.elbow, [hx, hy] = arm.hand, mx = sx + (ex - sx) * 0.62, my = sy + (ey - sy) * 0.62;
  return <g><path d={`M${sx} ${sy} Q${ex} ${ey} ${hx} ${hy}`} fill="none" stroke={SKIN} strokeWidth={58} strokeLinecap="round" />
    <path d={`M${sx} ${sy} L${(sx + mx) / 2 + (ex - sx) * 0.1} ${(sy + my) / 2 + (ey - sy) * 0.1}`} stroke={TEE} strokeWidth={96} strokeLinecap="round" />
    <Hand at={arm.hand} from={arm.elbow} grip={arm.grip} side={side} /></g>;
}

export default function Bo({ pose }: { pose: string }) {
  const p = poses[pose] ?? poses.talk!, hip = 968 + p.sink, knee = p.sink * 0.9;
  return <AbsoluteFill><svg width={1200} height={1400} viewBox="0 0 1200 1400">
    {/* legs and boots stay planted */}
    {([[556, -1], [664, 1]] as const).map(([x, s]) => <g key={x}><path d={`M${x} ${hip} Q${x + s * (18 + knee * 1.5)} ${(hip + 1262) / 2} ${x + s * 14} 1262`} fill="none" stroke={s < 0 ? BLUE : DARKBLUE} strokeWidth={116} />
      <rect x={x + s * 14 - 62} y={1218} width={124} height={34} rx={8} fill={TEE} /><path d={`M${x + s * 14 - 58} 1250 H${x + s * 14 + 58} V1300 Q${x + s * 14 + (s > 0 ? 122 : 60)} 1304 ${x + s * 14 + (s > 0 ? 122 : 60)} 1346 H${x + s * 14 - (s < 0 ? 122 : 60)} Q${x + s * 14 - (s < 0 ? 122 : 60)} 1304 ${x + s * 14 - 58} 1300 Z`} fill={INK} /><rect x={x + s * 14 - (s < 0 ? 122 : 60)} y={1340} width={182} height={20} rx={8} fill={GOLD} /></g>)}
    <g transform={`translate(0 ${p.sink}) rotate(${p.lean} 610 968)`}>
      {/* the arm behind, the body, the arm in front */}
      {p.left.grip !== 'hip' && <ArmPart arm={p.left} shoulder={[492, 738]} side={-1} />}
      <path d="M478 720 Q492 668 566 664 H654 Q728 668 742 720 L752 980 Q610 1014 468 980 Z" fill={TEE} />
      <path d="M470 900 H750 L758 1010 Q610 1052 462 1010 Z" fill={BLUE} /><path d="M520 760 H700 L712 930 H508 Z" fill={BLUE} />
      <path d="M536 772 L520 668 M684 772 L700 668" stroke={BLUE} strokeWidth={34} strokeLinecap="round" /><circle cx={538} cy={778} r={13} fill={GOLD} /><circle cx={682} cy={778} r={13} fill={GOLD} />
      <path d="M556 822 H664 V880 Q610 906 556 880 Z" fill={DARKBLUE} /><path d="M640 822 V796" stroke={GOLD} strokeWidth={12} strokeLinecap="round" />
      <circle cx={724} cy={1012} r={38} fill="none" stroke={GOLD} strokeWidth={26} /><path d="M724 958 V984" stroke={INK} strokeWidth={10} />
      {p.left.grip === 'hip' && <ArmPart arm={p.left} shoulder={[492, 738]} side={-1} />}
      <ArmPart arm={p.right} shoulder={[728, 738]} side={1} />
      {/* the head */}
      <path d="M610 700 V620" stroke={SHADE} strokeWidth={84} strokeLinecap="round" />
      <g transform={`rotate(${p.tilt} 610 640)`}>
        <g fill={HAIR}><circle cx={610} cy={330} r={176} /><circle cx={450} cy={372} r={112} /><circle cx={770} cy={372} r={112} /><circle cx={420} cy={478} r={88} /><circle cx={800} cy={478} r={88} /><circle cx={510} cy={250} r={104} /><circle cx={712} cy={250} r={104} /><circle cx={444} cy={566} r={62} /><circle cx={778} cy={566} r={62} /></g>
        <circle cx={446} cy={500} r={36} fill={SKIN} /><circle cx={774} cy={500} r={36} fill={SKIN} /><circle cx={776} cy={546} r={13} fill={GOLD} />
        <path d="M454 440 Q470 362 610 356 Q750 362 766 440 V500 Q766 650 610 650 Q454 650 454 500 Z" fill={SKIN} />
        <path d="M450 424 Q470 330 610 330 Q750 330 770 424 Q694 372 610 372 Q526 372 450 424 Z" fill={HAIR} />
        <path d="M446 418 Q610 326 774 418 L772 372 Q610 280 448 372 Z" fill={GOLD} /><path d="M762 384 L846 330 L842 398 L880 442 L772 412 Z" fill={GOLD} /><circle cx={776} cy={394} r={20} fill="#c9982a" />
        <circle cx={504} cy={562} r={30} fill="#cf7f55" /><circle cx={716} cy={562} r={30} fill="#cf7f55" />
        <path d="M612 500 Q636 540 604 546" fill="none" stroke={SHADE} strokeWidth={11} strokeLinecap="round" />
        {[-1, 1].map((s, i) => <g key={s}>{p.shut ? <path d={`M${610 + s * 66 - 27} 498 Q${610 + s * 66} 522 ${610 + s * 66 + 27} 498`} fill="none" stroke={INK} strokeWidth={11} strokeLinecap="round" /> : <ellipse cx={610 + s * 66} cy={496} rx={14} ry={28} fill={INK} />}
          <path d={`M${610 + s * 40} ${444 + p.brows[i]! * 0.9} Q${610 + s * 68} ${430 + p.brows[i]! * 0.5} ${610 + s * 98} ${446 + p.brows[i]! * 0.2}`} fill="none" stroke={HAIR} strokeWidth={15} strokeLinecap="round" /></g>)}
        <path d={`M576 ${592 - p.smile * 0.3} Q612 ${592 + p.smile * 1.6} 648 ${590 - p.smile * 0.5}`} fill="none" stroke={INK} strokeWidth={11} strokeLinecap="round" />
      </g>
    </g>
  </svg></AbsoluteFill>;
}
