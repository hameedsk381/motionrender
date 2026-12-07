// The 3D world of the video. It is plain JSX with the low-poly kit (Box, Cylinder, Ball, House, Tree, Person, Rope): place what the story needs, and use `beat`
// (which spoken line we are on) and `progress` (0 to 1 through that line) to decide what shows and how far along it is. Nothing here may use Math.random or the clock.
// This sample explains how a lift is held up: a bucket on a rope, then the cables, the counterweight and the safety brake.
import { Ball, Box, Cylinder, DayLight, Ground, House, Person, Rope, Sky, Tree } from 'motionrender/three';

export type WorldProps = { beat: number; progress: number; frame: number };
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => t * t * (3 - 2 * t);
const between = (progress: number, from: number, to: number) => ease(clamp((progress - from) / (to - from)));

const STEEL = '#7d8896', DARK = '#39414d', CAR = '#3f7fd0', GLASS = '#bfe6ff', SLAB = '#fbf6ea', RED = '#e0453a', WALL = '#f6e3bd', BACK = '#fff1d2', SIDE = '#f2d8a8', ROOM = '#e8734a';

/** The lift shaft cut open at the front: floors, two rails, the car, the counterweight, the cables over the pulley. */
function Shaft({ carY, counterY, braked = false }: { carY: number; counterY: number; braked?: boolean }) {
  const floors = [0, 1, 2, 3, 4, 5, 6];
  return (
    <group>
      {floors.map(i => <Box key={i} size={[12, 0.5, 8]} position={[0, i * 4, 0]} color={SLAB} />)}
      <Box size={[0.5, 28, 8]} position={[-6, 14, 0]} color={SIDE} />
      <Box size={[0.5, 28, 8]} position={[6, 14, 0]} color={SIDE} />
      <Box size={[12, 28, 0.5]} position={[0, 14, -4]} color={BACK} />
      {/* guide rails */}
      {[-3.15, -0.05, 1.3, 2.7].map(x => <Box key={x} size={[0.18, 28, 0.3]} position={[x, 14, -1.9]} color={STEEL} />)}
      {/* machine room, pulley, cables */}
      <Box size={[12.4, 3, 8.4]} position={[0, 29.5, 0]} color={ROOM} />
      <Cylinder radius={1.9} height={1.2} sides={14} position={[0.1, 30, 0]} rotation={[Math.PI / 2, 0, 0]} color={DARK} />
      <Rope from={[-1.8, carY + 1.7, 0]} to={[-1.8, 30, 0]} radius={0.09} color={STEEL} />
      <Rope from={[-1.3, carY + 1.7, 0]} to={[-1.3, 30, 0]} radius={0.09} color={STEEL} />
      <Rope from={[2.0, counterY + 1.6, 0]} to={[2.0, 30, 0]} radius={0.09} color={STEEL} />
      <Rope from={[1.7, counterY + 1.6, 0]} to={[1.7, 30, 0]} radius={0.09} color={STEEL} />
      {/* the car */}
      <group position={[-1.6, carY, 0]}>
        <Box size={[2.8, 3.2, 3]} position={[0, 0, 0]} color={CAR} />
        <Box size={[2.2, 1.9, 0.15]} position={[0, 0.2, 1.55]} color={GLASS} />
        <Box size={[3, 0.25, 3.2]} position={[0, 1.65, 0]} color="#f0b429" />
        <Box size={[0.35, 0.5, 0.5]} position={[-1.2, -1.5, -1.55]} color={braked ? RED : STEEL} />
        <Box size={[0.35, 0.5, 0.5]} position={[1.2, -1.5, -1.55]} color={braked ? RED : STEEL} />
      </group>
      {/* the counterweight */}
      <group position={[2, counterY, 0]}>
        <Box size={[1.4, 3, 1.6]} color={DARK} />
        {[-1, -0.35, 0.3, 0.95].map(y => <Box key={y} size={[1.5, 0.12, 1.7]} position={[0, y, 0]} color="#f0b429" />)}
      </group>
    </group>
  );
}

/** A beam on two posts, a person pulling a rope over it, a bucket rising. */
function Yard({ progress }: { progress: number }) {
  const pull = between(progress, 0.15, 0.9), bucketY = 1 + pull * 5.2, handY = 2.6 - pull * 0.7;
  return (
    <group position={[-24, 0, 6]}>
      <Box size={[0.5, 9, 0.5]} position={[-3, 4.5, 0]} color="#8a6a48" /><Box size={[0.5, 9, 0.5]} position={[3, 4.5, 0]} color="#8a6a48" />
      <Box size={[7.5, 0.5, 0.6]} position={[0, 9.2, 0]} color="#7a5a3a" />
      <Ball radius={0.55} detail={0} position={[0, 8.7, 0]} color={DARK} />
      <Rope from={[0, 8.7, 0.1]} to={[0, bucketY + 0.9, 0.1]} radius={0.07} color="#c9a46a" />
      <Cylinder radius={0.7} height={0.9} sides={9} position={[0, bucketY, 0.1]} color="#5a6e86" />
      <Rope from={[0, 8.7, 0.4]} to={[0.1, handY, 4.4]} radius={0.07} color="#c9a46a" sag={0.4} />
      <Person position={[0, 0, 5]} rotation={[0, Math.PI, 0]} arms={1.1 + pull * 0.5} lean={-0.12 * pull} stride={0.08 * Math.sin(progress * 10)} />
    </group>
  );
}

export default function World({ beat, progress }: WorldProps) {
  // The car and the counterweight move opposite ways, as they do on the pulley.
  let carY = 4, brake = false;
  if (beat === 2) carY = 4 + between(progress, 0.2, 0.95) * 14;
  if (beat === 3) { const fall = between(progress, 0.2, 0.55); carY = 16 - fall * 6; brake = progress > 0.55; }
  if (beat >= 4) carY = 6 + between(progress, 0.05, 0.95) * 16;
  const counterY = 24 - (carY - 4) * 0.9;
  return (
    <>
      <DayLight />
      <Sky />
      <Ground />
      <House position={[-14, 0, -22]} rotation={[0, 0.4, 0]} /><House position={[20, 0, -24]} rotation={[0, -0.3, 0]} wall="#f1d9b8" roof="#c8553a" />
      <Tree position={[-30, 0, -2]} scale={1.2} /><Tree position={[24, 0, 10]} /><Tree position={[-12, 0, 16]} scale={0.9} /><Tree position={[30, 0, -8]} scale={1.1} />
      {beat === 0 ? <Yard progress={progress} /> : null}
      <Shaft carY={carY} counterY={counterY} braked={brake} />
    </>
  );
}
