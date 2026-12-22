// Where projects live. A project is a folder (video.tsx + props.json, or the older composition.json; assets/, history/). The studio reaches projects only through ProjectStore, and
// every call says who is asking (a Principal), so the local folder store here can be replaced by a database and object storage without
// touching routes or jobs. Jobs that need real files (Chromium, ffmpeg) ask for a workdir: a local folder holding the project's files.
import { createHash } from 'node:crypto';
import { cp, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, extname, isAbsolute, join, relative as relativePath, resolve, sep } from 'node:path';
import { ensureBaseline, listRevisions, readRevisionRaw, restoreRevision, saveRevision, type Revision, type RevisionMeta } from './history';
import { blocksSource, blocksSummary, documentKind, narrationBlock, newBlocksData, overlayNarration, readPropsFile, stripNarration, viewerFor, type BlockMeta, type BlocksData, type DocKind } from './project-doc';

export * from './history';
export * from './project-doc';
export * from './ai-settings';
export * from './stock-settings';
/** Who is asking. Local use has one fixed principal; a hosted API makes one per signed-in user. */
export type Principal = { userId: string; tenantId: string };
export const LOCAL_PRINCIPAL: Principal = { userId: 'local', tenantId: 'local' };
/** `sha256` and `addedAt` are recorded when a file is uploaded; files placed in the folder by hand have neither. */
/** Where a stock file came from, kept with it so the video can credit it. */
export type StockCredit = { provider: string; author: string; authorUrl?: string; pageUrl: string; license: string };
export type StoredAsset = { name: string; path: string; kind: string; bytes: number; sha256?: string; addedAt?: string; credit?: StockCredit };
/** What an upload records about a file, kept in assets/.manifest.json beside the files so the hash is computed once, not on every listing. */
type UploadRecord = { sha256: string; bytes: number; addedAt: string; originalName: string; credit?: StockCredit };
const manifestPath = (folder: string) => join(folder, '.manifest.json');
async function readManifest(folder: string): Promise<Record<string, UploadRecord>> { try { const parsed = JSON.parse(await readFile(manifestPath(folder), 'utf8')); return parsed && typeof parsed === 'object' ? parsed : {}; } catch { return {}; } }
/** The JSON files a project keeps at its root, each with its own revision history. */
export type ProjectFile = 'composition.json' | 'production.json' | 'video.plan.json';

export type TrashedProject = { key: string; id: string; name: string; trashedAt: number };
const trashKey = /^(.+)-(\d{13})$/;

export interface ProjectStore {
  /** Folder names under the principal's space; not every one is a valid project. */
  ids(who: Principal): Promise<string[]>;
  exists(who: Principal, id: string): Promise<boolean>;
  projectExists(who: Principal, id: string): Promise<boolean>;
  /** Makes an empty project folder named after `name` and gives its id (a name that is taken gets -2, -3, ...). */
  create(who: Principal, name: string): Promise<string>;
  readRaw(who: Principal, id: string): Promise<any>;
  /** With `meta`, the change is kept as a numbered revision (and what was there before, the first time). */
  writeRaw(who: Principal, id: string, raw: unknown, meta?: RevisionMeta): Promise<void>;
  /** The production manifest, or undefined while the project has only a composition. */
  readProduction(who: Principal, id: string): Promise<any | undefined>;
  writeProduction(who: Principal, id: string, raw: unknown, meta?: RevisionMeta): Promise<void>;
  productionModified(who: Principal, id: string): Promise<number | undefined>;
  readVideoPlan(who: Principal, id: string): Promise<any | undefined>;
  writeVideoPlan(who: Principal, id: string, raw: unknown, meta?: RevisionMeta): Promise<void>;
  videoPlanModified(who: Principal, id: string): Promise<number | undefined>;
  modified(who: Principal, id: string): Promise<number>;
  duplicate(who: Principal, id: string, rename: (raw: any) => any): Promise<string>;
  /** Moves the project aside so it can be brought back by hand. */
  trash(who: Principal, id: string): Promise<void>;
  /** What trash() moved aside, newest first. `key` is what untrash() takes. */
  trashed(who: Principal): Promise<TrashedProject[]>;
  /** Brings a trashed project back under its old name (-2, -3… if that name is taken again) and gives its id. */
  untrash(who: Principal, key: string): Promise<string>;
  assets(who: Principal, id: string): Promise<StoredAsset[]>;
  putAsset(who: Principal, id: string, name: string, bytes: Buffer, credit?: StockCredit): Promise<StoredAsset[]>;
  /** Removes one uploaded media file and returns what is left. */
  deleteAsset(who: Principal, id: string, name: string): Promise<StoredAsset[]>;
  /** A file the product itself ships that a project's layers draw from (a block's React bundle). Never reachable from an upload: only a named bundle, written by the server. */
  /** The saved thumbnail, only while it is newer than the composition. */
  thumb(who: Principal, id: string): Promise<Buffer | undefined>;
  putThumb(who: Principal, id: string, png: Buffer): Promise<void>;
  revisions(who: Principal, id: string, file?: ProjectFile): Promise<Revision[]>;
  revisionRaw(who: Principal, id: string, n: number, file?: ProjectFile): Promise<{ raw: any; revision: Revision } | undefined>;
  restore(who: Principal, id: string, n: number, file?: ProjectFile): Promise<Revision>;
  /** Bytes this principal's projects take up on disk. */
  usedBytes(who: Principal): Promise<number>;
  /** A local folder with the project's files, for work that needs real files. Call commit() when the work wrote something. */
  workdir(who: Principal, id: string): Promise<{ dir: string; commit(): Promise<void> }>;
}

