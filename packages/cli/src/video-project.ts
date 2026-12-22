// A composed video is a folder: `video.tsx` (the video), `props.json` (the data a person or an agent edits) and `assets/`. There is no composition.json.
//
//   props.json = { composition?, narration?, content? }
//     composition  the scenes as data, for a video this tool generated from a brief: video.tsx is then a small file that draws them with the shared
//                  view (CompositionView), so the data, not code a model wrote, is what refine edits.
//     narration    the spoken line's and the captions' scenes and assets; the build lays them over the video whatever the component is (see applyPropsFile).
//     content      the script behind a model-written video.tsx (a generated one keeps it in composition.content).
//
// Everything here works on the folder or on video.tsx, and builds in memory (`buildVideoSource`) when it needs a composition for a check or a render.
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { loadComposition, type Composition } from '@ove/core';
import { parseCaptions } from '@ove/schema';
import { hasFootage, narrationBlock, viewerFor, type StoreOptions } from '@ove/storage';
import type { JobCapabilities } from '@ove/jobs';
import { ensureBaseline, extractCode, refineVideo, writeCompositionProject, type AiProvider, type ProjectWriter } from '@ove/ai';
import { unsupportedFeatures, type CompositionData } from '@ove/react';
import { buildVideoSource } from './build';
import { blockCatalog } from './blocks';

export type ProjectProps = { composition?: Record<string, any>; narration?: Record<string, any>; content?: unknown; [key: string]: unknown };

export const propsPathOf = (dir: string) => resolve(dir, 'props.json');

/** `video.tsx` for a folder or a file inside it; a composition.json is the older shape and is left to the commands that still read one. */
export function videoFileOf(target: string): string | undefined {
  const path = resolve(target);
  if (/\.[jt]sx$/i.test(path)) return path;
  if (/\.json$/i.test(path)) return undefined;
  const candidate = resolve(path, 'video.tsx');
  return existsSync(candidate) ? candidate : undefined;
}

export async function readProps(dir: string): Promise<ProjectProps> {
  try { return JSON.parse((await readFile(propsPathOf(dir), 'utf8')).replace(/^﻿/, '')); } catch { return {}; }
}
export async function writeProps(dir: string, props: ProjectProps): Promise<string> {
  await mkdir(resolve(dir), { recursive: true });
  const path = propsPathOf(dir);
  await writeFile(path, JSON.stringify(props, null, 2) + '\n', 'utf8');
  return path;
}

/** The script a project carries: beside a generated video's data, or on its own for a model-written one. */
export const contentOf = (props: ProjectProps) => (props.composition?.content ?? props.content) as any;

/** What the viewer for this composition cannot draw yet: footage is drawn by the footage viewer, so it is not a problem. */
export function viewerProblems(composition: Composition | Record<string, any>): string[] {
  const found = unsupportedFeatures(composition as unknown as CompositionData);
  // A template (variables, components, expressions) is resolved by the JSON loader, which the generated viewer does not have: it stays composition.json.
  const c = composition as any;
  if ((c.variables && Object.keys(c.variables).length) || (c.components && Object.keys(c.components).length) || JSON.stringify(c).includes('{{')) found.push('template variables and components');
  return hasFootage(composition) ? found.filter(problem => !problem.startsWith('video layers')) : found;
}

/** Caption layers that read a file get their lines (with word timings) inline, so the words live in props.json and the view needs no file. */
async function inlineCaptions(dir: string, composition: any): Promise<any> {
  const copy = JSON.parse(JSON.stringify(composition));
  const assets = new Map<string, string>((copy.assets ?? []).map((asset: any) => [asset.id, asset.src]));
  const walk = async (layers: any[]) => { for (const layer of layers ?? []) {
    if (layer.type === 'captions' && !Array.isArray(layer.cues)) {
      const src = assets.get(layer.src) ?? layer.src;
      if (typeof src === 'string' && !/^https?:/i.test(src)) {
        try { layer.cues = parseCaptions(await readFile(resolve(dir, src), 'utf8'), src, Number(layer.maxWords) || 7); } catch { /* left as a file: the problem list says so */ }
      }
    }
    if (layer.children) await walk(layer.children);
  } };
  for (const scene of copy.scenes ?? []) await walk(scene.layers);
  return copy;
}

export type WrittenProject = { dir: string; source: string; props: string; composition: Composition; unsupported: string[] };

/**
 * Writes a composition as a React video: props.json holds the data and video.tsx draws it. Returns what the view cannot draw yet without writing
 * anything (the caller keeps the composition it has), and otherwise the composition as the build reads it back (the proof it builds).
 */
