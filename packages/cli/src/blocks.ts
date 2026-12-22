// Blocks and themes. A block is a React component: a scene (a title, a stat, a quote, a list…) or an overlay (a lower third, a badge…), filled in with plain props and sized from the video.
// Their source is in packages/blocks/src (published as blocks-react): `mr add` copies one into a project to edit, and a video made of blocks (see block-project.ts) lists them as data.
// A theme is a set of colours and type the blocks read; the designed looks and the hand-made themes in the themes folder are listed here.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import catalog from '@ove/blocks/catalog';
import { explainerLookDefs, explainerLooks, lookTokens, themeTokenNames, type VariableDeclaration } from '@ove/schema';

export const themesDir = fileURLToPath(new URL('../themes', import.meta.url));
/** The blocks as React source: beside the CLI in the repo (packages/blocks/src), next to the published package's blocks folder otherwise. */
export const reactBlocksDir = ['../../blocks/src', '../blocks-react'].map(rel => fileURLToPath(new URL(rel, import.meta.url))).find(dir => existsSync(join(dir, 'index.ts')) || existsSync(join(dir, 'big-stat.tsx'))) ?? fileURLToPath(new URL('../blocks-react', import.meta.url));

/** What a block is, without its drawing: enough to list it, choose it and fill it in. Read from the blocks' catalog (packages/blocks/src/catalog.json). */
export type BlockInfo = { id: string; name: string; description: string; category: string; kind: 'scene' | 'overlay'; durationFrames: number; transition?: { type: string; durationFrames: number }; params: Record<string, VariableDeclaration> };
export const blockCatalog = (): BlockInfo[] => catalog as unknown as BlockInfo[];

export type Theme = { id: string; name: string; description: string; variables: Record<string, string | number> };

const idPattern = /^[a-z0-9][a-z0-9-]*$/;
const readJson = async (file: string) => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
async function listThemeFiles(dir: string): Promise<Theme[]> {
  const names = (await readdir(dir)).filter(name => name.endsWith('.json')).sort();
  const items = await Promise.all(names.map(name => readJson(join(dir, name)) as Promise<Theme>));
  for (const item of items) if (!idPattern.test(item.id)) throw new Error(`Theme ids use lowercase letters, digits and dashes, not "${item.id}"`);
  return items;
}

// The designed looks (the explainer's, mr explainer looks) are the themes too, so a video made of blocks and an explainer share one set of designs: each a ground, inks checked for
// contrast, one colour that shouts and one that supports it, a type pairing, a texture and a way of moving.
const titleCase = (id: string) => id.split('-').map(word => word[0]!.toUpperCase() + word.slice(1)).join(' ');
export function lookThemes(): Theme[] {
  return explainerLooks.map(id => ({ id, name: titleCase(id), description: `${explainerLookDefs[id].note[0]!.toUpperCase()}${explainerLookDefs[id].note.slice(1)}.`, variables: { ...lookTokens(id) } }));
}
/** The designed looks, then the hand-made themes in the themes folder that no look has replaced (midnight, signal, espresso). */
export const listThemes = async (root = themesDir) => { const files = await listThemeFiles(root); if (root !== themesDir) return files; const looks = lookThemes(), ids = new Set(looks.map(t => t.id)); return [...files.filter(t => !ids.has(t.id)), ...looks]; };

/** The variable names a theme fills in: palette, type, texture, motion, transition, layout and density. */
export const themeTokens = themeTokenNames;

/** A new canvas of layers: one empty scene (five seconds) for media and text to be placed in. The data a studio's canvas of layers starts from. */
export function emptyComposition(name: string, width: number, height: number, fps = 30): any {
  return { $schema: './composition.schema.json', version: '1.0', id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'video', name, width, height, fps, durationFrames: 'auto', motionBlur: { samples: 4, shutter: 180 }, variables: {}, scenes: [{ id: 'scene-1', name: 'Scene 1', durationFrames: fps * 5, layers: [] }] };
}

/** The blocks there are: the file names in the blocks folder (each is a block id). */
export async function listReactBlocks(root = reactBlocksDir): Promise<string[]> {
  return (await readdir(root).catch(() => [])).filter(name => name.endsWith('.tsx') && name !== 'block-project.tsx').map(name => name.replace(/\.tsx$/, '')).sort();   // block-project.tsx draws a list of blocks; it is not one
}

const pascal = (id: string) => id.split('-').map(part => part[0]!.toUpperCase() + part.slice(1)).join('');
/**
 * Copies a block's React source into a project (`<dir>/blocks/<id>.tsx`), pointed at `motionrender/react`, and says how to use it. The copy is the project's own file to edit;
 * adding the same block again refuses to overwrite it unless `force`.
 */
export async function addReactBlock(id: string, dir: string, options: { force?: boolean; root?: string } = {}): Promise<{ file: string; lines: string[] }> {
  const root = options.root ?? reactBlocksDir, source = join(root, `${id}.tsx`);
  if (!existsSync(source)) { const known = await listReactBlocks(root); throw new Error(`There is no block "${id}". Blocks: ${known.join(', ') || '(none found)'}`); }
  const target = join(dir, 'blocks', `${id}.tsx`);
  if (existsSync(target) && !options.force) throw new Error(`${target} is already there (it may have your edits). Use --force to replace it.`);
  const text = (await readFile(source, 'utf8')).replace(/from '@ove\/react'/g, "from 'motionrender/react'");
  await mkdir(join(dir, 'blocks'), { recursive: true });
  await writeFile(target, text);
  const meta = /export const meta = (\{[\s\S]*?\n\});/.exec(text)?.[1], info = meta ? (new Function(`return ${meta}`)() as { name: string; kind: string; durationFrames: number; transition?: { type: string }; props?: Record<string, unknown> }) : undefined;
  const name = pascal(id), props = Object.keys(info?.props ?? {});
  const example = props.slice(0, 2).map(p => `${p}=${JSON.stringify(info!.props![p])}`).join(' ');
  return { file: target, lines: [
    `Added blocks/${id}.tsx${info ? ` (${info.name}: a ${info.kind} of ${info.durationFrames} frames${info.transition ? `, comes in with a ${info.transition.type}` : ''})` : ''}. It is your file now: edit it freely.`,
    'Use it in your video:',
    `  import ${name} from './blocks/${id}';`,
    info?.kind === 'overlay' ? `  <Sequence from={0} durationInFrames={${info.durationFrames}}><${name} ${example} /></Sequence>   // over whatever is playing` : `  <Sequence from={0} durationInFrames={${info?.durationFrames ?? 90}}><${name} ${example} /></Sequence>`,
    ...(props.length ? [`Props: ${props.join(', ')}`] : []),
    'It reads colours and type from the theme: wrap your video in <ThemeProvider theme="swiss"> (import it from motionrender/react; mr explainer looks lists the looks).',
  ] };
}
