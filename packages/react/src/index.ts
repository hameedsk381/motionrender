// Write a video as React components. A component is a pure function of the frame: useCurrentFrame() gives the frame, useVideoConfig() the
// size and length, and what it renders is drawn for that frame. `ove build video.tsx` bundles the component into a `react` layer, which
// the renderer mounts it live in a page every frame (real effects, canvas and WebGL work) and draws the result as markup, so the output
// stays frame-exact and goes through the same encoder, audio and review as any other composition. Derive everything from the frame.
import { Children, createContext, createElement, isValidElement, useContext, useId, useRef, type Context, type CSSProperties, type HTMLAttributes, type ImgHTMLAttributes, type ReactElement, type ReactNode } from 'react';
import { interpolate, spring as builderSpring } from '@ove/builder';
import { sceneOpacity, type SceneFades } from '@ove/animation';

export { interpolate };

/**
 * Calculates spring physics animation value. Fully compatible with both Remotion and MotionRender options.
 */
export function spring(options: {
  frame: number;
  fps?: number;
  damping?: number;
  stiffness?: number;
  mass?: number;
  from?: number;
  to?: number;
  durationInFrames?: number;
  config?: { damping?: number; stiffness?: number; mass?: number; overshootClamping?: boolean };
}): number {
  const damping = options.config?.damping ?? options.damping;
  const stiffness = options.config?.stiffness ?? options.stiffness;
  const mass = options.config?.mass ?? options.mass;
  return builderSpring({
    frame: options.frame,
    fps: options.fps,
    damping,
    stiffness,
    mass,
    from: options.from,
    to: options.to,
  });
}

export * from './springs';
export * from './components';
export * from './illustrations';
export * from './captions';
export * from './palette';
export * from './backdrop';
export * from './kenburns';
export type VideoConfig = { id?: string; width: number; height: number; fps: number; durationInFrames: number };

// The contexts live on globalThis so the bundle's render function and your components share them whichever copy of this file each imported.
const shared = ((globalThis as any).__oveReact ??= { frame: createContext<number | null>(null), config: createContext<VideoConfig | null>(null) }) as { frame: Context<number | null>; config: Context<VideoConfig | null>; mediaStart?: Context<number> };
const mediaStart = (shared.mediaStart ??= createContext(0));

/** The frame being drawn, counted from 0 (inside a Sequence: from the start of the sequence). */
export function useCurrentFrame(): number {
  const frame = useContext(shared.frame);
  if (frame === null) throw new Error('useCurrentFrame() only works inside a component rendered by MotionRender (motionrender build)');
  return frame;
}
/** The video's width, height, fps and length in frames. */
export function useVideoConfig(): VideoConfig {
  const config = useContext(shared.config);
  if (!config) throw new Error('useVideoConfig() only works inside a component rendered by MotionRender (motionrender build)');
  return config;
}

/** Holds the frame until continueRender(handle) is called, for work that is not finished when the component first renders (loading a model, decoding an image). Gives a handle. */
export function delayRender(label?: string): number {
  const pending = ((globalThis as any).__oveDelays ??= new Map<number, string>()) as Map<number, string>;
  const handle = ((globalThis as any).__oveDelayId = ((globalThis as any).__oveDelayId ?? 0) + 1) as number;
  pending.set(handle, label ?? ''); return handle;
}
/** Releases a delayRender handle; the frame is drawn once every handle is released. */
export function continueRender(handle: number): void { ((globalThis as any).__oveDelays as Map<number, string> | undefined)?.delete(handle); }

/**
 * A timeline from a library that keeps its own clock (GSAP), sought to the current frame every time the component renders, so it plays by the frame instead of
 * by the wall clock. Give it the starting values and a function that builds the paused timeline on them; it returns the values as they are at this frame:
 * `const s = useTimeline({ x: 0, r: 0 }, s => gsap.timeline({ paused: true }).to(s, { x: 900, duration: 2 }).to(s, { r: 360, duration: 2.5 }, 0.2));` then use `s.x`.
 * The values and the timeline are made once; the timeline's seek(time) takes seconds, as GSAP's does (pass `{ unit: 'ms' }` for one that takes milliseconds).
 * Checked with GSAP only.
 */