export async function writeReactProject(dir: string, composition: Composition, options: { force?: boolean } = {}): Promise<WrittenProject | { unsupported: string[] }> {
  const target = resolve(dir);
  const data = await inlineCaptions(target, composition);
  const unsupported = viewerProblems(data);
  if (unsupported.length) return { unsupported };
  let existing: string[] = [];
  try { existing = await readdir(target); } catch { /* a new folder */ }
  if (existing.some(name => name !== 'assets') && !options.force) throw new Error(`${target} is not empty; pass --force to write into it anyway`);
  await mkdir(resolve(target, 'assets'), { recursive: true });
  const previous = await readProps(target);
  const props = await writeProps(target, { ...(previous.narration ? { narration: previous.narration } : {}), composition: data });
  const source = resolve(target, 'video.tsx');
  await writeFile(source, viewerFor(data), 'utf8');
  const built = await buildVideoSource(source);
  return { dir: target, source, props, composition: loadComposition(built.raw), unsupported: [] };
}

/** A model-written video.tsx keeps its script in props.json so narration and captions can still derive from it. */
export async function keepContent(dir: string, content: unknown): Promise<void> {
  if (!content) return;
  const props = await readProps(dir);
  if (props.composition) return;
  await writeProps(dir, { ...props, content });
}

/** The composition a project builds into, in memory (nothing is written but the hidden .motionrender folder). */
export async function loadProject(file: string): Promise<{ composition: Composition; raw: any; baseDir: string }> {
  const built = await buildVideoSource(file);
  return { composition: loadComposition(built.raw), raw: built.raw, baseDir: built.baseDir };
}

/** Records a narration result in the project's props. */
export async function applyNarration(dir: string, narrated: Composition): Promise<void> {
  const props = await readProps(dir);
  await writeProps(dir, { ...props, narration: narrationBlock(narrated, props.narration) });
}

/** Removes what a model-writing run leaves beside video.tsx while it works (its intermediate composition and bundle), unless MR_WRITE_COMPOSITION=1 asks to keep them. */
export async function tidyScratch(dir: string): Promise<void> {
  if (process.env.MR_WRITE_COMPOSITION === '1') return;
  for (const name of ['composition.json', 'composition.schema.json', 'video.bundle.js', 'manifest.json']) await rm(join(dir, name), { force: true });
}

const refineSystem = `You edit a React video written for MotionRender (video.tsx, motionrender/react components, every value a pure function of the frame). Apply the user's instruction and reply with the complete corrected video.tsx only, in one fenced tsx block. Keep everything the instruction does not mention exactly as it is, keep the exported config (size, fps, length) unless the instruction changes it, and use only files that are already in the project.`;

/**
 * Edits a model-written video.tsx from an instruction: the model returns the whole file, which must build. A file that does not build is sent back with the
 * error; when no attempt builds, the original is restored and the error is thrown.
 */
export async function refineSource(provider: AiProvider, file: string, instruction: string, options: { maxAttempts?: number; onProgress?: (message: string) => void; signal?: AbortSignal } = {}): Promise<{ attempts: number }> {
  const original = await readFile(file, 'utf8');
  const messages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
    { role: 'system', content: refineSystem },
    { role: 'user', content: `Current video.tsx:\n\`\`\`tsx\n${original}\n\`\`\`\n\nInstruction: ${instruction}` },
  ];
  const max = Math.max(1, options.maxAttempts ?? 3);
  let problem = 'no attempt was made';
  for (let attempt = 1; attempt <= max; attempt++) {
    options.onProgress?.(`Refining ${basename(file)} with ${provider.id} (attempt ${attempt}/${max})…`);
    const reply = await provider.chat(messages as any, { temperature: attempt === 1 ? 0.3 : 0.2, signal: options.signal });
    const code = extractCode(reply);
    await writeFile(file, code, 'utf8');
    try { await buildVideoSource(file); return { attempts: attempt }; }
    catch (error) {
      problem = (error as Error).message;
      messages.push({ role: 'assistant', content: `\`\`\`tsx\n${code}\n\`\`\`` }, { role: 'user', content: `That video.tsx failed to build:\n${problem.slice(0, 1500)}\n\nReply with the complete corrected video.tsx.` });
    }
  }
  await writeFile(file, original, 'utf8');
  throw new Error(`Could not refine ${basename(file)} after ${max} attempt${max === 1 ? '' : 's'}; it is back as it was.\nLast problem:\n${problem}`);
}

/**
 * Saves a composed composition as a project: a React video (props.json + the viewer) where the view can draw it, composition.json where it cannot yet or where
 * `json` asks for one (batch variables stay JSON until rows become props). Returns the file to name, and the composition as the build reads it back.
 */
