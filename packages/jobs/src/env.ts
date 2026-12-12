import { existsSync, statSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, resolve } from 'node:path';
import { assertSourcesConfined, ensureBaseline, listRevisions, saveRevision, type AiProvider, type ComposeOptions, type Revision, type NarrateOptions, type NarrateResult, type RevisionMeta, type SmartMode, type SmartResult } from '@ove/ai';
import { attachCaptions, loadComposition, type Composition } from '@ove/core';
import type { FsProjectStore, Principal, StoredAsset } from '@ove/storage';
import { folderName, optionalText, textOf } from './input';

/** How a job names, finds and describes files. The local implementation maps names to folders on disk; a worker maps them to a scratch folder. */
export interface JobPaths {
  /** A path inside the requester's space (relative values resolve from `base`). */
  resolve(value: string, label: string, base?: string): string;
  /** `project/path` style name of a file, as shown to people. */
  relative(file: string): string;
  urlFor(file: string): string;
  /** The requester's tenant id — job-side keys (object storage, external services) must be prefixed with it. */
  tenantId: string;
  /** The project a file belongs to. */
  idOf(file: string): string;
  projectDir(value: unknown, brief: string): string;
  fileInside(value: unknown, label: string): string;
  /** What a job reports about a file it made. */
  resultFile(file: string): { file: string; relative: string; url: string };
  readJson(file: string): Promise<any>;
  loadForRender(file: string): Promise<{ raw: any; composition: Composition; baseDir: string }>;
  /** With `meta` the change is kept as a numbered revision, which is returned. */
  writeComposition(file: string, composition: Composition, meta?: RevisionMeta): Promise<Revision | undefined>;
  /** Records narration or captions a job made: a React video keeps them beside its data (props.json), a composition.json is rewritten with them. */
  writeNarration(file: string, composition: Composition, meta?: RevisionMeta): Promise<Revision | undefined>;
}

/** Work the job code does not own: choosing how a video is made and drawing a thumbnail depend on what ships with the command line. */
export type JobCapabilities = {
  /**
   * Saves what a compose, explainer or import job made as a project in its folder: a React video (video.tsx + props.json, with the voice as props' narration) where the
   * view can draw it, composition.json where it cannot yet. Without it the job writes composition.json. Returns the file to name (video.tsx or composition.json).
   */
  saveProject?(dir: string, made: { composition: Composition; /** The composition with the voice in it, when there is one. */ narrated?: Composition; source?: unknown; route?: string }, options: { force?: boolean; json?: boolean }): Promise<{ file: string; react: boolean; warnings: string[] }>;
  /** The host's router over the shared catalogue (@ove/ai's composeSmart). */
  composeSmart(provider: AiProvider, options: ComposeOptions, mode: SmartMode, allowReact?: boolean): Promise<SmartResult>;
  narrate(provider: AiProvider, options: NarrateOptions & { brief: string; composition: NonNullable<NarrateOptions['composition']> }): Promise<NarrateResult>;
  makeThumbnail(raw: any, values: Record<string, unknown>, baseDir: string, options: { frame?: number; title?: string; width?: number }): Promise<{ png: Buffer; frame: number; width: number; height: number }>;
};

export type JobEnv = {
  who: Principal;
  paths: JobPaths;
  /** The AI provider, or the reason there is none. */
  provider(): AiProvider;
  /** Who made a revision, for the history. */
  providerInfo(): { provider?: string; model?: string };
  capabilities: JobCapabilities;
  /** The pictures, video and audio a project holds. */
  assets(projectId: string): Promise<StoredAsset[]>;
  /** Only where people may name files anywhere on their own machine (the local studio). Hosted use leaves it out, and jobs that need it refuse. */
  local?: { inputFile(value: unknown, label: string, extensions: string[]): string };
};

/**
 * Paths for the folder store: every name is resolved inside the principal's space. With `confine`, a composition may only
 * use files from its own project: it is refused before anything is drawn, because a render reads whatever a source names.
 * Hosted use sets it; the local studio, where people reference files anywhere on their own machine, does not.
 */