export function useTimeline<S extends object>(initial: S, build: (state: S) => { seek(time: number, ...rest: any[]): unknown }, options: { unit?: 'seconds' | 'ms' } = {}): S {
  const frame = useCurrentFrame(), { fps } = useVideoConfig(), made = useRef<{ state: S; timeline: { seek(time: number, ...rest: any[]): unknown } } | null>(null);
  if (!made.current) { const state = { ...initial }; made.current = { state, timeline: build(state) }; }
  made.current.timeline.seek(options.unit === 'ms' ? (frame / fps) * 1000 : frame / fps);
  return made.current.state;
}

// Audio and Video are found when you run ove build, which renders the component once per frame and turns each run of frames where one is
// shown into an audio or video layer (so the mixer and the decoder do their usual frame-exact work). They draw nothing themselves.
type MediaProps = { src: string; /** Frames of the source to skip. */ startFrom?: number; volume?: number; playbackRate?: number; loop?: boolean; /** Stable identity for this cue. Use distinct names for same-source cues that share a render slot. */ name?: string };
const mediaMarker = (kind: 'audio' | 'video', props: MediaProps & Record<string, unknown>, extra: Record<string, unknown> = {}): ReactElement => createElement('i', {
  hidden: true, 'data-ove-media': kind, 'data-src': props.src, 'data-trim': props.startFrom ?? 0, 'data-volume': props.volume ?? 1, 'data-rate': props.playbackRate ?? 1, 'data-loop': props.loop ? 1 : 0, 'data-name': props.name ?? '', ...extra });
/** Plays a sound (an audio asset id, a file, or sfx:name) for as long as it is shown, counted from when it appears. */
export function Audio(props: MediaProps): ReactElement {
  const instance = useId();
  const start = useContext(mediaStart);
  return mediaMarker('audio', props, { 'data-instance': instance, 'data-start': start });
}
/** Plays a video clip under the component (or over it with layer="front"). left, top, width and height place it, and may change with the frame (the clip then moves or resizes); the default fills the video. */
export function Video(props: MediaProps & { /** Corner radius in pixels. */ radius?: number; muted?: boolean; left?: number; top?: number; width?: number; height?: number; objectFit?: 'cover' | 'contain' | 'fill'; /** 'back' (default) draws the clip under the component, 'front' over it. */ layer?: 'back' | 'front' }): ReactElement {
  return mediaMarker('video', props, { 'data-radius': props.radius ?? 0, 'data-left': props.left ?? 0, 'data-top': props.top ?? 0, 'data-width': props.width ?? 0, 'data-height': props.height ?? 0, 'data-fit': props.objectFit ?? 'cover', 'data-layer': props.layer ?? 'back', 'data-muted': props.muted ? 1 : 0 });
}
/** A picture: an asset id declared in config.assets, or a file path. Same as <img>. */
export function Img(props: ImgHTMLAttributes<HTMLImageElement>): ReactElement { return createElement('img', props); }

/**
 * Placement shorthands models write from other motion libraries (`x`, `y`, `translateX`/`translateY`, `scale`, `rotate`).
 * Browsers ignore them inside `style`, which used to leave every layer stacked at the top-left corner, so they are turned
 * into real CSS here. `x`/`y` anchor the box's top-left corner; type is centred on x the way the composition renderer does.
 */
