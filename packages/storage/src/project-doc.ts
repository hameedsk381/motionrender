// What a project's document is. A project is a folder; its video is one of
//   json  composition.json (the older shape, kept readable until the JSON model is removed),
//   data  video.tsx + props.json: the scenes are data in props.json (`composition`) and video.tsx is the generated viewer that draws them, so the studio edits the data,
//   code  a video.tsx somebody (or a model) wrote: it is code, built to be rendered, and never rewritten as JSON.
// `props.json` may also hold `narration` (the voice's and captions' scenes, laid over any video by the build) and `content` (the script of a code video).
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export type DocKind = 'json' | 'data' | 'blocks' | 'code' | 'none';
export type ProjectProps = { composition?: Record<string, any>; blocks?: unknown; narration?: Record<string, any>; content?: unknown; config?: Record<string, any>; [key: string]: unknown };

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

/**
 * The viewer for a video made of blocks: `props.blocks` is a theme and a list of block instances (see BlockProject), drawn one after another under the theme. A studio, an agent or
 * the composer edits that data; this file only reads it.
 */
export const blocksSource = [
  '// Written by MotionRender: this video is a list of blocks, the data in props.json ("blocks"), drawn by BlockProject. Edit props.json, or replace this file with your own components.',
  "import { BlockProject, blockProjectConfig } from 'motionrender/blocks';",
  "import props from './props.json';",
  'const project = props.blocks as any;',
  'export const config = blockProjectConfig(project);',
  'export default function Video() { return <BlockProject project={project} />; }',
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
export const isGeneratedViewer = (source: string): boolean => [viewerSource, footageSource, blocksSource].some(viewer => normal(source) === viewer);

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
    return normal(source) === blocksSource && isBlocksData(props.blocks) ? 'blocks' : props.composition ? 'data' : 'code';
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

// ---- A video made of blocks (props.blocks): the instance list the studio edits. The block catalog (what each block is, its params, its default length) comes from the host. ----

export type BlockMeta = { id: string; name?: string; description?: string; kind?: string; durationFrames?: number; params?: Record<string, { type?: string; default?: unknown; description?: string }> };
export type BlockInstanceData = { id?: string; block: string; props?: Record<string, unknown>; frames?: number; at?: number };
export type BlocksData = { config?: Record<string, any>; theme?: string | Record<string, unknown>; scenes: BlockInstanceData[]; overlays?: BlockInstanceData[] };

/** A new block project's data: one title scene to start from. */
export const newBlocksData = (name: string, width: number, height: number, fps: number, theme = 'ink'): BlocksData => ({
  config: { id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'video', name, width, height, fps }, theme, scenes: [{ block: 'title-hero' }] });

export const isBlocksData = (value: unknown): value is BlocksData => !!value && typeof value === 'object' && Array.isArray((value as BlocksData).scenes);

/** `scenes[2]` or `overlays[0]`: which instance a studio request means. */
export function parseBlockPath(path: string): { where: 'scenes' | 'overlays'; index: number } {
  const match = /^(scenes|overlays)\[(\d+)\]$/.exec(String(path));
  if (!match) throw new Error(`"${path}" is not a block of this video (scenes[0], overlays[0]…)`);
  return { where: match[1] as 'scenes' | 'overlays', index: Number(match[2]) };
}
const listOf = (blocks: BlocksData, where: 'scenes' | 'overlays') => (where === 'scenes' ? blocks.scenes : (blocks.overlays ??= []));
const metaOf = (catalog: BlockMeta[], id: string) => {
  const found = catalog.find(block => block.id === id);
  if (!found) throw new Error(`No block "${id}". Blocks: ${catalog.map(block => block.id).join(', ')}`);
  return found;
};
const instanceAt = (blocks: BlocksData, path: string) => {
  const { where, index } = parseBlockPath(path), instance = listOf(blocks, where)[index];
  if (!instance) throw new Error(`There is no ${path} in this video`);
  return { where, index, instance };
};
/** How long an instance lasts: what it says, else its block's length. */
export const instanceLength = (instance: BlockInstanceData, catalog: BlockMeta[]): number => Math.max(1, Math.round(instance.frames ?? catalog.find(block => block.id === instance.block)?.durationFrames ?? 60));

/** The scenes and overlays as a list for the editor: where each starts and how long it lasts. */
export function blockList(blocks: BlocksData, catalog: BlockMeta[]) {
  let start = 0;
  const scenes = blocks.scenes.map((instance, index) => {
    const frames = instanceLength(instance, catalog), item = { path: `scenes[${index}]`, where: 'scenes' as const, index, id: instance.id ?? `${instance.block}-${index + 1}`, block: instance.block, name: metaOf0(catalog, instance.block), startFrame: start, frames };
    start += frames; return item;
  });
  const overlays = (blocks.overlays ?? []).map((instance, index) => ({ path: `overlays[${index}]`, where: 'overlays' as const, index, id: instance.id ?? `${instance.block}-overlay-${index + 1}`, block: instance.block, name: metaOf0(catalog, instance.block), startFrame: Number(instance.at ?? 0), frames: instanceLength(instance, catalog) }));
  return { items: [...scenes, ...overlays], durationFrames: Math.max(1, start) };
}
const metaOf0 = (catalog: BlockMeta[], id: string) => catalog.find(block => block.id === id)?.name ?? id;

/** The settings of each placed block with their value, type and default (what `detail.blocks` shows): only the kinds a form can edit. */
export function blockSlots(blocks: BlocksData, catalog: BlockMeta[]) {
  const slots: any[] = [], list = blockList(blocks, catalog).items;
  for (const item of list) {
    const instance = listOf(blocks, item.where)[item.index]!, meta = catalog.find(block => block.id === instance.block);
    const params = Object.entries(meta?.params ?? {}).filter(([, decl]) => ['string', 'number', 'boolean', 'color'].includes(String(decl?.type)))
      .map(([name, decl]) => ({ name, type: String(decl.type), description: decl.description, default: decl.default, value: instance.props?.[name] ?? decl.default }));
    if (params.length) slots.push({ path: item.path, scene: item.id, id: item.id, component: instance.block, description: meta?.description, params });
  }
  return slots;
}

const coerceValue = (type: string | undefined, value: unknown) => (type === 'number' ? (Number.isFinite(Number(value)) ? Number(value) : (() => { throw new Error(`"${value}" is not a number`); })()) : type === 'boolean' ? value === true || value === 'true' : value);

/** Puts a block in the video: a scene block after `index` (default: at the end), an overlay from frame `at`. */
export function addBlockInstance(blocks: BlocksData, catalog: BlockMeta[], blockId: string, options: { at?: number; frames?: number; set?: Record<string, unknown>; index?: number } = {}): { where: 'scenes' | 'overlays'; index: number } {
  const meta = metaOf(catalog, blockId), values: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(options.set ?? {})) {
    const decl = meta.params?.[name]; if (!decl) throw new Error(`${blockId} has no setting "${name}"`);
    values[name] = coerceValue(decl.type, value);
  }
  const instance: BlockInstanceData = { block: blockId, ...(Object.keys(values).length ? { props: values } : {}), ...(options.frames !== undefined ? { frames: Math.round(options.frames) } : {}) };
  if (meta.kind === 'overlay') { instance.at = Math.round(options.at ?? 0); const list = listOf(blocks, 'overlays'); list.push(instance); return { where: 'overlays', index: list.length - 1 }; }
  const at = options.index === undefined ? blocks.scenes.length : Math.max(0, Math.min(blocks.scenes.length, options.index));
  blocks.scenes.splice(at, 0, instance);
  return { where: 'scenes', index: at };
}

