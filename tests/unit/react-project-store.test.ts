import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, readFile, readdir, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createProvider } from '@ove/ai';
import { loadComposition } from '@ove/core';
import { createFsPaths, createJobRunner, type JobEnv, type JobRequest } from '@ove/jobs';
import { FsProjectStore, LOCAL_PRINCIPAL, addBlockInstance, blockList, blockSlots, moveBlockInstance, parseBlockPath, removeBlockInstance, setBlockInstanceProps } from '@ove/storage';
import { composeSmart } from '../../packages/cli/src/compose-source';
import { projectStoreOptions, saveJobProject } from '../../packages/cli/src/video-project';

// P3b: the studio's store, jobs and routes keep a project as video.tsx + props.json + assets, and still read an old composition.json.
let root = '', store: FsProjectStore;
const who = LOCAL_PRINCIPAL;
const composition = (name = 'Studio video') => ({ version: '1.0', id: 'sv', name, width: 320, height: 180, fps: 30, durationFrames: 60, background: '#101820',
  scenes: [{ id: 's', name: 'S', startFrame: 0, durationFrames: 60, layers: [{ id: 'title', type: 'text', content: 'Hello', x: 20, y: 60, fontSize: 40, color: '#ffffff' }] }] });
const names = async (id: string) => (await readdir(join(root, id))).filter(name => !name.startsWith('.')).sort();
const narrated = (raw: any) => ({ ...raw, durationFrames: 120, export: { loudness: -16 }, assets: [{ id: 'narration', type: 'audio', src: './assets/narration.wav' }],
  scenes: [...raw.scenes, { id: 'narration', name: 'Narration', startFrame: 0, durationFrames: 120, layers: [{ id: 'narration-audio', type: 'audio', src: 'narration', startFrame: 0 }] }] });

beforeAll(async () => { root = await mkdtemp(join(tmpdir(), 'ove-react-store-')); store = new FsProjectStore(root, projectStoreOptions); });
afterAll(() => rm(root, { recursive: true, force: true }));