type Placement = Omit<CSSProperties, 'x' | 'y' | 'translateX' | 'translateY' | 'scale' | 'rotate'> & {
  x?: number | string; y?: number | string; translateX?: number | string; translateY?: number | string; scale?: number | string; rotate?: number | string;
};
const length = (value: number | string) => (typeof value === 'number' ? `${value}px` : value);
function placement(style: Placement | undefined): CSSProperties {
  const { x, y, translateX, translateY, scale, rotate, textAlign, width, ...css } = { ...style } as Placement;
  const placed: CSSProperties = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', flexDirection: 'column', ...css, textAlign, width };
  if (x !== undefined) { placed.left = length(x); placed.right = 'auto'; }
  if (y !== undefined) { placed.top = length(y); placed.bottom = 'auto'; }
  const moves: string[] = [];
  if (translateX !== undefined) moves.push(`translateX(${length(translateX)})`);
  if (translateY !== undefined) moves.push(`translateY(${length(translateY)})`);
  if (scale !== undefined) moves.push(`scale(${scale})`);
  if (rotate !== undefined) moves.push(`rotate(${typeof rotate === 'number' ? `${rotate}deg` : rotate})`);
  // Text with no box of its own is sized by its words, so textAlign alone cannot centre it on x; shift the words instead.
  if (x !== undefined && width === undefined && textAlign === 'center' && !moves.some(move => move.startsWith('translateX'))) moves.unshift('translateX(-50%)');
  if (x !== undefined && width === undefined && textAlign === 'right' && !moves.some(move => move.startsWith('translateX'))) moves.unshift('translateX(-100%)');
  if (moves.length) placed.transform = [moves.join(' '), css.transform].filter(Boolean).join(' ');
  return placed;
}

/**
 * A box that fills the video (position: absolute, all four sides 0), for stacking layers. `from` and `durationInFrames`
 * show it for a stretch of the video (absolute frames, not remapped like Sequence) — the shape models reach for when they
 * want to delay a layer.
 */
export function AbsoluteFill({ style, from, durationInFrames, children, ...rest }: Omit<HTMLAttributes<HTMLDivElement>, 'style'> & { style?: Placement; from?: number; durationInFrames?: number }): ReactElement | null {
  const frame = useContext(shared.frame);
  if (frame !== null && from !== undefined && (frame < from || (durationInFrames !== undefined && frame >= from + durationInFrames))) return null;
  return createElement('div', { style: placement(style), ...rest }, children);
}

/** Shows its children from frame `from` for `durationInFrames`, with the frame counted from the start of the sequence. */
type SequenceProps = SceneFades & { from?: number; durationInFrames?: number; layout?: 'absolute-fill' | 'none'; name?: string; children?: ReactNode };
export function Sequence({ from = 0, durationInFrames = Infinity, layout = 'absolute-fill', children, opacity, fadeIn, fadeOut }: SequenceProps): ReactElement | null {
  const frame = useCurrentFrame();
  const start = useContext(mediaStart);
  if (frame < from || frame >= from + durationInFrames) return null;
  const local = frame - from;
  const inner = createElement(mediaStart.Provider, { value: start + from },
    createElement(shared.frame.Provider, { value: local }, children));
  if (opacity === undefined && !fadeIn && !fadeOut) return layout === 'none' ? inner : createElement(AbsoluteFill, null, inner);
  const style = { opacity: sceneOpacity(local, durationInFrames, { opacity, fadeIn, fadeOut }) };
  return layout === 'none' ? createElement('div', { style }, inner) : createElement(AbsoluteFill, { style }, inner);
}

/** A timed visual scene. Accepts the same props as Sequence, including fades in frames. */
export const Scene = Sequence;

type SeriesSequenceProps = SceneFades & { durationInFrames: number; offset?: number; children?: ReactNode };
/** Plays its Series.Sequence children one after another. */
export function Series({ children }: { children?: ReactNode }): ReactElement {
  let start = 0;
  const parts = Children.toArray(children).map((child, i) => {
    if (!isValidElement(child)) return child;
    const { durationInFrames, offset = 0, children: inner, opacity, fadeIn, fadeOut } = child.props as SeriesSequenceProps;
    if (!(durationInFrames > 0)) throw new Error('Every Series.Sequence needs a durationInFrames');
    start += offset;
    const element = createElement(Sequence, { key: i, from: start, durationInFrames, opacity, fadeIn, fadeOut }, inner);
    start += durationInFrames;
    return element;
  });
  return createElement('div', { style: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } }, ...parts);
}
Series.Sequence = function SeriesSequence(_props: SeriesSequenceProps): ReactElement | null { return null; };

