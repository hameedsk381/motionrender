// A small kit for low-poly 3D explainer worlds, drawn with react-three-fiber inside <ThreeCanvas>: flat-shaded boxes, cylinders and spheres in a cheerful daylight, a few ready
// pieces (a house, a tree, a worker, a rope) and a camera rig that flies between two views. Everything is a pure function of its props, so a scene renders the same every time:
// the scene decides what shows and how far along it is from the beat and the frame (see `mr reel init --template 3d`).
//
// A scene is plain JSX: <DayLight /> <Sky /> <Ground /> then your own boxes and cylinders (a crane, a lift shaft, a pipe), placed where the story needs them.
import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export type Vec3 = [number, number, number];
const flat = (color: string, extra: Record<string, unknown> = {}) => <meshStandardMaterial color={color} flatShading roughness={0.92} metalness={0} {...extra} />;

type PartProps = { position?: Vec3; rotation?: Vec3; scale?: number | Vec3; color?: string; opacity?: number; shadow?: boolean };
const look = (color = '#cccccc', opacity = 1) => flat(color, opacity < 1 ? { transparent: true, opacity } : {});

/** A box of the given size (width, height, depth) centred on its position. */
export function Box({ size = [1, 1, 1], position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, color, opacity }: PartProps & { size?: Vec3 }) {
  return <mesh position={position} rotation={rotation} scale={scale}><boxGeometry args={size} />{look(color, opacity)}</mesh>;
}
/** An upright cylinder, a few sides so it stays faceted. */
export function Cylinder({ radius = 0.5, height = 1, sides = 10, position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, color, opacity }: PartProps & { radius?: number; height?: number; sides?: number }) {
  return <mesh position={position} rotation={rotation} scale={scale}><cylinderGeometry args={[radius, radius, height, sides]} />{look(color, opacity)}</mesh>;
}
/** A faceted ball (an icosahedron). `detail` 0 is rough, 1 is rounder. */
export function Ball({ radius = 0.5, detail = 1, position = [0, 0, 0], scale = 1, color, opacity }: PartProps & { radius?: number; detail?: number }) {
  return <mesh position={position} scale={scale}><icosahedronGeometry args={[radius, detail]} />{look(color, opacity)}</mesh>;
}

/** Light for a bright day: sky and ground bounce light plus one sun. Put it first. */
export function DayLight({ sun = [30, 50, 25], intensity = 2.6, sky = '#cfe8ff', ground = '#7aa35a' }: { sun?: Vec3; intensity?: number; sky?: string; ground?: string }) {
  return <>
    <hemisphereLight args={[sky, ground, 1.15]} />
    <directionalLight position={sun} intensity={intensity} color="#fff3dc" />
    <ambientLight intensity={0.25} />
  </>;
}

/** A sky colour, matching distance haze, and a few flat clouds (the same every time). */
export function Sky({ color = '#8fcbff', haze = '#dff1ff', near = 70, far = 320, clouds = 7 }: { color?: string; haze?: string; near?: number; far?: number; clouds?: number }) {
  const puffs = useMemo(() => Array.from({ length: clouds }, (_, i) => { const a = i * 2.399, r = 140 + (i % 3) * 30; return { x: Math.cos(a) * r, z: Math.sin(a) * r, y: 70 + (i % 4) * 12, s: 14 + (i % 3) * 6 }; }), [clouds]);
  return <>
    <color attach="background" args={[color]} />
    <fog attach="fog" args={[haze, near, far]} />
    {/* biome-ignore lint/suspicious/noArrayIndexKey: a fixed list that never reorders */}
    {puffs.map((c, i) => <group key={i} position={[c.x, c.y, c.z]} scale={c.s}><Ball radius={1} detail={1} color="#ffffff" /><Ball radius={0.7} detail={1} position={[1.1, -0.15, 0.2]} color="#f6fbff" /><Ball radius={0.6} detail={1} position={[-1, -0.2, -0.1]} color="#f6fbff" /></group>)}
  </>;
}

/** The ground: a large flat slab with a slightly different patch under the action. */
export function Ground({ size = 240, color = '#86c765', patch = '#76b556', patchSize = 60, y = 0 }: { size?: number; color?: string; patch?: string; patchSize?: number; y?: number }) {
  return <>
    <Box size={[size, 2, size]} position={[0, y - 1, 0]} color={color} />
    <Box size={[patchSize, 0.06, patchSize]} position={[0, y + 0.03, 0]} color={patch} />
  </>;
}

/** A small house with a pitched roof and window blocks. */
export function House({ position = [0, 0, 0], rotation = [0, 0, 0], width = 7, depth = 5, height = 5, wall = '#f3e4c6', roof = '#d9623a', window = '#9fd3f5' }: { position?: Vec3; rotation?: Vec3; width?: number; depth?: number; height?: number; wall?: string; roof?: string; window?: string }) {
  return (
    <group position={position} rotation={rotation}>
      <Box size={[width, height, depth]} position={[0, height / 2, 0]} color={wall} />
      <mesh position={[0, height + 1.2, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1, 0.62, depth / width * 1.0]}><coneGeometry args={[width * 0.78, 2.6, 4]} />{flat(roof)}</mesh>
      {[-1, 1].map(s => <Box key={s} size={[1.2, 1.3, 0.12]} position={[s * width * 0.24, height * 0.58, depth / 2 + 0.02]} color={window} />)}
      <Box size={[1.1, 2, 0.12]} position={[0, 1, depth / 2 + 0.02]} color="#8a5a3c" />
    </group>
  );
}