describe('the store keeps a React video as video.tsx + props.json', () => {
  it('writes a new project as data (no composition.json), reads it back, and keeps numbered revisions', async () => {
    const id = await store.create(who, 'first');
    expect(await store.kind(who, id)).toBe('none'); expect(await store.exists(who, id)).toBe(false);
    await store.writeRaw(who, id, composition(), { kind: 'compose', label: 'a brief' });
    expect(await names(id)).toEqual(['assets', 'history', 'props.json', 'video.tsx']);
    expect(await store.kind(who, id)).toBe('data'); expect(await store.exists(who, id)).toBe(true);
    expect((await store.readRaw(who, id)).name).toBe('Studio video');
    const edited = composition('Renamed'); await store.writeRaw(who, id, edited, { kind: 'edit', label: 'Renamed' });
    const list = await store.revisions(who, id);
    expect(list.map(revision => revision.kind)).toEqual(['compose', 'edit']);
    expect((await store.revisionRaw(who, id, 1))!.raw.name).toBe('Studio video');           // what the studio compares is the scenes
    await store.restore(who, id, 1);
    expect((await store.readRaw(who, id)).name).toBe('Studio video');
    expect((await store.revisions(who, id)).map(revision => revision.kind)).toEqual(['compose', 'edit', 'restore']);
  });

  it('keeps the voice beside the data: the studio sees it, an edit does not copy it into the scenes', async () => {
    const id = await store.create(who, 'voiced'); await store.writeRaw(who, id, composition());
    await store.writeNarration(join(root, id), narrated(composition()), { kind: 'edit', label: 'Narration added' });
    const seen = await store.readRaw(who, id);
    expect(seen.scenes.map((scene: any) => scene.id)).toEqual(['s', 'narration']); expect(seen.durationFrames).toBe(120);
    seen.scenes[0].layers[0].content = 'Edited text';
    await store.writeRaw(who, id, seen, { kind: 'edit', label: 'Edited the text' });
    const props = JSON.parse(await readFile(join(root, id, 'props.json'), 'utf8'));
    expect(props.composition.scenes.map((scene: any) => scene.id)).toEqual(['s']);           // the data is the video without its voice
    expect(props.composition.durationFrames).toBe(60); expect(props.composition.scenes[0].layers[0].content).toBe('Edited text');
    expect(props.narration.scenes[0].id).toBe('narration');
    expect((await store.readRaw(who, id)).durationFrames).toBe(120);
  });

  it('saves the thumbnail only while it is newer than the video, and duplicates and trashes by name', async () => {
    const id = await store.create(who, 'thumbs'); await store.writeRaw(who, id, composition('Thumbs'));
    await store.putThumb(who, id, Buffer.from('png')); expect(await store.thumb(who, id)).toBeDefined();
    const later = new Date(Date.now() + 60_000); await utimes(join(root, id, 'props.json'), later, later);
    expect(await store.thumb(who, id)).toBeUndefined();
    expect(await store.modified(who, id)).toBeGreaterThan(Date.now());
    const copy = await store.duplicate(who, id, raw => ({ ...raw, name: 'Thumbs copy' }));
    expect(await store.kind(who, copy)).toBe('data'); expect((await store.readRaw(who, copy)).name).toBe('Thumbs copy');
    expect(await readFile(join(root, copy, 'video.tsx'), 'utf8')).toContain('CompositionView');
    expect(await store.revisions(who, copy)).toEqual([]);
    await store.trash(who, copy);
    expect((await store.trashed(who)).find(item => item.id === copy)?.name).toBe('Thumbs copy');
  });

  it('turns a project back into composition.json when an edit uses what the view cannot draw yet', async () => {
    const id = await store.create(who, 'fallback'); await store.writeRaw(who, id, composition());
    const raw = await store.readRaw(who, id); raw.scenes[0].layers.push({ id: 'clip', type: 'group', clipPath: 'M0 0 L10 0 L10 10 Z', children: [] });
    await store.writeRaw(who, id, raw, { kind: 'edit', label: 'Added a clipped group' });
    expect(await store.kind(who, id)).toBe('json'); expect(await names(id)).toEqual(['assets', 'composition.json', 'history']);
    expect((await store.readRaw(who, id)).scenes[0].layers).toHaveLength(2);
  });

  it('keeps a composition.json project readable and editable as before', async () => {
    const id = await store.create(who, 'old'); await writeFile(join(root, id, 'composition.json'), JSON.stringify(composition('Old')));
    expect(await store.kind(who, id)).toBe('json'); expect((await store.readRaw(who, id)).name).toBe('Old');
    await store.writeRaw(who, id, composition('Old again'), { kind: 'edit', label: 'x' });
    expect(await names(id)).toEqual(['assets', 'composition.json', 'history']);
    expect((await store.revisions(who, id)).map(revision => revision.kind)).toEqual(['baseline', 'edit']);
  });

  it('treats a video.tsx somebody wrote as code: built to read, never rewritten as data, copied as it is', async () => {
    const id = await store.create(who, 'code');
    await writeFile(join(root, id, 'video.tsx'), "export const config = { id: 'c', name: 'Code video', width: 320, height: 180, fps: 30, durationInFrames: 30 };\nexport default function V() { return <div>Hi</div>; }\n");
    expect(await store.kind(who, id)).toBe('code');
    expect((await store.readRaw(who, id)).name).toBe('Code video');                           // as built
    await expect(store.writeRaw(who, id, composition())).rejects.toThrow(/This video is code/);
    expect(await store.kind(who, id)).toBe('code');
    const copy = await store.duplicate(who, id, raw => raw); expect(await store.kind(who, copy)).toBe('code');
    const bare = new FsProjectStore(root);                                                    // no builder: the API process never runs code
    await expect(bare.readRaw(who, id)).rejects.toThrow(/This video is code/);
  });
});

