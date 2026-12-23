// composition.json is no longer a video format MotionRender renders: a video is a video.tsx. This is the way out for a project that still has one: `mr convert composition.json`
// writes video.tsx + props.json beside it (the scenes become data in props.json, drawn by a small generated viewer), and everything that accepts a video accepts that.
// It refuses, and writes nothing, when the viewer cannot draw something the composition uses: a conversion must not lose anything silently.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { loadComposition } from '@ove/core';
import { describeError } from '@ove/schema';
import { explainerRemoved, planRemoved } from './removed';
import { writeReactProject } from './video-project';

/** What kind of old video file a parsed JSON is: explainer scripts have scenes with a `kind` and no layers, plans say `kind: "video-plan"`. */
export function oldFileKind(raw: any): 'composition' | 'explainer' | 'video-plan' | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  if (raw.kind === 'video-plan') return 'video-plan';
  if ('topic' in raw || (Array.isArray(raw.scenes) && raw.scenes.length > 0 && raw.scenes.every((scene: any) => typeof scene?.kind === 'string' && !('layers' in scene)))) return 'explainer';
  return 'version' in raw ? 'composition' : undefined;
}
/** True for the parsed contents of an old composition file. */
export const isCompositionRaw = (raw: unknown): boolean => oldFileKind(raw) === 'composition';

/** What to tell someone who gives a composition.json to a command that no longer takes one. */
export const compositionRefusal = (file: string): string =>
  `${basename(file)} is a composition.json, which MotionRender no longer renders: a video is a video.tsx. Convert it once with: mr convert ${file}  (it writes video.tsx and props.json beside it and leaves the old file alone).`;

/** Reads a JSON file and throws the refusal when it is a composition; returns the parsed JSON otherwise. */
export async function readNonComposition(file: string): Promise<unknown> {
  const raw = JSON.parse((await readFile(file, 'utf8')).replace(/^﻿/, ''));
  if (isCompositionRaw(raw)) throw new Error(compositionRefusal(file));
  return raw;
}

export type Converted = { dir: string; source: string; props: string; notes: string[] };

/** composition.json -> video.tsx + props.json in the same folder. The original is not touched. */
export async function convertComposition(file: string, options: { force?: boolean } = {}): Promise<Converted> {
  const path = resolve(file), dir = dirname(path), notes: string[] = [];
  const raw = JSON.parse((await readFile(path, 'utf8')).replace(/^﻿/, ''));
  if (!isCompositionRaw(raw)) throw new Error(`${basename(path)} is not a composition.json (a video, with scenes made of layers)`);
  if (!options.force && (existsSync(resolve(dir, 'video.tsx')) || existsSync(resolve(dir, 'props.json')))) throw new Error(`${dir} already has a video.tsx or props.json: nothing was written. Pass --force to replace them, or convert into an empty folder.`);
  const variables = Object.keys((raw as { variables?: object }).variables ?? {});
  let composition;
  try { composition = loadComposition(raw as never); } catch (error) { throw new Error(`${basename(path)} does not load${variables.length ? ' (it has variables that need a value: batch rows are props now, so give them defaults first)' : ''}:\n${describeError(error)}`); }
  if (variables.length) notes.push(`Its variables (${variables.join(', ')}) were resolved with their defaults. A video.tsx takes props instead: \`config.props\` are the defaults, \`mr render video.tsx --batch rows.json\` renders one video per row.`);
  // Variables and components were applied when it loaded: what is left is plain scenes and layers. (An expression the loader could not resolve is still refused by the viewer check.)
  const { variables: _variables, components: _components, ...resolved } = composition as unknown as Record<string, unknown>;
  const written = await writeReactProject(dir, resolved as unknown as typeof composition, { force: true });
  if (written.unsupported.length) throw new Error(`Nothing was written: the generated viewer cannot draw yet: ${written.unsupported.join(', ')}. Rewrite that part by hand as a video.tsx (or remove it from the composition first).`);
  const done = written as Extract<typeof written, { source: string }>;
  notes.push(`Delete ${basename(path)} when you have checked the result: mr make ${basename(done.source)}`);
  return { dir: done.dir, source: done.source, props: done.props, notes };
}

/** Why a file that is not a video.tsx cannot be made: what it is, and what to do instead. */
export async function refusalFor(file: string): Promise<string> {
  if (/\.md$/i.test(file)) return planRemoved;
  let raw: unknown;
  try { raw = JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, '')); } catch (error) { return (error as Error).message; }
  const kind = oldFileKind(raw);
  return kind === 'composition' ? compositionRefusal(file) : kind === 'explainer' ? explainerRemoved : kind === 'video-plan' ? planRemoved : `${basename(file)} is not a video. A video is a video.tsx: mr init <dir> starts one.`;
}
