// `mr build video.ts`: runs a file that describes a video in code (see motionrender/builder) and writes the composition JSON it
// produces, checked with the real schema. The JSON is what everything else in OVE reads, so validate, review, render and the Studio
// work on it as usual. A .ts file runs through Node's own type stripping (Node 22.18 or newer) or any loader you start Node with.
// A .tsx or .jsx file is a React video (see motionrender/react): its component is bundled with esbuild into a file the renderer draws
// every frame, and the composition holds one `react` layer pointing at it.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { blocksRemoved } from './removed';
import { basename, dirname, isAbsolute, resolve } from 'node:path';
import type { Plugin } from 'esbuild';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compositionJsonSchema, describeError, loadComposition } from '@ove/core';
import { resolveBuildable, type Buildable } from '@ove/builder';
import { selfClockedLibraries } from './own-clock.js';
import { buildManifest, clipsToLayers, type ManifestMode, type ProgramManifest } from '@ove/program';

/** Bundles a React video: the component for the browser (the render function the `react` layer calls) and, separately, its exports for Node. */
/** Writes a file so that nobody ever reads half of it: two commands may build the same video at once, and a render that read a bundle while it was being rewritten found no component in it. */
async function writeWhole(file: string, text: string): Promise<void> {
  if ((await readFile(file, 'utf8').catch(() => undefined)) === text) return;
  const part = `${file}.${process.pid}-${Math.random().toString(36).slice(2)}.tmp`;
  await writeFile(part, text);
  // Windows refuses to replace a file somebody has open: wait a moment and try again before writing in place.
  for (let attempt = 0; attempt < 10; attempt++) { try { await rename(part, file); return; } catch { await new Promise(done => setTimeout(done, 50)); } }
  await writeFile(file, text); await rm(part, { force: true });
}

/** The path of the esbuild that sits in `dir`'s own node_modules, or undefined when the project has none. */
export function projectEsbuildPath(dir: string): string | undefined {
  try { return createRequire(resolve(dir, 'noop.js')).resolve('esbuild'); } catch { return undefined; }
}

/**
 * `props.json` beside a video is the data a person or an agent edits. Its `narration` block (written by `mr ai narrate` and `mr ai transcribe`: the spoken line's
 * and the captions' scenes, their assets, the length and loudness they need) is laid over the built video, so a voice reaches a hand-written component and a
 * generated one the same way, with nothing in the component's code to change.
 */
export function applyPropsFile(raw: Record<string, any>, dir: string): void {
  const file = resolve(dir, 'props.json');
  if (!existsSync(file)) return;
  let props: any;
  try { props = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, '')); } catch (error) { throw new Error(`props.json is not valid JSON: ${(error as Error).message}`); }
  // `config`: whole-video settings laid over the built video (grain, export audio, loudness...), for what a generator wants to set without editing the component.
  if (props?.config && typeof props.config === 'object') {
    const { export: exported, ...rest } = props.config;
    Object.assign(raw, rest);
    if (exported) raw.export = { ...(raw.export ?? {}), ...exported };
  }
  const narration = props?.narration;
  if (!narration || typeof narration !== 'object') return;
  const ids = new Set((narration.scenes ?? []).map((scene: any) => scene?.id));
  raw.scenes = [...(raw.scenes ?? []).filter((scene: any) => !ids.has(scene?.id)), ...(narration.scenes ?? [])];
  const owned = new Set((narration.assets ?? []).map((asset: any) => asset?.id));
  raw.assets = [...(raw.assets ?? []).filter((asset: any) => !owned.has(asset?.id)), ...(narration.assets ?? [])];
  if (Number(narration.durationFrames) > Number(raw.durationFrames)) raw.durationFrames = Number(narration.durationFrames);
  if (narration.export) raw.export = { ...(raw.export ?? {}), ...narration.export };
}

/**
 * The folder whose React the whole video uses: the first of `folders` from which react and react-dom are both found, at the same version. Two copies in one video
 * (one beside the video, one beside this install) cannot see each other's components, and every hook fails.
 */