describe('jobs on a React project', () => {
  const makeEnv = (confine: boolean) => (principal = who): JobEnv => {
    const provider = createProvider({ provider: 'mock' });
    return { who: principal, paths: createFsPaths(store, principal, () => ({}), { confine }), provider: () => provider, providerInfo: () => ({}), assets: id => store.assets(principal, id),
      capabilities: { composeSmart: (p, o, m, react) => composeSmart(p, o, m, react), narrate: async () => { throw new Error('not used'); }, makeThumbnail: async () => ({ png: Buffer.from('png'), frame: 0, width: 1, height: 1 }), saveProject: saveJobProject } };
  };
  const run = (confine: boolean, request: Omit<JobRequest, 'who'>) => createJobRunner(makeEnv(confine)).run({ ...request, who }, () => {}) as Promise<any>;

  it('composes into a folder with video.tsx and props.json and no composition.json, then refines it and keeps both revisions', async () => {
    const made = await run(false, { kind: 'compose', input: { brief: 'A short promo about tea', folder: 'tea', research: false } });
    expect(made.file).toMatch(/video\.tsx$/);
    expect(await names('tea')).toEqual(expect.arrayContaining(['props.json', 'video.tsx', 'history']));
    expect(await names('tea')).not.toContain('composition.json');
    const refined = await run(false, { kind: 'refine', input: { file: 'tea/composition.json', instruction: 'make it bolder' } });     // the old name still finds the video
    expect(refined.file).toMatch(/video\.tsx$/);
    expect((await store.revisions(who, 'tea')).map(revision => revision.kind)).toEqual(['compose', 'refine']);
    expect(await names('tea')).not.toContain('composition.json');
  });

  it('imports pasted JSON as a React project, and refuses to replace one that is there', async () => {
    const first = await run(false, { kind: 'import', input: { json: JSON.stringify(composition('Pasted')), folder: 'pasted-react' } });
    expect(first.file).toMatch(/video\.tsx$/); expect(await names('pasted-react')).not.toContain('composition.json');
    await expect(run(false, { kind: 'import', input: { json: JSON.stringify(composition('Pasted')), folder: 'pasted-react' } })).rejects.toThrow(/already has a composition/);
  });

  it('builds a React project for rendering, and hosted refuses a video that is code', async () => {
    const paths = createFsPaths(store, who, () => ({}), { confine: true });
    const file = paths.fileInside('pasted-react/composition.json', 'composition');
    expect(file).toMatch(/video\.tsx$/);
    const loaded = await paths.loadForRender(file);
    expect(loadComposition(loaded.raw).scenes[0]!.layers.some(layer => layer.type === 'react')).toBe(true);
    const id = await store.create(who, 'hosted-code');
    await writeFile(join(root, id, 'video.tsx'), "export const config = { id: 'c', width: 320, height: 180, fps: 30, durationInFrames: 30 };\nexport default function V() { return <div>Hi</div>; }\n");
    await expect(paths.loadForRender(join(root, id, 'video.tsx'))).rejects.toThrow(/code is only rendered where the studio runs on your own machine/);
    expect(await paths.loadForRender(join(root, id, 'video.tsx')).catch(() => 'refused')).toBe('refused');
    expect((await createFsPaths(store, who, () => ({}), { confine: false }).loadForRender(join(root, id, 'video.tsx'))).composition.width).toBe(320);
  });

  it('records a narration result in props.json, whatever the component is', async () => {
    const paths = createFsPaths(store, who);
    const file = paths.fileInside('pasted-react', 'composition');
    const loaded = await paths.loadForRender(file);
    const withVoice = narrated(loaded.raw); await mkdir(join(root, 'pasted-react', 'assets'), { recursive: true });
    const revision = await paths.writeNarration(file, loadComposition(withVoice), { kind: 'edit', label: 'Narration added' });
    expect(revision?.kind).toBe('edit');
    const props = JSON.parse(await readFile(join(root, 'pasted-react', 'props.json'), 'utf8'));
    expect(props.narration.scenes.map((scene: any) => scene.id)).toEqual(['narration']);
    expect((await stat(join(root, 'pasted-react', 'video.tsx'))).isFile()).toBe(true);
  });
});