export const assetKinds: Record<string, string> = { '.png': 'image', '.jpg': 'image', '.jpeg': 'image', '.webp': 'image', '.gif': 'image', '.mp4': 'video', '.mov': 'video', '.webm': 'video', '.mkv': 'video', '.mp3': 'audio', '.wav': 'audio', '.m4a': 'audio', '.ogg': 'audio', '.aac': 'audio', '.flac': 'audio', '.glb': 'model' };
export const slugify = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'untitled';

/** True when target is a file or folder strictly below root (root itself is not allowed). */
export function within(root: string, target: string): boolean {
  const rel = relativePath(resolve(root), resolve(target));
  return rel !== '' && rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel);
}

const tenantPattern = /^[a-zA-Z0-9_-]{1,64}$/;
const idPattern = /^[^\\/:*?"<>|\0]+$/;

/** Projects as folders under one root. The local principal uses the root itself; any other tenant gets its own folder, `_tenants/<id>`. */
/** What the store cannot do by itself: build a video.tsx into the composition the renderer reads (the CLI has esbuild), and say what the generated viewer cannot draw yet. */
export type StoreOptions = {
  build?: (videoFile: string) => Promise<any>;
  /** Problems with drawing this composition as a React video; none means a project may be kept as video.tsx + props.json. Without it, the store writes composition.json. */
  problems?: (composition: any) => string[];
  /** The blocks a video made of blocks can use (id, params, default length): read without loading any React. Without it the store does not make block projects. */
  catalog?: () => BlockMeta[];
};
const blocksError = () => new Error('This video is a list of blocks: change its blocks (add, remove, move, set their settings), not its scene data');
const codeError = () => new Error('This video is code (video.tsx), so it is edited as code, not as scene data');

export class FsProjectStore implements ProjectStore {
  readonly root: string;
  readonly options: StoreOptions;
  constructor(root: string, options: StoreOptions = {}) { this.root = resolve(root); this.options = options; }

  /** The folder this principal's projects live in. */
  tenantRoot(who: Principal): string {
    if (who.tenantId === LOCAL_PRINCIPAL.tenantId) return this.root;
    if (!tenantPattern.test(who.tenantId)) throw new Error('That account name is not valid');
    return join(this.root, '_tenants', who.tenantId);
  }
  /** A path inside the principal's space: relative values resolve from `base` (default: the space itself), absolute ones must already be inside. */
  resolve(who: Principal, value: string, label = 'path', base?: string): string {
    const space = this.tenantRoot(who), target = isAbsolute(value) ? resolve(value) : resolve(base ?? space, value);
    if (!within(space, target)) throw new Error(`${label} must be inside ${space}`);
    return target;
  }
  /** The path as the studio shows and serves it: forward slashes, relative to the principal's space. */
  relative(who: Principal, file: string): string { return relativePath(this.tenantRoot(who), file).split(sep).join('/'); }
  projectDir(who: Principal, id: string): string {
    if (typeof id !== 'string' || !id || id.startsWith('.') || !idPattern.test(id)) throw new Error('That project name is not valid');
    return this.resolve(who, id, 'project');
  }
  /** One of the project's root JSON files; anything else is refused rather than turned into a path. */
  private named(who: Principal, id: string, file: ProjectFile) {
    if (file !== 'composition.json' && file !== 'production.json' && file !== 'video.plan.json') throw new Error(`"${file}" is not one of this project's files`);
    return join(this.projectDir(who, id), file);
  }

  async ids(who: Principal) {
    const entries = await readdir(this.tenantRoot(who), { withFileTypes: true }).catch(() => []);
    return entries.filter(entry => entry.isDirectory() && !entry.name.startsWith('.') && !entry.name.startsWith('_')).map(entry => entry.name);
  }
  async exists(who: Principal, id: string) { return (await documentKind(this.projectDir(who, id))) !== 'none'; }
  /** What the project's video is: json, data (video.tsx + props.json), code (a video.tsx written by hand or by a model) or none yet. */
  kind(who: Principal, id: string): Promise<DocKind> { return documentKind(this.projectDir(who, id)); }
  /** A project made by "New" has a folder but no composition until its first job writes one; uploads may still land there. */
  async projectExists(who: Principal, id: string) { return stat(this.projectDir(who, id)).then(info => info.isDirectory(), () => false); }

  async create(who: Principal, name: string) {
    const space = this.tenantRoot(who); await mkdir(space, { recursive: true });
    const taken = new Set((await readdir(space).catch(() => [])).map(String)), base = slugify(name);
    let id = base, n = 1; while (taken.has(id)) id = `${base}-${++n}`;
    await mkdir(join(space, id, 'assets'), { recursive: true });
    return id;
  }
  private async readJson(file: string) { return JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, '')); }
  private async writeJson(file: string, raw: unknown, meta?: RevisionMeta) {
    if (meta) await ensureBaseline(file);
    await writeFile(file, JSON.stringify(raw, null, 2) + '\n');
    if (meta) await saveRevision(file, meta);
  }
  /** The file that holds the project's video: video.tsx for a React video, composition.json otherwise. */
  async docFile(dir: string) { const kind = await documentKind(dir); return join(dir, kind === 'data' || kind === 'blocks' || kind === 'code' ? 'video.tsx' : 'composition.json'); }
  /** When the video (any of the files that make it) last changed. */
  private async docModified(dir: string) {
    const times = await Promise.all(['composition.json', 'video.tsx', 'props.json'].map(name => stat(join(dir, name)).then(info => info.mtimeMs, () => 0)));
    return Math.max(...times);
  }
  /** The composition as the studio edits it: a data project's scenes (with its voice laid over), a code project as built, or composition.json. */
  async readDoc(dir: string): Promise<any> {
    const kind = await documentKind(dir);
    if (kind === 'data') { const props = await readPropsFile(dir); return overlayNarration(props.composition!, props.narration); }
    if (kind === 'blocks') { const props = await readPropsFile(dir); return blocksSummary(props.blocks as BlocksData, this.options.catalog?.() ?? []); }   // a summary (size, length, scenes) for lists; readBuilt draws it
    if (kind === 'code') { if (!this.options.build) throw codeError(); return this.options.build(join(dir, 'video.tsx')); }
    return this.readJson(join(dir, 'composition.json'));
  }
  /** The composition to render: a React video is built (its bundle and sound found), anything else is read as it is. */
  async readBuilt(dir: string): Promise<any> {
    const kind = await documentKind(dir);
    if ((kind === 'data' || kind === 'code' || kind === 'blocks') && this.options.build) return this.options.build(join(dir, 'video.tsx'));
    if (kind === 'blocks') throw new Error('Drawing a video made of blocks needs the builder, which this server does not have');
    return this.readDoc(dir);
  }
  /** Saves an edited composition: into props.json for a data project (falling back to composition.json when the viewer cannot draw it), composition.json otherwise. A code video is never rewritten as data. */
  async writeDoc(dir: string, raw: any, meta?: RevisionMeta) {
    const kind = await documentKind(dir), json = () => this.writeJson(join(dir, 'composition.json'), raw, meta);
    if (kind === 'code') throw codeError();
    if (kind === 'blocks') throw blocksError();
    if (kind === 'json') return json();
    const drawable = !!this.options.problems && !this.options.problems(raw).length;
    if (kind === 'none') {
      if (!drawable) return json();
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, 'video.tsx'), viewerFor(raw)); await writeFile(join(dir, 'props.json'), JSON.stringify({ composition: raw }, null, 2) + '\n');
      if (meta) await saveRevision(join(dir, 'video.tsx'), meta);
      return;
    }
    // data: the scenes are props.composition.
    const video = join(dir, 'video.tsx'), props = await readPropsFile(dir);
    if (!drawable) {
      // What was drawn with the generated view can no longer be: the project becomes a composition.json, as it was before the view existed.
      if (meta) await ensureBaseline(video);
      await writeFile(join(dir, 'composition.json'), JSON.stringify(raw, null, 2) + '\n');
      await rm(video, { force: true }); await rm(join(dir, 'props.json'), { force: true });
      if (meta) await saveRevision(join(dir, 'composition.json'), meta);
      return;
    }
    if (meta) await ensureBaseline(video);
    const data = stripNarration(raw, props.narration, props.composition);
    await writeFile(video, viewerFor(data));
    await writeFile(join(dir, 'props.json'), JSON.stringify({ ...props, composition: data }, null, 2) + '\n');
    if (meta) await saveRevision(video, meta);
  }
  /** Records narration or captions: a React video keeps them as props.json's narration block (whatever the component is), a composition.json is rewritten with them. */
  async writeNarration(dir: string, narrated: any, meta?: RevisionMeta) {
    const kind = await documentKind(dir);
    if (kind === 'json' || kind === 'none') return this.writeJson(join(dir, 'composition.json'), narrated, meta);
    const video = join(dir, 'video.tsx'), props = await readPropsFile(dir);
    if (meta) await ensureBaseline(video);
    await writeFile(join(dir, 'props.json'), JSON.stringify({ ...props, narration: narrationBlock(narrated, props.narration) }, null, 2) + '\n');
    if (meta) await saveRevision(video, meta);
  }
  /** The blocks of a video made of blocks (props.blocks). */
  async readBlocks(dir: string): Promise<BlocksData> {
    if ((await documentKind(dir)) !== 'blocks') throw new Error('This video is not a list of blocks');
    return JSON.parse(JSON.stringify((await readPropsFile(dir)).blocks));
  }
  /** Saves edited blocks as one change (kept as a numbered revision of video.tsx + props.json). */
  async writeBlocks(dir: string, blocks: BlocksData, meta?: RevisionMeta) {
    if ((await documentKind(dir)) !== 'blocks') throw new Error('This video is not a list of blocks');
    const video = join(dir, 'video.tsx'), props = await readPropsFile(dir);
    if (meta) await ensureBaseline(video);
    await writeFile(join(dir, 'props.json'), JSON.stringify({ ...props, blocks }, null, 2) + '\n');
    if (meta) await saveRevision(video, meta);
  }
  /** Starts an empty video made of blocks in a project folder. Only where the store knows the blocks and can build them to draw (a catalog and a builder were given): a server that cannot draw them keeps making scene data. */
  get makesBlockProjects() { return !!this.options.catalog && !!this.options.build; }
  async createBlocks(who: Principal, id: string, canvas: { name: string; width: number; height: number; fps: number }) {
    const dir = this.projectDir(who, id); await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'video.tsx'), blocksSource);
    await writeFile(join(dir, 'props.json'), JSON.stringify({ blocks: newBlocksData(canvas.name, canvas.width, canvas.height, canvas.fps) }, null, 2) + '\n');
  }
  async readRaw(who: Principal, id: string) { return this.readDoc(this.projectDir(who, id)); }
  async writeRaw(who: Principal, id: string, raw: unknown, meta?: RevisionMeta) { await this.writeDoc(this.projectDir(who, id), raw, meta); }
  async readProduction(who: Principal, id: string) {
    try { return await this.readJson(this.named(who, id, 'production.json')); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined; throw error; }
  }
  async writeProduction(who: Principal, id: string, raw: unknown, meta?: RevisionMeta) { await this.writeJson(this.named(who, id, 'production.json'), raw, meta); }
  async productionModified(who: Principal, id: string) {
    try { return (await stat(this.named(who, id, 'production.json'))).mtimeMs; }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined; throw error; }
  }
  async readVideoPlan(who: Principal, id: string) {
    try { return await this.readJson(this.named(who, id, 'video.plan.json')); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined; throw error; }
  }
  async writeVideoPlan(who: Principal, id: string, raw: unknown, meta?: RevisionMeta) { await this.writeJson(this.named(who, id, 'video.plan.json'), raw, meta); }
  async videoPlanModified(who: Principal, id: string) {
    try { return (await stat(this.named(who, id, 'video.plan.json'))).mtimeMs; }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined; throw error; }
  }
  async modified(who: Principal, id: string) {
    const [composition, production] = await Promise.all([this.docModified(this.projectDir(who, id)).then(time => { if (!time) throw Object.assign(new Error('no video'), { code: 'ENOENT' }); return time; }), this.productionModified(who, id)]);
    return Math.max(composition, production ?? 0);
  }

  async duplicate(who: Principal, id: string, rename: (raw: any) => any) {
    const kind = await this.kind(who, id), raw = kind === 'code' || kind === 'blocks' ? undefined : await this.readRaw(who, id), copy = await this.create(who, `${id.replace(/-\d+$/, '')}-copy`);
    // History, the saved thumbnail and the build folder belong to the original.
    await cp(this.projectDir(who, id), this.projectDir(who, copy), { recursive: true, filter: source => !/[\\/](history|\.studio|\.motionrender)([\\/]|$)/.test(source) });
    const target = this.projectDir(who, copy);
    if (kind === 'data') { const props = await readPropsFile(target); const renamed = rename(props.composition); await writeFile(join(target, 'props.json'), JSON.stringify({ ...props, composition: renamed }, null, 2) + '\n'); await writeFile(join(target, 'video.tsx'), viewerFor(renamed)); }
    else if (kind === 'blocks') { const props = await readPropsFile(target), blocks = props.blocks as BlocksData; blocks.config = { ...(blocks.config ?? {}), name: rename({ name: blocks.config?.name ?? id }).name }; await writeFile(join(target, 'props.json'), JSON.stringify({ ...props, blocks }, null, 2) + '\n'); }
    else if (kind === 'json') await writeFile(join(target, 'composition.json'), JSON.stringify(rename(raw), null, 2) + '\n');
    return copy;
  }
  async trash(who: Principal, id: string) {
    const dir = this.projectDir(who, id), trash = join(this.tenantRoot(who), '.trash'); await mkdir(trash, { recursive: true });
    await rename(dir, join(trash, `${id}-${Date.now()}`));
  }
  async trashed(who: Principal): Promise<TrashedProject[]> {
    const trash = join(this.tenantRoot(who), '.trash'), out: TrashedProject[] = [];
    for (const entry of await readdir(trash, { withFileTypes: true }).catch(() => [])) {
      const match = entry.isDirectory() ? trashKey.exec(entry.name) : null; if (!match) continue;
      const name = await this.readDoc(join(trash, entry.name)).then(raw => typeof raw?.name === 'string' ? raw.name : match[1]!, () => match[1]!);
      out.push({ key: entry.name, id: match[1]!, name, trashedAt: Number(match[2]) });
    }
    return out.sort((a, b) => b.trashedAt - a.trashedAt);
  }
  async untrash(who: Principal, key: string) {
    const match = typeof key === 'string' ? trashKey.exec(key) : null; if (!match || !idPattern.test(key)) throw new Error('That is not a trashed project');
    const space = this.tenantRoot(who), from = join(space, '.trash', key);
    if (!await stat(from).then(info => info.isDirectory(), () => false)) throw new Error('That project is no longer in the trash');
    const taken = new Set((await readdir(space).catch(() => [])).map(String)); let id = match[1]!, n = 1; while (taken.has(id)) id = `${match[1]}-${++n}`;
    await rename(from, join(space, id));
    return id;
  }

  async assets(who: Principal, id: string): Promise<StoredAsset[]> {
    const folder = join(this.projectDir(who, id), 'assets'), out: StoredAsset[] = [], manifest = await readManifest(folder);
    for (const name of await readdir(folder).catch(() => [] as string[])) {
      const kind = assetKinds[extname(name).toLowerCase()]; if (!kind) continue;
      const bytes = (await stat(join(folder, name))).size, record = manifest[name];
      // A file whose size no longer matches its record was replaced by hand: the old hash would be a false statement about it.
      out.push({ name, path: `assets/${name}`, kind, bytes, ...(record && record.bytes === bytes ? { sha256: record.sha256, addedAt: record.addedAt, ...(record.credit ? { credit: record.credit } : {}) } : {}) });
    }
    return out;
  }
  async putAsset(who: Principal, id: string, name: string, bytes: Buffer, credit?: StockCredit) {
    const clean = name.split(/[\\/]/).pop()!.replace(/[^A-Za-z0-9._-]+/g, '-');
    if (!assetKinds[extname(clean).toLowerCase()]) throw new Error(`Pictures, video and audio only (${Object.keys(assetKinds).join(' ')})`);
    const folder = join(this.projectDir(who, id), 'assets'); await mkdir(folder, { recursive: true });
    const taken = new Set(await readdir(folder).catch(() => [])); let final = clean;
    for (let n = 2; taken.has(final); n++) final = clean.replace(/(\.[^.]*)?$/, `-${n}$1`);
    await writeFile(join(folder, final), bytes);
    const manifest = await readManifest(folder);
    manifest[final] = { sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length, addedAt: new Date().toISOString(), originalName: name, ...(credit ? { credit } : {}) };
    await writeFile(manifestPath(folder), JSON.stringify(manifest, null, 2) + '\n');
    return this.assets(who, id);
  }

  async deleteAsset(who: Principal, id: string, name: string) {
    // Only a plain file name in this project's assets folder: no paths, and only the kinds an upload accepts.
    if (name !== name.split(/[\\/]/).pop() || !assetKinds[extname(name).toLowerCase()]) throw new Error(`"${name}" is not a media file in this project`);
    const folder = join(this.projectDir(who, id), 'assets'), target = join(folder, name);
    if (!await stat(target).then(info => info.isFile(), () => false)) throw new Error(`There is no media file "${name}" in this project`);
    await rm(target);
    const manifest = await readManifest(folder);
    if (name in manifest) { delete manifest[name]; await writeFile(manifestPath(folder), JSON.stringify(manifest, null, 2) + '\n'); }
    return this.assets(who, id);
  }


  async thumb(who: Principal, id: string) {
    const cache = join(this.projectDir(who, id), '.studio', 'thumb.png');
    const [source, cached] = await Promise.all([this.docModified(this.projectDir(who, id)), stat(cache).catch(() => undefined)]);
    return cached && source && cached.mtimeMs >= source ? readFile(cache) : undefined;
  }
  async putThumb(who: Principal, id: string, png: Buffer) {
    const cache = join(this.projectDir(who, id), '.studio', 'thumb.png');
    await mkdir(dirname(cache), { recursive: true }); await writeFile(cache, png);
  }

  async usedBytes(who: Principal) {
    const walk = async (dir: string): Promise<number> => { let total = 0; for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) { const path = join(dir, entry.name); total += entry.isDirectory() ? (entry.name === '_tenants' ? 0 : await walk(path)) : (await stat(path).catch(() => ({ size: 0 }))).size; } return total; };
    return walk(this.tenantRoot(who));
  }
  /** The file whose history is meant: 'composition.json' names the project's video, which is video.tsx for a React video. */
  private async history(who: Principal, id: string, file: ProjectFile) { return file === 'composition.json' ? this.docFile(this.projectDir(who, id)) : this.named(who, id, file); }
  /** A name that is not one of the project's files is refused at once, not as a failed promise. */
  private check(who: Principal, id: string, file: ProjectFile) { this.named(who, id, file); }
  revisions(who: Principal, id: string, file: ProjectFile = 'composition.json') { this.check(who, id, file); return this.history(who, id, file).then(listRevisions); }
  async revisionRaw(who: Principal, id: string, n: number, file: ProjectFile = 'composition.json') {
    this.check(who, id, file);
    const found = await readRevisionRaw(await this.history(who, id, file), n);
    if (!found || typeof found.raw?.['video.tsx'] !== 'string') return found;
    // A React video's revision holds video.tsx and props.json; what the studio compares is the scenes.
    let props: any; try { props = JSON.parse(found.raw['props.json'] ?? 'null'); } catch { props = undefined; }
    if (props?.blocks) return { raw: { ...blocksSummary(props.blocks, this.options.catalog?.() ?? []), blocks: props.blocks }, revision: found.revision };
    return props?.composition ? { raw: overlayNarration(props.composition, props.narration), revision: found.revision } : found;
  }
  restore(who: Principal, id: string, n: number, file: ProjectFile = 'composition.json') { this.check(who, id, file); return this.history(who, id, file).then(history => restoreRevision(history, n)); }
  async workdir(who: Principal, id: string) { return { dir: this.projectDir(who, id), commit: async () => {} }; }
}

export { S3Client, loadS3ConfigFromEnv, type S3Config, type S3UploadResult } from './s3';