const isReact = (file: string) => /\.[jt]sx$/i.test(file);
export function createFsPaths(store: FsProjectStore, who: Principal, info: () => { provider?: string; model?: string } = () => ({}), options: { confine?: boolean } = {}): JobPaths {
  const relative = (file: string) => store.relative(who, file);
  const resolveIn = (value: string, label: string, base?: string) => store.resolve(who, value, label, base);
  const readJsonFile = async (file: string) => JSON.parse((await readFile(file, 'utf8')).replace(/^﻿/, ''));
  const readJson = async (file: string) => (/\.[jt]sx$/i.test(file) ? store.readDoc(dirname(file)) : readJsonFile(file));
  // A video named as composition.json (or its folder's props.json) is the project's video.tsx when the project is a React video.
  const documentOf = (file: string) => {
    // A project's folder names its video.
    if (existsSync(file) && statSync(file).isDirectory()) return existsSync(resolve(file, 'video.tsx')) ? resolve(file, 'video.tsx') : resolve(file, 'composition.json');
    const dir = dirname(file), name = basename(file);
    if ((name === 'composition.json' || name === 'props.json') && !existsSync(resolve(dir, 'composition.json')) && existsSync(resolve(dir, 'video.tsx'))) return resolve(dir, 'video.tsx');
    return file;
  };
  const paths: JobPaths = {
    tenantId: who.tenantId,
    resolve: resolveIn, relative,
    urlFor: file => '/files/' + relative(file).split('/').map(encodeURIComponent).join('/'),
    idOf: file => relative(file).split('/')[0]!,
    projectDir: (value, brief) => resolveIn(optionalText(value) ?? folderName(brief), 'folder'),
    fileInside: (value, label) => (label === 'composition' ? documentOf(resolveIn(textOf(value, label), label)) : resolveIn(textOf(value, label), label)),
    resultFile: file => ({ file, relative: relative(file), url: paths.urlFor(file) }),
    readJson,
    async loadForRender(file) {
      let raw: any;
      if (isReact(file)) {
        // A React video is built to be drawn. Hosted, only the generated viewer runs (scene data); a video.tsx somebody wrote is code and is refused.
        if (options.confine && await store.kind(who, paths.idOf(file)) === 'code') throw new Error('This video is code (video.tsx); code is only rendered where the studio runs on your own machine');
        raw = await store.readBuilt(dirname(file));
      } else raw = await readJson(file);
      const baseDir = dirname(file), loaded = loadComposition(raw);
      if (options.confine) assertSourcesConfined(loaded);
      const composition = await attachCaptions(loaded, baseDir) as Composition;
      if (options.confine) assertSourcesConfined(composition);
      return { raw, composition, baseDir };
    },
    // With `meta`, the change is kept as a numbered revision (and what was there before, the first time).
    async writeComposition(file, composition, meta) {
      if (isReact(file)) {
        await store.writeDoc(dirname(file), composition, meta ? { ...info(), ...meta } : undefined);
        return meta ? (await listRevisions(documentOf(file))).at(-1) : undefined;
      }
      if (meta) await ensureBaseline(file);
      await writeFile(file, JSON.stringify({ $schema: './composition.schema.json', ...composition }, null, 2) + '\n');
      return meta ? saveRevision(file, { ...info(), ...meta }) : undefined;
    },
    async writeNarration(file, composition, meta) {
      if (!isReact(file)) return paths.writeComposition(file, composition, meta);
      await store.writeNarration(dirname(file), composition, meta ? { ...info(), ...meta } : undefined);
      return meta ? (await listRevisions(file)).at(-1) : undefined;
    },
  };
  return paths;
}

/** Files you already have may be anywhere on disk, but only the kinds the job uses: audio is sent to the provider, rows are read as data. */
export function localInputFile(value: unknown, label: string, extensions: string[]): string {
  const text = textOf(value, label), file = isAbsolute(text) ? resolve(text) : resolve(process.cwd(), text);
  if (!extensions.includes(extname(file).toLowerCase())) throw new Error(`${label} must be a ${extensions.join(', ')} file`);
  return file;
}
