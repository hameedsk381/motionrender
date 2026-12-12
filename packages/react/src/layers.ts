// Layers as data, drawn by React: rect, circle, path, text, image and group layers (position, fill, stroke, shadow, blur, blend, animation keyframes, group layout, text
// fitting) from a list of plain objects, at the current frame. This is what the blocks are written in: each block builds its list from the video's size, the theme and its own
// props, with real expressions instead of a template language. Sounds and footage in the list become <Audio> and <Video>, so they are found like any other.
import { Children, createElement, Fragment, type ReactElement, type ReactNode } from 'react';
import { cameraState } from '@ove/timeline';
import { Audio, Sequence, Video, useCurrentFrame, useVideoConfig } from './index';
import { drawLayer, engineLayerElement, gradeFilter, isEngineLayer, sceneStyle, setDrawingFps, transitionAt } from './composition';

export type LayerData = Record<string, any>;
type CameraState = Parameters<typeof cameraState>[0];
/** A camera move: keyframed zoom, rotation, shake or position; whatever is left out stays at rest (zoom 1, no turn, no shake). */
type Camera = Partial<CameraState> & { animations?: { property: string; keyframes: { frame: number; value: number; easing?: string }[]; repeat?: number; reverse?: boolean }[] };
const num = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const none = new Map<string, string>();

type TransitionIn = { type: string; durationFrames: number; direction?: string; easing?: string; color?: string };
/** A list of layers drawn at the current frame. Later layers draw over earlier ones (zIndex first). `camera` moves and zooms everything but the layers marked `fixed`;
 * `grade` colour-grades the same layers; `transition` is how the block comes in (fade, slide, push, wipe, zoom, dip, blur, whip) over its first frames. */
export function Layers({ items, camera, grade, transition }: { items: LayerData[]; camera?: Camera; grade?: Record<string, any>; transition?: TransitionIn }): ReactElement {
  const frame = useCurrentFrame(), { width, height, fps } = useVideoConfig();
  setDrawingFps(fps);
  // An `element` layer holds a React element; its frame counts from the layer's own start, as a layer's always did.
  const ordered = items.filter(Boolean).map(layer => (layer.type === 'element' ? { ...layer, element: createElement(Sequence, { from: num(layer.startFrame, 0), layout: 'none' }, layer.element as ReactNode) } : layer)).sort((a, b) => num(a.zIndex, 0) - num(b.zIndex, 0));
  const media = (layer: LayerData, key: string): ReactNode => {
    const from = num(layer.startFrame, 0), to = layer.endFrame === undefined ? Infinity : layer.endFrame;
    if (layer.type === 'audio') return createElement(Sequence, { key, from, durationInFrames: to - from, layout: 'none' }, createElement(Audio, { src: layer.src, volume: layer.volume ?? 1, startFrom: layer.trimStart ?? 0, playbackRate: layer.playbackRate ?? 1, loop: layer.loop === true, name: layer.id }));
    return createElement(Sequence, { key, from, durationInFrames: to - from, layout: 'none' }, createElement(Video, { src: layer.src, volume: layer.volume ?? 1, startFrom: layer.trimStart ?? 0, playbackRate: layer.playbackRate ?? 1, loop: layer.loop === true, name: layer.id, muted: layer.muted === true, radius: layer.radius, left: layer.x, top: layer.y, width: layer.width, height: layer.height, objectFit: layer.objectFit, matte: layer.matte }));
  };
  const lastMarkup = ordered.reduce((at, layer, i) => (isEngineLayer(layer) || layer.type === 'audio' || layer.type === 'video' ? at : i), -1);
  const draw = (list: LayerData[]) => list.map((layer, i) => (layer.type === 'audio' || layer.type === 'video' ? media(layer, `${layer.id ?? i}`) : isEngineLayer(layer) ? engineLayerElement(layer, `${layer.id ?? i}`, 0, Infinity, ordered.indexOf(layer) > lastMarkup) : drawLayer(layer, frame, `${layer.id ?? i}`, none)));
  // A rectangle that is one opaque colour over the whole frame is the block's ground. It is drawn as a layer like any other, and also set as the container's own background, which
  // is what review reads to know what colour the text sits on (it cannot see into a drawn rectangle).
  const ground = ordered.find(layer => layer.type === 'rect' && typeof layer.fill === 'string' && num(layer.opacity, 1) >= 1 && num(layer.x, 0) <= 0 && num(layer.y, 0) <= 0 && num(layer.width, 0) >= width && num(layer.height, 0) >= height && !layer.animations?.length && !layer.blendMode && !layer.matte);
  const body: ReactNode[] = [];
  if (camera) {
    const cam = cameraState({ zoom: 1, rotation: 0, shake: 0, ...camera } as CameraState, frame, width, height);
    body.push(createElement('div', { key: 'camera', style: { position: 'absolute', left: 0, top: 0, width, height, transformOrigin: '0 0', transform: `translate(${width / 2 - cam.x + cam.x}px, ${height / 2 - cam.y + cam.y}px) rotate(${-cam.rotation}deg) scale(${cam.zoom}) translate(${-cam.x}px, ${-cam.y}px)` } }, draw(ordered.filter(layer => !layer.fixed))), ...draw(ordered.filter(layer => layer.fixed)));
  } else body.push(...draw(ordered));
  if (grade) { const g = gradeFilter(grade), moving = body.splice(0, body.length); body.push(g.def, createElement('div', { key: 'graded', style: { position: 'absolute', left: 0, top: 0, width, height, filter: g.css } }, moving)); }
  const t = transition ? transitionAt({ transitionIn: transition, durationFrames: Number.MAX_SAFE_INTEGER }, frame) : undefined;
  if (t && t.type === 'dip') body.push(createElement('div', { key: 'dip', style: { position: 'absolute', inset: 0, background: t.color ?? '#000000', opacity: 1 - t.progress } }));
  const entrance = sceneStyle(t && t.type === 'dip' ? { ...t, progress: 1 } : t, width, height);
  return createElement('div', { style: { position: 'absolute', left: 0, top: 0, width, height, overflow: 'hidden', ...(ground ? { background: ground.fill } : {}), ...entrance } }, createElement(Fragment, null, Children.toArray(body)));
}
