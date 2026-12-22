// What a project's document is. A project is a folder; its video is one of
//   json  composition.json (the older shape, kept readable until the JSON model is removed),
//   data  video.tsx + props.json: the scenes are data in props.json (`composition`) and video.tsx is the generated viewer that draws them, so the studio edits the data,
//   code  a video.tsx somebody (or a model) wrote: it is code, built to be rendered, and never rewritten as JSON.
// `props.json` may also hold `narration` (the voice's and captions' scenes, laid over any video by the build) and `content` (the script of a code video).
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export type DocKind = 'json' | 'data' | 'code' | 'none';
export type ProjectProps = { composition?: Record<string, any>; narration?: Record<string, any>; content?: unknown; config?: Record<string, any>; [key: string]: unknown };

/** The generated viewer: scenes are data in props.json. */
export const viewerSource = [
  '// Written by MotionRender: this video\'s scenes are the data in props.json, drawn by the shared view. Edit props.json, or replace this file with your own components.',
  "import { CompositionView, compositionAudio, compositionConfig } from 'motionrender/react';",
  "import props from './props.json';",
  'const composition = props.composition as any;',
  'export const config = compositionConfig(composition);',
  'export const layers = compositionAudio(composition);',
  'export default function Video() { return <CompositionView composition={composition} />; }',
  '',
].join('\n');

/**
 * The viewer for a composition with footage: each scene is a Sequence drawing its layers with Layers, which turns video and audio layers into Video and Audio
 * (so discovery finds them in the whole video's time). The sounds are not exported separately here, as the plain viewer does.
 */
export const footageSource = [
  '// Written by MotionRender: this video\'s scenes (footage, captions) are the data in props.json, drawn by the shared view. Edit props.json, or replace this file with your own components.',
  "import { Layers, Sequence, compositionConfig } from 'motionrender/react';",
  "import props from './props.json';",
  'const composition = props.composition as any;',
  'export const config = compositionConfig(composition);',
  'export default function Video() {',
  '  return <>{composition.scenes.map((scene: any) => (',
  '    <Sequence key={scene.id} from={scene.startFrame ?? 0} durationInFrames={scene.durationFrames}>',
  '      <Layers items={scene.layers} camera={scene.camera} grade={scene.grade} transition={scene.transitionIn} />',
  '    </Sequence>))}</>;',
  '}',
  '',
].join('\n');

export const hasFootage = (composition: any): boolean => {
  const walk = (layers: any[]): boolean => (layers ?? []).some(layer => layer.type === 'video' || (layer.children && walk(layer.children)));
  return (composition?.scenes ?? []).some((scene: any) => walk(scene.layers));
};

/** The generated viewer a composition needs. */
export const viewerFor = (composition: any): string => (hasFootage(composition) ? footageSource : viewerSource);

const normal = (text: string) => text.replace(/\r\n/g, '\n');
/** Whether a video.tsx is one of the generated viewers (so its scenes are data and safe to run anywhere) rather than code somebody wrote. */
export const isGeneratedViewer = (source: string): boolean => [viewerSource, footageSource].some(viewer => normal(source) === viewer);

export const readTextIfAny = (file: string) => readFile(file, 'utf8').then(text => text.replace(/^﻿/, ''), () => undefined);
export async function readPropsFile(dir: string): Promise<ProjectProps> {
  const text = await readTextIfAny(join(dir, 'props.json'));
  try { return text ? JSON.parse(text) : {}; } catch { return {}; }
}

/** What a folder's video is, read from the files in it. */
export async function documentKind(dir: string): Promise<DocKind> {
  const source = await readTextIfAny(join(dir, 'video.tsx'));
  if (source !== undefined) {
    if (!isGeneratedViewer(source)) return 'code';
    const props = await readPropsFile(dir);
    return props.composition ? 'data' : 'code';
  }
  return (await readTextIfAny(join(dir, 'composition.json'))) !== undefined ? 'json' : 'none';
}

/** A data project's composition as the studio reads it: the scenes in props.json with the narration block laid over them. */
export function overlayNarration(composition: Record<string, any>, narration?: Record<string, any>): Record<string, any> {
  if (!narration) return composition;
  const next = JSON.parse(JSON.stringify(composition)), ids = new Set((narration.scenes ?? []).map((scene: any) => scene?.id));
  next.scenes = [...(next.scenes ?? []).filter((scene: any) => !ids.has(scene?.id)), ...JSON.parse(JSON.stringify(narration.scenes ?? []))];
  const owned = new Set((narration.assets ?? []).map((asset: any) => asset?.id));
  next.assets = [...(next.assets ?? []).filter((asset: any) => !owned.has(asset?.id)), ...JSON.parse(JSON.stringify(narration.assets ?? []))];
  if (Number(narration.durationFrames) > Number(next.durationFrames)) next.durationFrames = Number(narration.durationFrames);
  if (narration.export) next.export = { ...(next.export ?? {}), ...narration.export };
  return next;
}

/** The reverse, for a write: the narration's own scenes and assets come back out, so the data stays the video without its voice. */
export function stripNarration(merged: Record<string, any>, narration?: Record<string, any>, before?: Record<string, any>): Record<string, any> {
  if (!narration) return merged;
  const next = JSON.parse(JSON.stringify(merged)), ids = new Set((narration.scenes ?? []).map((scene: any) => scene?.id));
  next.scenes = (next.scenes ?? []).filter((scene: any) => !ids.has(scene?.id));
  const owned = new Set((narration.assets ?? []).map((asset: any) => asset?.id));
  next.assets = (next.assets ?? []).filter((asset: any) => !owned.has(asset?.id));
  // An unchanged length is the data's own; the merged one only grew to fit the voice.
  const merged_ = overlayNarration(before ?? {}, narration);
  if (before && next.durationFrames === merged_.durationFrames) next.durationFrames = before.durationFrames;
  // The voice's loudness target is the block's, not the data's.
  if (before) { if (before.export === undefined) delete next.export; else next.export = before.export; }
  return next;
}

/**
 * The narration block for props.json from what `narrate` (or `captionAudio`) made: the scenes and assets it added to the composition, and the length and loudness
 * the voice needs. Re-narrating replaces the earlier block's scenes of the same id.
 */
export function narrationBlock(narrated: { scenes: any[]; assets?: any[]; durationFrames: number; export?: any }, previous?: Record<string, any>): Record<string, any> {
  const own = (scene: any) => scene.id === 'narration' || scene.id === 'captions';
  const scenes = JSON.parse(JSON.stringify(narrated.scenes.filter(own)));
  const kept = (previous?.scenes ?? []).filter((scene: any) => !scenes.some((next: any) => next.id === scene.id));
  const assets = JSON.parse(JSON.stringify((narrated.assets ?? []).filter((asset: any) => asset.id === 'narration' || asset.id === 'narration-captions')));
  const keptAssets = (previous?.assets ?? []).filter((asset: any) => !assets.some((next: any) => next.id === asset.id));
  return { scenes: [...kept, ...scenes], assets: [...keptAssets, ...assets], durationFrames: narrated.durationFrames, export: { loudness: narrated.export?.loudness ?? -16 } };
}
