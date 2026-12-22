// A video made of blocks, as data: a theme and a list of block instances, each with the props it was filled in with and how long it lasts. This is what a studio, an agent or the composer
// edits (it is plain JSON in props.json); `BlockProject` draws it by putting each block in its own Sequence, one after another, under the theme. A block can also be an overlay: it
// sits over the video from a frame, for as long as it lasts, and is drawn above the scenes.
//
//   { "theme": "ink", "scenes": [ { "block": "title-hero", "props": { "headline": "Fresh roasted" } }, { "block": "big-stat", "props": { "value": "48 h" }, "frames": 75 } ] }
//
// The video's own size, speed and length come from `blockProjectConfig`: the length is the scenes added up.
import { createElement, type ReactElement } from 'react';
import { Sequence, Series, ThemeProvider, type ThemeTokens } from '@ove/react';
import { blocks } from './registry';

export type BlockInstance = {
  /** A name for this instance (a Sequence's name, so a reviewer and the manifest see it as a scene). Default: the block's id and its place. */ id?: string;
  /** The block's id (`mr blocks` lists them). */ block: string;
  /** What the block is filled in with: its params by name. Left out, a block's own defaults show. */ props?: Record<string, unknown>;
  /** How long it lasts, in frames. Default: the block's own length. */ frames?: number;
};
export type BlockOverlay = BlockInstance & { /** The video frame it appears at. */ at: number };
export type BlockProjectData = { /** The video's own size and speed: `{ width, height, fps, id, name, background }`. Default 1080 x 1920 at 30 fps. */ config?: { id?: string; name?: string; width?: number; height?: number; fps?: number; background?: unknown; [key: string]: unknown }; /** A look by name (`ink`, `swiss`…) or tokens; anything left out comes from the default theme. */ theme?: string | Partial<ThemeTokens>; scenes: BlockInstance[]; overlays?: BlockOverlay[] };

type Registered = (typeof blocks)[number];
export const findBlock = (id: string): Registered | undefined => blocks.find(block => block.id === id);
const need = (id: string): Registered => {
  const block = findBlock(id);
  if (!block) throw new Error(`No block "${id}". Blocks: ${blocks.map(candidate => candidate.id).join(', ')}`);
  return block;
};
/** How long an instance lasts: what it says, else its block's own length. */
export const instanceFrames = (instance: BlockInstance): number => Math.max(1, Math.round(instance.frames ?? need(instance.block).durationFrames));
/** The video's length: its scenes one after another. */
export const blockProjectFrames = (project: BlockProjectData): number => Math.max(1, project.scenes.reduce((total, scene) => total + instanceFrames(scene), 0));

/** A video's `config` for a block project: its size and speed (from `project.config`, default 1080 x 1920 at 30 fps) and its length from the scenes. */
export function blockProjectConfig(project: BlockProjectData): Record<string, unknown> {
  return { id: 'blocks', name: 'Blocks', width: 1080, height: 1920, fps: 30, ...(project.config ?? {}), durationInFrames: blockProjectFrames(project) };
}

const drawn = (instance: BlockInstance, key: string, name: string) => createElement(need(instance.block).Component as never, { key, ...(instance.props ?? {}) } as never);

/** The blocks of a project, in order, under its theme. */
export function BlockProject({ project }: { project: BlockProjectData }): ReactElement {
  const overlays = project.overlays ?? [];
  return createElement(ThemeProvider, { theme: (project.theme ?? {}) as Parameters<typeof ThemeProvider>[0]['theme'] },   // a name that is not a look throws, saying which looks there are
    createElement(Series, null, project.scenes.map((scene, index) => {
      const name = scene.id ?? `${scene.block}-${index + 1}`;
      return createElement(Series.Sequence, { key: name, name, durationInFrames: instanceFrames(scene) }, drawn(scene, name, name));
    })),
    overlays.map((overlay, index) => {
      const key = overlay.id ?? `${overlay.block}-overlay-${index + 1}`;
      // Not named: an overlay is not a scene, so it must not appear as a cut in the video's scenes.
      return createElement(Sequence, { key, from: overlay.at, durationInFrames: instanceFrames(overlay) }, drawn(overlay, key, key));
    }));
}
