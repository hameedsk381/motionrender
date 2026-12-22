// A video made of blocks, from the command line: `mr init <dir> --blocks` starts one, `mr add <block> <dir>` puts a block in it. The video is props.json (a theme and a list of block
// instances: { block, props, frames }) and a generated video.tsx that draws it with BlockProject; there is no composition.json and no JSON template language. To change a block's
// drawing, copy its source into a project of your own (`mr add <block>` in a folder that is not a block project) and edit that.
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { explainerLooks } from '@ove/schema';
import { blocksSource } from '@ove/storage';
import { setupAgents } from './agent-setup';
import { blockCatalog, type BlockInfo } from './blocks';
import { readProps, writeProps } from './video-project';

const sizes: Record<string, [number, number]> = { '9:16': [1080, 1920], '16:9': [1920, 1080], '1:1': [1080, 1080], '4:5': [1080, 1350] };

/** Whether a folder holds a video made of blocks. */
export async function isBlockProject(dir: string): Promise<boolean> {
  const props = await readProps(resolve(dir));
  return !!props.blocks && typeof props.blocks === 'object' && Array.isArray((props.blocks as { scenes?: unknown }).scenes);
}

const findInfo = (id: string): BlockInfo => {
  const block = blockCatalog().find(candidate => candidate.id === id);
  if (!block) throw new Error(`No block "${id}". \`mr blocks\` lists them: ${blockCatalog().map(candidate => candidate.id).join(', ')}`);
  return block;
};

/** A prop typed as its param says (the command line gives text). Refuses a prop the block does not have, and names the ones it does. */
function coerce(block: BlockInfo, set: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, text] of Object.entries(set)) {
    const param = block.params?.[name];
    if (!param) throw new Error(`${block.id} has no prop "${name}". Its props: ${Object.keys(block.params ?? {}).join(', ') || 'none'}`);
    if (param.type === 'number') { const value = Number(text); if (!Number.isFinite(value)) throw new Error(`${name} must be a number, not "${text}"`); out[name] = value; }
    else if (param.type === 'list') { try { out[name] = JSON.parse(text); } catch { throw new Error(`${name} is a list: give it as JSON, e.g. --set '${name}=[...]'`); } }
    else out[name] = text.replace(/\\n/g, '\n');
  }
  return out;
}

export type NewBlockProject = { theme?: string; aspect?: string; force?: boolean; skill?: boolean };

/** A block project's data as a person, an agent or the composer writes it (see BlockProject). */
export type BlockProjectData = { theme: string; scenes: { id?: string; block: string; props?: Record<string, unknown>; frames?: number }[]; overlays?: { id?: string; block: string; props?: Record<string, unknown>; at: number; frames?: number }[] };

/**
 * Writes a block project into `dir`: props.json (the data, with the video's size and speed) and the generated video.tsx that draws it. Every block id and theme is checked against the
 * catalog first, so nothing is written for a project that would not build. Returns the files it wrote.
 */
export async function writeBlockProject(dir: string, project: BlockProjectData, options: { aspect?: string; width?: number; height?: number; fps?: number; name?: string; force?: boolean; skill?: boolean } = {}): Promise<string[]> {
  const target = resolve(dir), size: [number, number] | undefined = options.width && options.height ? [options.width, options.height] : sizes[options.aspect ?? '9:16'];
  if (!size) throw new Error(`--aspect is one of ${Object.keys(sizes).join(', ')}`);
  if (!(explainerLooks as readonly string[]).includes(project.theme)) throw new Error(`No theme "${project.theme}". Looks: ${explainerLooks.join(', ')}`);
  for (const instance of [...project.scenes, ...(project.overlays ?? [])]) findInfo(instance.block);
  if (existsSync(join(target, 'video.tsx')) && !options.force) throw new Error(`${target} already has a video.tsx; pass --force to replace it`);
  await mkdir(join(target, 'assets'), { recursive: true });
  const name = options.name ?? basename(target);
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'video';
  await writeProps(target, { ...(await readProps(target)), blocks: { config: { id, name, width: size[0], height: size[1], fps: options.fps ?? 30 }, ...project } });
  await writeFile(join(target, 'video.tsx'), blocksSource, 'utf8');
  await writeFile(join(target, '.gitignore'), '.motionrender/\nout.mp4\ndraft.mp4\nreview.png\n');
  if (options.skill !== false) await setupAgents(target, { force: true });
  return ['video.tsx', 'props.json', 'assets/', '.gitignore'];
}

/** Writes a new block project into `dir`: one title scene to start from. Returns the files it wrote. */
export async function initBlockProject(dir: string, options: NewBlockProject = {}): Promise<string[]> {
  return writeBlockProject(dir, { theme: options.theme ?? 'ink', scenes: [{ block: 'title-hero' }] }, { aspect: options.aspect, force: options.force, skill: options.skill });
}

export type AddedBlock = { where: 'scenes' | 'overlays'; index: number; frames: number; at?: number; props: Record<string, unknown> };

/** Puts a block in a block project: a scene block at the end (or `index`), an overlay block over the video from `at`. */
export async function addToBlockProject(dir: string, blockId: string, options: { set?: Record<string, string>; frames?: number; at?: number; index?: number; id?: string } = {}): Promise<AddedBlock> {
  const target = resolve(dir), props = await readProps(target), project = props.blocks as { scenes: unknown[]; overlays?: unknown[]; [key: string]: unknown } | undefined;
  if (!project || !Array.isArray(project.scenes)) throw new Error(`${target} is not a block project (props.json has no "blocks")`);
  const block = findInfo(blockId), values = coerce(block, options.set ?? {});
  if (options.frames !== undefined && !(Number.isInteger(options.frames) && options.frames >= 1)) throw new Error('--frames needs a whole number of frames, 1 or more');
  const instance: Record<string, unknown> = { ...(options.id ? { id: options.id } : {}), block: block.id, ...(Object.keys(values).length ? { props: values } : {}), ...(options.frames !== undefined ? { frames: options.frames } : {}) };
  const frames = options.frames ?? block.durationFrames;
  let where: AddedBlock['where'], index: number;
  if (block.kind === 'overlay') {
    where = 'overlays'; project.overlays = project.overlays ?? []; instance.at = options.at ?? 0;
    project.overlays.push(instance); index = project.overlays.length - 1;
  } else {
    where = 'scenes';
    index = options.index === undefined ? project.scenes.length : Math.max(0, Math.min(project.scenes.length, options.index));
    project.scenes.splice(index, 0, instance);
  }
  await writeProps(target, { ...props, blocks: project });
  return { where, index, frames, ...(where === 'overlays' ? { at: Number(instance.at) } : {}), props: values };
}

/** Sets the theme of a block project (a look by name). */
export async function setBlockProjectTheme(dir: string, theme: string): Promise<void> {
  const target = resolve(dir), props = await readProps(target);
  if (!props.blocks) throw new Error(`${target} is not a block project`);
  if (!(explainerLooks as readonly string[]).includes(theme)) throw new Error(`No theme "${theme}". Looks: ${explainerLooks.join(', ')}`);
  await writeProps(target, { ...props, blocks: { ...(props.blocks as object), theme } });
}

export const readBlockProject = async (dir: string): Promise<unknown> => (await readProps(resolve(dir))).blocks;