describe('a video made of blocks (props.blocks)', () => {
  const catalog = projectStoreOptions.catalog!();
  it('is a document kind: made by createBlocks, summarised without a build, edited as blocks, never as scene data', async () => {
    const id = await store.create(who, 'blocky');
    expect(store.makesBlockProjects).toBe(true);
    await store.createBlocks(who, id, { name: 'Blocky', width: 1080, height: 1920, fps: 30 });
    const dir = join(root, id);
    expect(await store.kind(who, id)).toBe('blocks'); expect(await names(id)).toEqual(['assets', 'props.json', 'video.tsx']);
    const summary = await store.readRaw(who, id);
    expect(summary).toMatchObject({ name: 'Blocky', width: 1080, height: 1920, fps: 30 }); expect(summary.scenes).toHaveLength(1); expect(summary.durationFrames).toBeGreaterThan(0);
    await expect(store.writeRaw(who, id, summary)).rejects.toThrow(/list of blocks/);
    expect(await store.kind(who, id)).toBe('blocks');

    const data = await store.readBlocks(dir);
    const stat = catalog.find(block => block.kind !== 'overlay' && block.id === 'big-stat')!;
    const placed = addBlockInstance(data, catalog, stat.id, { set: { value: '48 h' }, frames: 90 });
    expect(placed).toEqual({ where: 'scenes', index: 1 });
    const overlay = catalog.find(block => block.kind === 'overlay'); if (overlay) expect(addBlockInstance(data, catalog, overlay.id, { at: 10 }).where).toBe('overlays');
    await store.writeBlocks(dir, data, { kind: 'edit', label: 'Added a stat' });
    expect(blockList(await store.readBlocks(dir), catalog).items.map(item => item.block)).toContain(stat.id);
    const slots = blockSlots(await store.readBlocks(dir), catalog), slot = slots.find(item => item.path === 'scenes[1]')!;
    expect(slot.params.find((param: any) => param.name === 'value').value).toBe('48 h');
    expect(slot.params.every((param: any) => ['string', 'number', 'boolean', 'color'].includes(param.type))).toBe(true);

    const again = await store.readBlocks(dir); setBlockInstanceProps(again, catalog, 'scenes[1]', { value: '72 h' });
    expect(() => setBlockInstanceProps(again, catalog, 'scenes[1]', { nonsense: 1 })).toThrow(/no setting/);
    moveBlockInstance(again, 'scenes[1]', 0); expect(again.scenes[0]!.block).toBe(stat.id);
    removeBlockInstance(again, 'scenes[0]'); expect(again.scenes).toHaveLength(1);
    expect(() => removeBlockInstance(again, 'scenes[0]')).toThrow(/at least one scene/);
    expect(() => parseBlockPath('scenes[x]')).toThrow(/not a block/);
    await store.writeBlocks(dir, again, { kind: 'edit', label: 'Rearranged' });

    const list = await store.revisions(who, id);
    expect(list.map(revision => revision.label)).toEqual(['Before AI changes', 'Added a stat', 'Rearranged']);
    expect(list[1]!.changes).toEqual(expect.arrayContaining(['blocks 1 → 2']));
    await store.restore(who, id, 2);
    expect((await store.readBlocks(dir)).scenes).toHaveLength(2);
    expect((await store.revisionRaw(who, id, 1))!.raw.blocks.scenes).toHaveLength(1);
  });

  it('duplicates with the new name, trashes by name, and is the video other jobs build', async () => {
    const id = await store.create(who, 'blocky-two'); await store.createBlocks(who, id, { name: 'Two', width: 1080, height: 1080, fps: 30 });
    const copy = await store.duplicate(who, id, raw => ({ ...raw, name: 'Two copy' }));
    expect(await store.kind(who, copy)).toBe('blocks'); expect((await store.readRaw(who, copy)).name).toBe('Two copy');
    await store.trash(who, copy); expect((await store.trashed(who)).find(item => item.id === copy)?.name).toBe('Two copy');
    const built = await store.readBuilt(join(root, id));
    expect(built.scenes[0].layers.some((layer: any) => layer.type === 'react')).toBe(true);
    const hosted = new FsProjectStore(root, { catalog: projectStoreOptions.catalog });          // no builder: lists and edits, cannot draw
    expect(hosted.makesBlockProjects).toBe(false); expect((await hosted.readRaw(who, id)).name).toBe('Two');
    await expect(hosted.readBuilt(join(root, id))).rejects.toThrow(/needs the builder/);
  });
});