/** Changes the settings of one placed block, checked against its declaration. */
export function setBlockInstanceProps(blocks: BlocksData, catalog: BlockMeta[], path: string, values: Record<string, unknown>): void {
  const { instance } = instanceAt(blocks, path), meta = metaOf(catalog, instance.block);
  const next = { ...(instance.props ?? {}) };
  for (const [name, value] of Object.entries(values)) {
    const decl = meta.params?.[name]; if (!decl) throw new Error(`"${instance.block}" has no setting "${name}"`);
    next[name] = coerceValue(decl.type, value);
  }
  instance.props = next;
}

export function removeBlockInstance(blocks: BlocksData, path: string): void {
  const { where, index } = instanceAt(blocks, path);
  if (where === 'scenes' && blocks.scenes.length <= 1) throw new Error('A video keeps at least one scene');
  listOf(blocks, where).splice(index, 1);
}

/** Moves a scene to another place in the order (an overlay's place is its frame, so it is not moved this way). */
export function moveBlockInstance(blocks: BlocksData, path: string, to: number): void {
  const { where, index } = instanceAt(blocks, path);
  if (where !== 'scenes') throw new Error('Overlays are placed by their frame, not their order');
  const target = Math.max(0, Math.min(blocks.scenes.length - 1, Math.round(to)));
  const [item] = blocks.scenes.splice(index, 1); blocks.scenes.splice(target, 0, item!);
}

/** A composition-shaped summary of a block project (size, length, one empty scene per block), for lists and metadata where nothing is drawn. */
export function blocksSummary(blocks: BlocksData, catalog: BlockMeta[]): Record<string, any> {
  const { items, durationFrames } = blockList(blocks, catalog), config = blocks.config ?? {};
  return { version: '1.0', id: config.id ?? 'blocks', name: config.name ?? 'Blocks', width: config.width ?? 1080, height: config.height ?? 1920, fps: config.fps ?? 30, durationFrames,
    scenes: items.filter(item => item.where === 'scenes').map(item => ({ id: item.id, name: item.id, startFrame: item.startFrame, durationFrames: item.frames, layers: [] })) };
}