export function reactFolder(folders: string[]): string | undefined {
  return folders.find(folder => {
    const from = createRequire(resolve(folder, 'noop.js')), version = (name: string) => JSON.parse(readFileSync(from.resolve(`${name}/package.json`), 'utf8')).version as string;
    try { return version('react') === version('react-dom'); } catch { return false; }
  });
}
/** Sends every import of React, whoever asks, to the copy found from one folder. */
const oneReact = (folder: string): Plugin => ({
  name: 'one-react',
  setup(build) {
    build.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, ({ path, kind, pluginData }) => (pluginData === 'one-react' ? undefined : build.resolve(path, { kind, resolveDir: folder, pluginData: 'one-react' })));
  },
});
/** What React says when a hook runs under a copy of React that is not drawing the page. */
const secondReact = (message: string) => /Cannot read properties of null \(reading 'use[A-Z]\w*'\)|Invalid hook call/.test(message);
const secondReactHelp = 'This video uses two copies of React, so its hooks cannot work. A library in it probably brings its own: run "npm ls react" in the video\'s folder, and keep one version of react and react-dom.';

export type BuiltReact = { raw: Record<string, any>; manifest: ProgramManifest; found: ManifestMode; /** Why the sound and footage were not found by discovery (or at all), when they were not. */ note?: string };
/**
 * Bundles a React video. `emit: 'composition'` (the default) writes composition.json and composition.schema.json beside the bundle, as this always did (`mr build`, the
 * AI composer, scripts). `emit: 'program'` writes only what the video IS: the bundle and manifest.json (what it contains), and returns the loaded composition in memory
 * for the engine that still reads one, so no composition.json exists for a video written as a .tsx. MR_WRITE_COMPOSITION=1 writes it anyway (debugging, the evaluation judge).
 */
