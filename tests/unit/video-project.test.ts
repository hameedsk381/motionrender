import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createProvider, ensureBaseline, listRevisions, restoreRevision, saveRevision } from '@ove/ai';
import { loadComposition } from '@ove/core';
import { buildVideoSource } from '../../packages/cli/src/build';
import { applyNarration, loadProject, projectScript, readProps, refineSource, refineVideoProject, saveComposed, setProjectScript, videoFileOf } from '../../packages/cli/src/video-project';

// A composed video is a folder: video.tsx + props.json + assets. No composition.json is written, kept, or needed to refine, restore or narrate it.
let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'ove-project-')); });
afterEach(() => rm(dir, { recursive: true, force: true }));

const composition = () => loadComposition({
  version: '1.0', id: 'p', name: 'Project', width: 320, height: 180, fps: 30, durationFrames: 60, background: '#101820',
  content: { title: 'T', language: 'en', beats: [{ id: 'b1', name: 'Intro', onScreen: 'Hello', spoken: 'Hello there', seconds: 2, motion: 'fade' }], sources: [], claims: [] },
  scenes: [{ id: 's', name: 's', durationFrames: 60, layers: [
    { id: 'title', type: 'text', content: 'Hello', x: 20, y: 60, fontSize: 40, color: '#ffffff' },
    { id: 'pop', type: 'audio', src: 'sfx:pop', startFrame: 5 },
  ] }],
} as any);
const files = async () => (await readdir(dir)).filter(name => !name.startsWith('.')).sort();

describe('a composed video as video.tsx + props.json', () => {
  it('is written without a composition.json, and builds back to the same video, sound included', async () => {
    const saved = await saveComposed(dir, composition(), { force: true });
    expect(saved.react).toBe(true);
    expect(await files()).toEqual(['assets', 'props.json', 'video.tsx']);
    expect(saved.file).toBe(join(dir, 'video.tsx'));
    const props = await readProps(dir);
    expect(props.composition?.scenes[0].layers.map((layer: any) => layer.type)).toEqual(['text', 'audio']);
    const loaded = await loadProject(saved.file);
    expect(loaded.composition.durationFrames).toBe(60);
    expect(loaded.composition.scenes[0]!.layers.map(layer => layer.type).sort()).toEqual(['audio', 'react']);
    expect((loaded.composition.scenes[0]!.layers.find(layer => layer.type === 'audio') as any).startFrame).toBe(5);
    expect(await videoFileOf(dir)).toBe(join(dir, 'video.tsx'));
    await expect(readFile(join(dir, 'composition.json'), 'utf8')).rejects.toThrow();
  });

  it('keeps its script in props.json, readable and replaceable', async () => {
    const saved = await saveComposed(dir, composition(), { force: true });
    expect((await projectScript(saved.file)).content.beats[0].name).toBe('Intro');
    const next = { ...(await projectScript(saved.file)).content, title: 'Changed' };
    await setProjectScript(saved.file, next);
    expect((await projectScript(saved.file)).content.title).toBe('Changed');
    expect((await readProps(dir)).composition?.content.title).toBe('Changed');
  });

  it('lays a narration block from props.json over any video: its scenes and assets, the length and the loudness', async () => {
    const saved = await saveComposed(dir, composition(), { force: true });
    const narrated = loadComposition({ ...JSON.parse(JSON.stringify(composition())), durationFrames: 120, export: { loudness: -16 },
      assets: [{ id: 'narration', type: 'audio', src: './assets/narration.wav' }],
      scenes: [...composition().scenes, { id: 'narration', name: 'Narration', startFrame: 0, durationFrames: 120, layers: [{ id: 'narration-audio', type: 'audio', src: 'narration', startFrame: 0 }] }] } as any);
    await applyNarration(dir, narrated);
    const props = await readProps(dir);
    expect(props.narration?.scenes.map((scene: any) => scene.id)).toEqual(['narration']);
    expect(props.composition?.scenes).toHaveLength(1);                        // the data is untouched
    const built = await buildVideoSource(saved.file);
    expect(built.raw.durationFrames).toBe(120);
    expect(built.raw.scenes.map((scene: any) => scene.id)).toEqual(['main', 'narration']);
    expect(built.raw.assets.map((asset: any) => asset.id)).toContain('narration');
    expect(built.raw.export.loudness).toBe(-16);
    await applyNarration(dir, narrated);                                      // again: replaced, not doubled
    expect((await buildVideoSource(saved.file)).raw.scenes).toHaveLength(2);
  });

  it('refines the scenes as data, keeps numbered revisions and restores them', async () => {
    const saved = await saveComposed(dir, composition(), { force: true });
    await saveRevision(saved.file, { kind: 'compose', label: 'a brief', attempts: 1 });
    const edited = JSON.parse(JSON.stringify(composition())); edited.scenes[0].layers[0].content = 'Bigger';
    const provider = { ...createProvider({ provider: 'mock' }), chat: async () => JSON.stringify(edited) } as any;
    const done = await refineVideoProject(provider, saved.file, 'make the title bigger');
    expect(done.attempts).toBe(1);
    await saveRevision(saved.file, { kind: 'refine', label: 'make the title bigger' });
    expect((await readProps(dir)).composition?.scenes[0].layers[0].content).toBe('Bigger');
    const list = await listRevisions(saved.file);
    expect(list.map(revision => revision.kind)).toEqual(['compose', 'refine']);
    expect(list[1]!.changes.length).toBeGreaterThan(0);
    await restoreRevision(saved.file, 1);
    expect((await readProps(dir)).composition?.scenes[0].layers[0].content).toBe('Hello');
    expect((await listRevisions(saved.file)).map(revision => revision.kind)).toEqual(['compose', 'refine', 'restore']);
    expect(await files()).not.toContain('composition.json');
  });

  it('refuses a refine the view cannot draw, and leaves the video as it was', async () => {
    const saved = await saveComposed(dir, composition(), { force: true });
    const bad = JSON.parse(JSON.stringify(composition())); bad.scenes[0].layers.push({ id: 'g', type: 'group', clipPath: 'M0 0 L10 0 L10 10 Z', children: [] });
    const provider = { ...createProvider({ provider: 'mock' }), chat: async () => JSON.stringify(bad) } as any;
    await expect(refineVideoProject(provider, saved.file, 'clip it')).rejects.toThrow(/cannot draw yet/);
    expect((await readProps(dir)).composition?.scenes[0].layers).toHaveLength(2);
  });

  it('edits a model-written video.tsx as code, and puts it back when nothing builds', async () => {
    const file = join(dir, 'video.tsx');
    const good = "export const config = { id: 'x', width: 320, height: 180, fps: 30, durationInFrames: 30 };\nexport default function V() { return <div>One</div>; }\n";
    await writeFile(file, good);
    const fixed = { ...createProvider({ provider: 'mock' }), chat: async () => '```tsx\n' + good.replace('One', 'Two') + '```' } as any;
    expect((await refineSource(fixed, file, 'say two')).attempts).toBe(1);
    expect(await readFile(file, 'utf8')).toContain('Two');
    const broken = { ...createProvider({ provider: 'mock' }), chat: async () => '```tsx\nexport default function V( {\n```' } as any;
    await expect(refineSource(broken, file, 'break it', { maxAttempts: 2 })).rejects.toThrow(/back as it was/);
    expect(await readFile(file, 'utf8')).toContain('Two');
  });

  it('snapshots video.tsx and props.json together, and a hand-written video has a baseline too', async () => {
    const file = join(dir, 'video.tsx');
    await writeFile(file, "export const config = { id: 'x', width: 320, height: 180, fps: 30, durationInFrames: 45 };\nexport default () => <div/>;\n");
    expect((await ensureBaseline(file))?.frames).toBe(45);
    await writeFile(file, (await readFile(file, 'utf8')) + '// edited\n');
    const second = await saveRevision(file, { kind: 'edit', label: 'by hand' });
    expect(second.changes).toContain('video.tsx edited');
    await restoreRevision(file, 1);
    expect(await readFile(file, 'utf8')).not.toContain('edited');
  });
});