/** A rounded tree: a short trunk and three stacked leaf balls. */
export function Tree({ position = [0, 0, 0], scale = 1, trunk = '#7a5236', leaves = '#3f9b4c', light = '#58b564' }: { position?: Vec3; scale?: number; trunk?: string; leaves?: string; light?: string }) {
  return (
    <group position={position} scale={scale}>
      <Cylinder radius={0.35} height={3} sides={7} position={[0, 1.5, 0]} color={trunk} />
      <Ball radius={2.2} position={[0, 4.2, 0]} color={leaves} />
      <Ball radius={1.6} position={[1.2, 3.4, 0.4]} color={light} />
      <Ball radius={1.5} position={[-1.1, 3.6, -0.5]} color={leaves} />
    </group>
  );
}

/** A worker in a hard hat and hi-vis vest. `arms` raises both arms (radians; 0 is down, about 2.6 is overhead); `lean` tips the body forward; `stride` swings the legs. */
export function Person({ position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, vest = '#ff8a1f', pants = '#33456b', skin = '#f0b48f', helmet = '#ffd23f', arms = 0, lean = 0, stride = 0 }: { position?: Vec3; rotation?: Vec3; scale?: number; vest?: string; pants?: string; skin?: string; helmet?: string; arms?: number; lean?: number; stride?: number }) {
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <group rotation={[stride, 0, 0]} position={[-0.22, 0.9, 0]}><Box size={[0.3, 0.9, 0.34]} position={[0, -0.45, 0]} color={pants} /></group>
      <group rotation={[-stride, 0, 0]} position={[0.22, 0.9, 0]}><Box size={[0.3, 0.9, 0.34]} position={[0, -0.45, 0]} color={pants} /></group>
      <group position={[0, 0.9, 0]} rotation={[lean, 0, 0]}>
        <Box size={[0.82, 0.95, 0.48]} position={[0, 0.48, 0]} color={vest} />
        <Box size={[0.84, 0.12, 0.5]} position={[0, 0.3, 0]} color="#f3f3f3" />
        <Ball radius={0.3} detail={1} position={[0, 1.28, 0]} color={skin} />
        <mesh position={[0, 1.42, 0]}><sphereGeometry args={[0.34, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2]} />{flat(helmet)}</mesh>
        <group position={[-0.5, 0.88, 0]} rotation={[-arms, 0, 0.12]}><Box size={[0.22, 0.85, 0.24]} position={[0, -0.4, 0]} color={vest} /></group>
        <group position={[0.5, 0.88, 0]} rotation={[-arms, 0, -0.12]}><Box size={[0.22, 0.85, 0.24]} position={[0, -0.4, 0]} color={vest} /></group>
      </group>
    </group>
  );
}

/** A rope between two points, with an optional sag (in world units) in the middle. */
export function Rope({ from, to, sag = 0, radius = 0.07, color = '#c9a46a', segments = 10 }: { from: Vec3; to: Vec3; sag?: number; radius?: number; color?: string; segments?: number }) {
  const parts = useMemo(() => {
    const points = Array.from({ length: segments + 1 }, (_, i) => { const t = i / segments; return new THREE.Vector3(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t), from[2] + (to[2] - from[2]) * t); });
    return points.slice(1).map((end, i) => { const start = points[i]!, mid = start.clone().add(end).multiplyScalar(0.5), length = start.distanceTo(end), quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize()); return { mid, length, quaternion }; });
  }, [from[0], from[1], from[2], to[0], to[1], to[2], sag, segments]);
  // biome-ignore lint/suspicious/noArrayIndexKey: a part is its place along the rope; its position changes every frame
  return <>{parts.map((p, i) => <mesh key={i} position={p.mid} quaternion={p.quaternion}><cylinderGeometry args={[radius, radius, p.length, 5]} />{flat(color)}</mesh>)}</>;
}

export type CameraView = { pos: Vec3; look: Vec3; fov?: number };
const smooth = (t: number) => t * t * (3 - 2 * t);
/** Flies the camera from one view to another as `t` goes from 0 to 1 (an eased move; pass `ease={false}` for a steady one). Put it inside <ThreeCanvas>. */
export function CameraRig({ from, to, t, ease = true }: { from: CameraView; to?: CameraView; t: number; ease?: boolean }) {
  useFrame(({ camera }) => {
    const p = ease ? smooth(Math.min(1, Math.max(0, t))) : Math.min(1, Math.max(0, t)), end = to ?? from;
    const lerp = (a: Vec3, b: Vec3): Vec3 => [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p, a[2] + (b[2] - a[2]) * p];
    const position = lerp(from.pos, end.pos), target = lerp(from.look, end.look), fov = (from.fov ?? 50) + ((end.fov ?? from.fov ?? 50) - (from.fov ?? 50)) * p;
    camera.position.set(...position); camera.lookAt(...target);
    if ((camera as THREE.PerspectiveCamera).fov !== fov) { (camera as THREE.PerspectiveCamera).fov = fov; (camera as THREE.PerspectiveCamera).updateProjectionMatrix(); }
  });
  return null;
}