export async function saveComposed(dir: string, composition: Composition, options: { force?: boolean; json?: boolean; source?: unknown } = {}): Promise<{ file: string; react: boolean; composition: Composition; warnings: string[] }> {
  const warnings: string[] = [];
  const videoPath = resolve(dir, 'video.tsx');
  if (!options.json) {
    await ensureBaseline(videoPath);
    const written = await writeReactProject(dir, composition, { force: options.force });
    if (!written.unsupported.length && 'source' in written) return { file: written.source, react: true, composition: written.composition, warnings };
    warnings.push(`Kept as composition.json, because the React view cannot draw yet: ${written.unsupported.join(', ')}.`);
  }
  await ensureBaseline(resolve(dir, 'composition.json'));
  const files = await writeCompositionProject(dir, composition, { force: options.force, source: options.source });
  return { file: files.composition, react: false, composition, warnings };
}

/**
 * Refines a React video from an instruction. A generated video's scenes (props.json) go to the model as data and come back checked against the schema and
 * the view; a model-written video.tsx is edited as code and must build. Nothing is recorded or kept on failure beyond what refineSource restores.
 */
export async function refineVideoProject(provider: AiProvider, file: string, instruction: string, options: { maxAttempts?: number; review?: boolean; dryRun?: boolean; onProgress?: (message: string) => void } = {}): Promise<{ attempts: number; warnings: string[]; issues: { severity: string; message: string }[]; composition?: Composition }> {
  const dir = dirname(file), props = await readProps(dir);
  if (props.composition) {
    const result = await refineVideo(provider, props.composition as any, { instruction, maxAttempts: options.maxAttempts, review: options.review, baseDir: dir, onProgress: options.onProgress });
    const unsupported = viewerProblems(result.composition as any);
    if (unsupported.length) throw new Error(`The refined video uses what the React view cannot draw yet (${unsupported.join(', ')}); nothing was changed. Ask for something simpler, or edit ${file} by hand.`);
    if (options.dryRun) return { attempts: result.attempts, warnings: result.warnings, issues: result.issues, composition: result.composition };
    await ensureBaseline(file);
    await writeProps(dir, { ...props, composition: result.composition as any });
    await loadProject(file);
    return { attempts: result.attempts, warnings: result.warnings, issues: result.issues };
  }
  if (options.dryRun) throw new Error('--dry-run shows the refined scene data of a generated video; this video.tsx is code, so there is nothing to print before it is written');
  await ensureBaseline(file);
  const { attempts } = await refineSource(provider, file, instruction, { maxAttempts: options.maxAttempts, onProgress: options.onProgress });
  return { attempts, warnings: [], issues: [] };
}

/** The script of a React video project (read from props.json: beside a generated video's data, or on its own for a model-written one). */
export async function projectScript(file: string): Promise<{ name: string; content?: any }> {
  const dir = dirname(resolve(file)), props = await readProps(dir);
  return { name: String(props.composition?.name ?? basename(dir)), content: contentOf(props) };
}
export async function setProjectScript(file: string, content: unknown): Promise<void> {
  const dir = dirname(resolve(file)), props = await readProps(dir);
  await ensureBaseline(resolve(file));
  await writeProps(dir, props.composition ? { ...props, composition: { ...props.composition, content } } : { ...props, content });
}

/** The writer the producers (`edit`, `shorts`, the jobs) are given: a React video (video.tsx + props.json), composition.json only where the view cannot draw it yet. */
export const writeProject: ProjectWriter = async (dir, composition, options) => {
  const saved = await saveComposed(dir, composition, { force: options.force });
  return { dir: resolve(dir), composition: saved.file };
};

/** Builds a video.tsx in memory and returns its composition (for producers that need it back without a composition.json). */
export const loadVideoRaw = async (source: string): Promise<unknown> => (await buildVideoSource(source)).raw;

/** What the studio's jobs are given to save a compose, explainer or import result: the same project the command line writes (see saveComposed). */
export const saveJobProject: NonNullable<JobCapabilities['saveProject']> = async (dir, made, options) => {
  const warnings: string[] = [];
  const videoPath = resolve(dir, 'video.tsx');
  if (made.route === 'react' && existsSync(videoPath) && !(await readProps(dir)).composition) {
    // A video.tsx the model wrote is already in the folder; its scratch files go, its script and voice go in props.json.
    await tidyScratch(dir);
    await keepContent(dir, (made.composition as any).content);
    if (made.narrated) await applyNarration(dir, made.narrated);
    return { file: videoPath, react: true, warnings };
  }
  const saved = await saveComposed(dir, made.composition, { force: options.force, json: options.json, source: made.source });
  warnings.push(...saved.warnings);
  if (saved.react) { if (made.narrated) await applyNarration(dir, made.narrated); }
  else if (made.narrated) await writeCompositionProject(dir, made.narrated, { force: true, source: made.source });
  return { file: saved.file, react: saved.react, warnings };
};

/** What a project store needs from this machine: building a video.tsx, and knowing what the generated viewer cannot draw. */
export const projectStoreOptions: StoreOptions = {
  build: async file => (await buildVideoSource(file)).raw,
  problems: composition => viewerProblems(composition),
  catalog: () => blockCatalog(),
};