/** Easing functions for interpolate: `interpolate(frame, [0, 30], [0, 1], { easing: Easing.out(Easing.cubic) })`. */
export const Easing = {
  linear: (t: number) => t, quad: (t: number) => t * t, cubic: (t: number) => t * t * t, sin: (t: number) => 1 - Math.cos((t * Math.PI) / 2),
  in: (f: (t: number) => number) => f, out: (f: (t: number) => number) => (t: number) => 1 - f(1 - t),
  inOut: (f: (t: number) => number) => (t: number) => t < 0.5 ? f(t * 2) / 2 : 1 - f((1 - t) * 2) / 2,
  bezier(x1: number, y1: number, x2: number, y2: number) {
    const at = (a: number, b: number, t: number) => 3 * a * (1 - t) ** 2 * t + 3 * b * (1 - t) * t ** 2 + t ** 3;
    return (x: number) => { if (x <= 0) return 0; if (x >= 1) return 1; let lo = 0, hi = 1, t = x; for (let i = 0; i < 40; i++) { const value = at(x1, x2, t); if (Math.abs(value - x) < 1e-6) break; if (value < x) lo = t; else hi = t; t = (lo + hi) / 2; } return at(y1, y2, t); };
  },
};

/** A number from 0 up to 1 that is the same for the same seed on every render (Math.random is not). */
export function random(seed: string | number): number {
  let h = 1779033703 ^ String(seed).length;
  for (const ch of String(seed)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Resolves asset paths like staticFile('logo.png') in Remotion-compatible projects. */
export const staticFile = (src: string): string => src.replace(/^\/+/, '');

/** Loops its children every `durationInFrames` frames. */
export function Loop({ durationInFrames, times = Infinity, children }: { durationInFrames: number; times?: number; children?: ReactNode }): ReactElement | null {
  const frame = useCurrentFrame();
  const start = useContext(mediaStart);
  if (frame >= durationInFrames * times) return null;
  const looped = frame % durationInFrames;
  return createElement(mediaStart.Provider, { value: start + frame - looped },
    createElement(shared.frame.Provider, { value: looped }, children));
}

/** Freezes the frame value for its children at a specific frame number. */
export function Freeze({ frame = 0, children }: { frame?: number; children?: ReactNode }): ReactElement {
  return createElement(shared.frame.Provider, { value: frame }, children);
}

export type CompositionProps<T = Record<string, unknown>> = {
  id: string;
  component: React.ComponentType<T>;
  durationInFrames: number;
  fps?: number;
  width?: number;
  height?: number;
  defaultProps?: T;
};

/** Remotion-compatible Composition declaration component. */
export function Composition<T = Record<string, unknown>>(props: CompositionProps<T>): ReactElement | null {
  if (typeof globalThis !== 'undefined') {
    const list = (((globalThis as any).__oveCompositions ??= []) as CompositionProps<any>[]);
    list.push(props);
  }
  return null;
}

/** Remotion-compatible Folder component for organizing compositions. */
export function Folder({ children }: { name: string; children?: ReactNode }): ReactElement {
  return createElement('div', { style: { display: 'contents' } }, children);
}

/** Remotion-compatible Still component for static image frames. */
export function Still<T = Record<string, unknown>>(props: Omit<CompositionProps<T>, 'durationInFrames'>): ReactElement | null {
  return Composition({ ...props, durationInFrames: 1 });
}

export * from './composition';
export * from './explainer-view';