export async function buildReact(source: string, output: string, options: { emit?: 'composition' | 'program'; /** Values laid over the video's `config.props` (a batch row, `--var`): the component, its sound and footage, and its captions are all found with them. */ props?: Record<string, unknown> } = {}): Promise<BuiltReact> {
  let esbuild: typeof import('esbuild');
  // The project's own esbuild wins (a global `mr` would otherwise look only beside itself); this install's copy is the fallback.
  try {
    const projectCopy = projectEsbuildPath(process.cwd());
    esbuild = projectCopy ? createRequire(import.meta.url)(projectCopy) as typeof import('esbuild') : await import('esbuild');
  } catch { throw new Error('Building a React video needs esbuild, react and react-dom in your project: npm install --save-dev esbuild react react-dom'); }
  const reactEntry = existsSync(fileURLToPath(new URL('./react.js', import.meta.url)))
    ? fileURLToPath(new URL('./react.js', import.meta.url))
    : fileURLToPath(new URL('../../react/src/index.ts', import.meta.url));


  // react-three-fiber, drawn by the frame: its own file too, since it needs the video's own @react-three/fiber and three.
  const threeEntry = existsSync(fileURLToPath(new URL('./three.js', import.meta.url)))
    ? fileURLToPath(new URL('./three.js', import.meta.url))
    : fileURLToPath(new URL('../../react/src/three.tsx', import.meta.url));


  // A video written outside any project (a generated one in a scratch folder) has no node_modules of its own: fall back to the react
  // this install resolves, so `import 'react'` works wherever the file lives. A project's own copy still wins, as it is looked up first.
  const nodePaths: string[] = [];
  // Both are asked for: a pnpm install keeps each package in its own store folder, so one parent does not hold the other.
  for (const name of ['react', 'react-dom']) {
    try { const parent = dirname(dirname(createRequire(import.meta.url).resolve(`${name}/package.json`))); if (!nodePaths.includes(parent)) nodePaths.push(parent); } catch { /* not beside the CLI: the project must provide it */ }
  }

  // The video's own node_modules, from its folder upward: a file that lives in this package (motionrender/three) asks for the video's @react-three/fiber, which is not beside it.
  for (let dir = dirname(resolve(source)), previous = ''; dir !== previous; previous = dir, dir = dirname(dir)) { const candidate = resolve(dir, 'node_modules'); if (existsSync(candidate) && !nodePaths.includes(candidate)) nodePaths.push(candidate); }

  // Fonts, pictures and styles that components import are bundled in (as data), so CSS files and web fonts work like any other library.
  const shared = reactFolder([dirname(resolve(source)), process.cwd(), dirname(fileURLToPath(import.meta.url))]);
  const common = {
    nodePaths,
    plugins: shared ? [oneReact(shared)] : [],
    bundle: true,
    jsx: 'automatic' as const,
    write: false,
    logLevel: 'silent' as const,
    legalComments: 'none' as const,
    define: { 'process.env.NODE_ENV': '"production"' },
    alias: {
      'remotion': reactEntry,
      '@remotion/core': reactEntry,
      '@remotion/media': reactEntry,
      '@ove/react': reactEntry,
      'motionrender/react': reactEntry,
      'motionrender/three': threeEntry,
    },
    loader: { '.woff': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl', '.otf': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.jpeg': 'dataurl', '.gif': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl' } as Record<string, 'dataurl'>,
  };
  const failed = (error: unknown) => { const errors = (error as any)?.errors as { text: string; location?: { file: string; line: number } }[] | undefined; return new Error(errors?.length ? errors.map(e => `${e.location ? `${e.location.file}:${e.location.line}: ` : ''}${e.text}`).join('\n') : (error as Error).message); };
  if (/from\s+['"]motionrender\/blocks['"]/.test(await readFile(source, 'utf8').catch(() => ''))) throw new Error(`${source} is made of blocks. ${blocksRemoved}`);
  const abs = source.replace(/\\/g, '/');
  // Node side: the module's exports (config, layers), with everything bundled in so nothing else has to resolve.
  let exported: Record<string, any>;
  try {
    const entry = (withHelper: boolean) => `export * from ${JSON.stringify(abs)};
export { default } from ${JSON.stringify(abs)};` + (withHelper
      ? `
import * as __User from ${JSON.stringify(abs)};
import { createElement as __ce } from 'react';
import { renderToStaticMarkup as __rs } from 'react-dom/server';
const __getComp = () => __User.default || __User.RemotionRoot || __User.Root || Object.values(__User).find(v => typeof v === 'function' && v.name !== '__render');
export const __render = (frame, props, cfg) => { let tree = __ce(__getComp(), props); const s = globalThis.__oveReact; if (s) tree = __ce(s.config.Provider, { value: cfg }, __ce(s.frame.Provider, { value: frame }, tree)); return __rs(tree); };
export const __discover = (props, cfg) => { const s = globalThis.__oveReact, found = { clips: [], captions: [], markers: [] }; if (!s) return found; s.discover = found; try { let tree = __ce(__getComp(), props); tree = __ce(s.config.Provider, { value: cfg }, __ce(s.frame.Provider, { value: 0 }, tree)); __rs(tree); } finally { s.discover = undefined; } return found; };` : '');
    const nodeBuild = (withHelper: boolean) => esbuild.build({ ...common, stdin: { contents: entry(withHelper), resolveDir: dirname(source), loader: 'ts', sourcefile: 'ove-config.ts' }, platform: 'node', format: 'esm', target: 'node22', outdir: 'out', banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(process.cwd() + '/');" } });
    // Looking for Audio and Video needs react and react-dom/server next to the file; without them the video is still built, just without that scan.
    const node = await nodeBuild(true).catch(() => nodeBuild(false));
    exported = await import(`data:text/javascript;base64,${Buffer.from(node.outputFiles?.find(file => file.path.endsWith('.js'))?.text ?? "").toString('base64')}`);
  } catch (error) { throw new Error(`Could not load ${source}: ${failed(error).message}`); }
  let config = exported.config as Record<string, any> | undefined;
  let componentName: string | undefined;

  // Remotion Root or Composition detection
  if (!config) {
    const rootFn = exported.RemotionRoot || exported.Root || (typeof exported.default === 'function' ? exported.default : undefined);
    if (typeof rootFn === 'function') {
      try {
        (globalThis as any).__oveCompositions = [];
        const rootEl = rootFn({});
        const inspectEl = (el: any): any => {
          if (!el || typeof el !== 'object') return null;
          if (el.props?.durationInFrames && el.props?.width && el.props?.height) return el.props;
          if (Array.isArray(el.props?.children)) {
            for (const child of el.props.children) {
              const res = inspectEl(child);
              if (res) return res;
            }
          } else if (el.props?.children) {
            return inspectEl(el.props.children);
          }
          return null;
        };
        const compProps = inspectEl(rootEl) || (globalThis as any).__oveCompositions?.[0];
        if (compProps && compProps.width && compProps.height && compProps.durationInFrames) {
          config = {
            id: compProps.id,
            width: compProps.width,
            height: compProps.height,
            fps: compProps.fps ?? 30,
            durationInFrames: compProps.durationInFrames,
            props: compProps.defaultProps ?? {},
          };
          if (compProps.component) {
            for (const [k, v] of Object.entries(exported)) {
              if (v === compProps.component) { componentName = k; break; }
            }
          }
        }
      } catch {}
    }
  }

  if (!config || typeof config !== 'object') throw new Error('The file must export const config = { id, width, height, fps, durationInFrames } or a Remotion Root component');
  const hasDefault = typeof exported.default === 'function';
  const hasNamed = componentName || Object.entries(exported).some(([k, v]) => typeof v === 'function' && k !== '__render' && k !== '__discover' && k !== 'config');
  if (!hasDefault && !hasNamed) throw new Error('The file must export the video component as its default or named export');
  for (const key of ['width', 'height', 'durationInFrames']) if (!(Number(config[key]) > 0)) throw new Error(`config.${key} must be a positive number`);
  const id = String(config.id ?? basename(source).replace(/\.[jt]sx?$/, '')), fps = Number(config.fps ?? 30);
  // Browser side: a script that registers the render function. React and your code are bundled together, so there is one copy of React.
  const compAccessor = componentName ? `User[${JSON.stringify(componentName)}]` : '(User.default || User.RemotionRoot || User.Root || Object.values(User).find(v => typeof v === "function" && v.name !== "__render"))';
  const shim = [`import * as User from ${JSON.stringify(abs)};`, "import { createElement } from 'react';", "import { renderToStaticMarkup } from 'react-dom/server';", "import { flushSync } from 'react-dom';", "import { createRoot } from 'react-dom/client';",
    `const getComponent = () => ${compAccessor};`,
    'const make = ({ frame, fps, width, height, durationInFrames, props }) => {', '  let tree = createElement(getComponent(), props);', '  const shared = globalThis.__oveReact;',
    `  if (shared) tree = createElement(shared.config.Provider, { value: { id: ${JSON.stringify(id)}, width, height, fps, durationInFrames } }, createElement(shared.frame.Provider, { value: frame }, tree));`,
    '  return tree;', '};', 'window.__oveReactRender = o => renderToStaticMarkup(make(o));',
    // What the video contains (sound, footage, captions, scenes) from one render that shows every Sequence's children; see discovery in @ove/react.
    'window.__oveReactDiscover = o => { const s = globalThis.__oveReact, found = { clips: [], captions: [], markers: [] }; if (!s) return found; s.discover = found; try { renderToStaticMarkup(make({ ...o, frame: 0 })); } finally { s.discover = undefined; } return found; };',
    // Live mount: the real component in a real page, so effects, canvas, WebGL and any library work. Frames wait for delayRender handles.
    ...(config.live === false ? [] : ['const roots = new WeakMap(); let crashed;',   // React 19 empties the page when a component throws and tells only this handler; without it the video came out blank
       'window.__oveReactMount = async o => {', '  let root = roots.get(o.container); if (!root) { root = createRoot(o.container, { onUncaughtError: error => { crashed = { error }; } }); roots.set(o.container, root); }',
      '  crashed = undefined;', '  flushSync(() => root.render(make(o)));', '  if (crashed) { roots.delete(o.container); throw crashed.error; }', '  const began = Date.now();', '  while (globalThis.__oveDelays && globalThis.__oveDelays.size > 0) {', "    if (Date.now() - began > 28000) throw new Error('delayRender() was not released within 28 seconds: ' + [...globalThis.__oveDelays.values()].join(', '));", '    await new Promise(r => setTimeout(r, 4));', '    if (crashed) { roots.delete(o.container); throw crashed.error; }', '  }', '};'])].join('\n');
  let bundle: string;
  try {
    const built = await esbuild.build({ ...common, stdin: { contents: shim, resolveDir: dirname(source), loader: 'js', sourcefile: 'ove-react-entry.js' }, platform: 'browser', format: 'iife', target: 'es2022', minify: true, outdir: 'out', metafile: true });
    bundle = built.outputFiles?.find(file => file.path.endsWith('.js'))?.text ?? '';
    for (const warning of selfClockedLibraries(Object.keys(built.metafile?.inputs ?? {}), await readFile(source, 'utf8').catch(() => ''))) console.warn(warning);
    // CSS the components import becomes a style element, so it reaches the page (and the picture drawn from it) like any stylesheet.
    const css = built.outputFiles?.find(file => file.path.endsWith('.css'))?.text;
    if (css) bundle = `(function(){var s=document.createElement('style');s.textContent=${JSON.stringify(css)};document.head.appendChild(s)})();` + bundle;
  }
  catch (error) { throw new Error(`Could not bundle ${source}: ${failed(error).message}`); }
  // Sound and footage (the Audio and Video components): found by discovery, one render in which every Sequence shows its children, checked against ordinary
  // renders at the frames where something starts or stops; when the check fails (media that depends on the frame) by rendering every frame, as this build always did.
  const total = Number(config.durationInFrames), cfg = { id, width: Number(config.width), height: Number(config.height), fps, durationInFrames: total };
  const usesMedia = /\b(Audio|Video)\b/.test(await readFile(source, 'utf8').catch(() => ''));
  const scanStart = Date.now();
  const props = { ...(config.props ?? {}), ...(options.props ?? {}) };
  const found = typeof exported.__render === 'function'
    ? buildManifest({ render: frame => exported.__render(frame, props, cfg), discover: typeof exported.__discover === 'function' ? () => exported.__discover(props, cfg) : undefined }, total, { width: cfg.width, height: cfg.height }, { scanAlways: process.env.MR_SCAN_MEDIA === 'all' })   // MR_SCAN_MEDIA=all: look at every frame, as this build always did
    : undefined;
  if (found?.mode === 'none') {
    if (secondReact(String(found.note))) throw new Error(`${secondReactHelp}\n(${String(found.note).slice(0, 300)})`);
    // The component threw while rendering in Node: sound and footage cannot be read, and the same error may stop it drawing at all, so it is always said.
    if (!usesMedia) console.warn(`Warning: the component could not be rendered in Node (${String(found.note).slice(0, 300)}). If it also draws nothing in the video, that is the error.`);
    if (usesMedia) console.warn(`Warning: the Audio and Video components were not read, because the component could not be rendered in Node (${String(found.note).slice(0, 200)}). Code that needs window or document should run in an effect, not while rendering. Add the sound and footage as layers instead.`);
  } else if (found?.mode === 'scan') {
    if (usesMedia && found.note) console.log(`Sound and footage found by looking at every frame: ${found.note}`);
    if (Date.now() - scanStart > 1500) console.log(`Looked for Audio and Video in ${total} frames (${((Date.now() - scanStart) / 1000).toFixed(1)} s)`);
  }
  const manifest = found?.manifest ?? { media: [], captions: [], markers: [] };
  const mediaLayers = clipsToLayers(manifest.media);
  // A sound or clip the component names but the project does not hold used to fail minutes later inside ffmpeg. The build
  // is the right place to say so: built-in sounds are `sfx:` names, everything else is a path beside the component.
  // Paths are kept as written and read beside the composition, so a file may sit beside the component or beside --output when that is elsewhere.
  const present = (path: string) => existsSync(resolve(dirname(source), path)) || existsSync(resolve(dirname(output), path));
  const declaredAssets = new Set((Array.isArray(config.assets) ? config.assets : []).map((asset: any) => String(asset?.id)));
  const missingMedia = [...mediaLayers.audio, ...mediaLayers.video, ...mediaLayers.videoFront]
    .map(layer => layer.src).filter((src): src is string => typeof src === 'string' && !declaredAssets.has(src) && !/^[a-z]+:/i.test(src) && !present(src));
  if (missingMedia.length) throw new Error(`The video names media that is not in the project: ${[...new Set(missingMedia)].join(', ')}. Add the file beside ${basename(source)}, or use a built-in sound (sfx:whoosh, sfx:pop, sfx:ding, sfx:click, sfx:thump, sfx:tick) instead.`);
  // A picture or font declared in config.assets whose file is not there used to render as nothing (or fail late): the build says which.
  const missingAssets = (Array.isArray(config.assets) ? config.assets : []).filter((asset: any) => typeof asset?.src === 'string' && !/^[a-z]+:/i.test(asset.src) && !present(asset.src)).map((asset: any) => `${asset.id} (${asset.src})`);
  if (missingAssets.length) throw new Error(`config.assets names files that are not in the project: ${missingAssets.join(', ')}. Put each file at that path beside ${basename(source)}, or fix the path (mr stock saves footage under assets/).`);
  const bundleName = `${basename(source).replace(/\.[jt]sx?$/, '')}.bundle.js`;
  const raw: Record<string, unknown> = { $schema: './composition.schema.json', version: '1.0', id, name: config.name ?? id, width: Number(config.width), height: Number(config.height), fps, durationFrames: Number(config.durationInFrames),
    ...(config.background !== undefined ? { background: config.background } : {}), ...(config.motionBlur ? { motionBlur: config.motionBlur === true ? { samples: 4, shutter: 180 } : config.motionBlur } : {}), ...(config.export ? { export: config.export } : {}), ...(config.assets ? { assets: config.assets } : {}), ...(config.grain !== undefined ? { grain: config.grain } : {}),
    scenes: [{ id: 'main', name: 'Main', startFrame: 0, durationFrames: Number(config.durationInFrames), layers: [...mediaLayers.video, { id: 'react', type: 'react', src: bundleName, width: Number(config.width), height: Number(config.height), durationInFrames: Number(config.durationInFrames), props }, ...mediaLayers.videoFront, ...mediaLayers.audio, ...(Array.isArray(exported.layers) ? exported.layers : [])] }] };
  // Whole-frame looks a generated viewer carries in its config, which the renderer applies from the composition's top level.
  for (const key of ['texture', 'tempo', 'storyboardRanges']) if (config[key] !== undefined) raw[key] = config[key];
  applyPropsFile(raw, dirname(source));
  let composition;
  try { composition = loadComposition(raw); } catch (error) { throw new Error(`The video does not pass the schema:\n${describeError(error)}`); }
  await mkdir(dirname(output), { recursive: true });
  await writeWhole(resolve(dirname(output), bundleName), bundle);
  await writeFile(resolve(dirname(output), 'manifest.json'), JSON.stringify({ found: found?.mode ?? 'none', ...manifest }, null, 2) + '\n');
  const built: BuiltReact = { raw, manifest, found: found?.mode ?? 'none', ...(found?.note ? { note: found.note } : {}) };
  if (options.emit === 'program' && process.env.MR_WRITE_COMPOSITION !== '1') return built;
  await writeFile(output, JSON.stringify(raw, null, 2) + '\n');
  await writeFile(resolve(dirname(output), 'composition.schema.json'), JSON.stringify(compositionJsonSchema, null, 2) + '\n');
  if (options.emit === 'program') return built;
  console.log(`Wrote ${output} and ${bundleName} (${(bundle.length / 1024).toFixed(0)} KB)\n  ${composition.width}x${composition.height}, ${(composition.durationFrames / composition.fps).toFixed(1)} s, a React video`);
  console.log(`\nNext:\n  ove still ${output} --allow-code --frame 30 --output still.png\n  ove review ${output} --allow-code --output review.png\n  ove render ${output} --allow-code --output out.mp4\n\nThe component runs JavaScript while rendering: render only files you trust. Pictures it uses must be declared in config.assets (type "image") and named by id or path in <img src>.`);
  return built;
}

/** Whether a path is a React video source (video.tsx or video.jsx) rather than a composition or a script. */
export const isVideoSource = (file: string): boolean => /\.[jt]sx$/i.test(file);

/**
 * Builds a React video (video.tsx) into a hidden `.motionrender/` folder beside it (the bundle and manifest.json) and returns the composition to run IN MEMORY, so a
 * video is written as code and no composition.json exists in the project: render, still, review and make take the .tsx itself. The bundle is the only thing the
 * composition points at, so its path is made relative to the video's own folder, which stays the place its pictures, clips and sounds are found.
 */
export async function buildVideoSource(source: string, props?: Record<string, unknown>): Promise<{ raw: any; baseDir: string; folder: string; manifest: ProgramManifest; found: ManifestMode; note?: string }> {
  const file = resolve(source), baseDir = dirname(file), folder = resolve(baseDir, '.motionrender');
  await mkdir(folder, { recursive: true });
  const { raw, manifest, found, note } = await buildReact(file, resolve(folder, 'composition.json'), { emit: 'program', ...(props && Object.keys(props).length ? { props } : {}) });
  const point = (layers: any[] | undefined) => layers?.forEach(layer => {
    if (layer.type === 'react' && typeof layer.src === 'string' && !isAbsolute(layer.src) && !layer.src.startsWith('.motionrender/')) layer.src = `.motionrender/${layer.src}`;
    if (Array.isArray(layer.children)) point(layer.children);
  });
  raw.scenes?.forEach((scene: any) => point(scene.layers)); point(raw.overlay);
  return { raw, baseDir, folder, manifest, found, ...(note ? { note } : {}) };
}

export async function runBuild(argv: string[]): Promise<void> {
  const option = (name: string) => { const at = argv.indexOf(name); return at < 0 ? undefined : argv[at + 1]; };
  const file = argv[1];
  if (!file || file.startsWith('--')) throw new Error('Usage: ove build <video.ts|video.js|video.tsx> [--output composition.json]');
  const source = resolve(file);
  if (/\.[jt]sx$/.test(source)) { await buildReact(source, resolve(option('--output') ?? resolve(dirname(source), 'composition.json'))); return; }
  let loaded: Record<string, unknown>;
  try { loaded = await import(pathToFileURL(source).href); }
  catch (error) {
    const hint = /\.[cm]?ts$/.test(source) && /Unknown file extension|ERR_UNKNOWN_FILE_EXTENSION|Cannot find module/.test(String((error as Error).message)) ? '\nTypeScript files need Node 22.18 or newer, or run Node with a loader such as tsx.' : '';
    throw new Error(`Could not load ${source}: ${(error as Error).message}${hint}`);
  }
  const value = (loaded.default ?? loaded.video ?? loaded.composition) as Buildable | undefined;
  if (value === undefined) throw new Error(`${basename(source)} must export a video: export default createVideo({...})...`);
  const raw = await resolveBuildable(value);
  let composition;
  try { composition = loadComposition(raw); } catch (error) { throw new Error(`The video does not pass the schema:\n${describeError(error)}`); }
  const output = resolve(option('--output') ?? resolve(dirname(source), 'composition.json'));
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(raw, null, 2) + '\n');
  const schema = resolve(dirname(output), 'composition.schema.json');
  await writeFile(schema, JSON.stringify(compositionJsonSchema, null, 2) + '\n');
  const code = JSON.stringify(raw).includes('"type":"code"');
  console.log(`Wrote ${output}\n  ${composition.width}x${composition.height}, ${(composition.durationFrames / composition.fps).toFixed(1)} s, ${composition.scenes.length} scene${composition.scenes.length === 1 ? '' : 's'}`);
  console.log(`\nNext:\n  mr convert ${output}\n  mr make ${resolve(dirname(output), 'video.tsx')}`);
  if (code) console.log('\nThis video has code layers, which run your JavaScript while rendering: render only files you trust.');
}