describe('a video with footage and captions (edit, shorts)', () => {
  it('is drawn by the footage viewer: the clip is found, captions come from props.json, and no composition.json exists', async () => {
    await mkdir(join(dir, 'assets'), { recursive: true });
    await writeFile(join(dir, 'assets', 'clip.mp4'), 'x');
    await writeFile(join(dir, 'assets', 'captions.json'), JSON.stringify({ words: [{ text: 'Hello', start: 0, end: 0.4 }, { text: 'there.', start: 0.4, end: 0.9 }] }));
    const edited = loadComposition({
      version: '1.0', id: 'e', name: 'Edit', width: 320, height: 180, fps: 30, durationFrames: 60,
      scenes: [{ id: 'cut-1', name: 'cut', startFrame: 0, durationFrames: 60, layers: [
        { id: 'v', type: 'video', src: './assets/clip.mp4', x: 0, y: 0, width: 320, height: 180, trimStart: 12 },
        { id: 'c', type: 'captions', src: './assets/captions.json', x: 160, y: 140 },
      ] }],
    } as any);
    const saved = await saveComposed(dir, edited, { force: true });
    expect(saved.react).toBe(true);
    expect(saved.warnings).toEqual([]);
    expect(await files()).not.toContain('composition.json');
    const props = await readProps(dir);
    expect(props.composition?.scenes[0].layers[1].cues[0].words.length).toBe(2);   // the words live in props now
    expect(await readFile(join(dir, 'video.tsx'), 'utf8')).toContain('Layers');
    const built = await buildVideoSource(saved.file);
    const types = built.raw.scenes[0].layers.map((layer: any) => layer.type);
    expect(types).toContain('video');
    expect(built.manifest.media.some((clip: any) => String(clip.src).includes('clip.mp4'))).toBe(true);
  });
});
