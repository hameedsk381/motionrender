// `mr blocks`, `mr add` and `mr theme`: browse the blocks and themes, put a block in a video made of blocks (or copy its React source into a project), switch a theme.
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { labelKeyframes, type TrackPoint } from './track';
import { addReactBlock, blockCatalog, listThemes } from './blocks';

const option = (argv: string[], name: string) => { const at = argv.indexOf(name); return at < 0 ? undefined : argv[at + 1]; };
const options = (argv: string[], name: string) => argv.flatMap((arg, i) => arg === name && argv[i + 1] !== undefined ? [argv[i + 1]!] : []);
const oldFormat = (target: string) => `${target} is a composition.json, which is no longer a video format. Convert it once with: mr convert ${target}, or start a video made of blocks: mr init <dir> --blocks`;
/** The folder a target names: itself, or the folder of a video file; the current folder when none is given. */
const folderOf = (target: string | undefined) => { const where = target && !target.startsWith('--') ? resolve(target) : process.cwd(); return /\.[jt]sx?$/i.test(where) ? dirname(where) : where; };

export async function runBlocks(argv: string[]): Promise<void> {
  const [blocks, themes] = [blockCatalog(), await listThemes()];
  if (argv.includes('--json')) { console.log(JSON.stringify({ blocks, themes }, null, 2)); return; }
  const effects = blocks.filter(block => block.category === 'effect'), plain = blocks.filter(block => block.category !== 'effect');
  const line = (id: string, text: string, detail: string) => `  ${id.padEnd(20)} ${text.padEnd(50)} ${detail}`;
  const show = (list: typeof blocks, seconds: boolean) => { for (const block of list) console.log(line(block.id, block.description.slice(0, 50), `${seconds ? `${(block.durationFrames / 30).toFixed(1)}s  ` : ''}${Object.keys(block.params).join(', ')}`)); };
  console.log('Scenes (they play one after another):'); show(plain.filter(block => block.kind === 'scene'), true);
  console.log('\nOverlays (they sit over the video from a frame):'); show(plain.filter(block => block.kind === 'overlay'), false);
  console.log('\nEffects (fx-*: motion-graphics effects for footage; give the clip with --set footage=clip.mp4):');
  show(effects, true);
  console.log(`\nThemes: ${themes.map(theme => theme.id).join(', ')}  (mr theme <look> <block project folder>)`);
  console.log('Add one with: mr add <block> <block project folder> [--set name=value] [--frames n] [--at frame]   (mr init <dir> --blocks starts one),\nor mr add <block> [folder | video.tsx] to copy its React source into a project to edit.');
}

export async function runAdd(argv: string[]): Promise<void> {
  const [, blockId, target] = argv;
  if (!blockId || blockId.startsWith('--')) throw new Error('Usage: mr add <block> [folder | video.tsx] [--set name=value] [--frames n] [--at frame] [--index n] [--id name] [--track track.json] [--force]');
  if (target && /\.json$/i.test(target)) throw new Error(oldFormat(target));
  const dir = folderOf(target);
  const { isBlockProject, addToBlockProject, readBlockProject } = await import('./block-project');
  if (!(await isBlockProject(dir))) {
    // Any other project: the block's React source is copied in, to use in a <Sequence> and edit.
    if (option(argv, '--track')) throw new Error('--track puts the path in a video made of blocks (mr init <dir> --blocks); in a code video pass the keyframes to the block yourself');
    const added = await addReactBlock(blockId, dir, { force: argv.includes('--force') });
    console.log(added.lines.join('\n'));
    return;
  }
  const set: Record<string, string> = {};
  for (const pair of options(argv, '--set')) { const at = pair.indexOf('='); if (at < 1) throw new Error(`--set takes name=value, not "${pair}"`); set[pair.slice(0, at)] = pair.slice(at + 1); }
  const trackFile = option(argv, '--track');
  if (trackFile) {
    const block = blockCatalog().find(candidate => candidate.id === blockId);
    if (block && !('xKeys' in block.params)) throw new Error(`${blockId} does not follow a track; --track is for fx-tracked-label`);
    const points = JSON.parse(await readFile(resolve(trackFile), 'utf8')) as TrackPoint[];
    if (!Array.isArray(points) || !points.length || typeof points[0]?.right !== 'number') throw new Error('--track needs a file written by mr track');
    const { width = 1080, height = 1920 } = ((await readBlockProject(dir)) as { config?: { width?: number; height?: number } }).config ?? {};
    const keys = labelKeyframes(points, { width, height }, { width: Math.round(width * 0.3), height: Math.round(Math.min(width, height) * 0.11) });
    set.xKeys = JSON.stringify(keys.xKeys); set.yKeys = JSON.stringify(keys.yKeys);
  }
  const number = (name: string) => { const text = option(argv, name); return text === undefined ? undefined : Number(text); };
  const at = number('--at');
  if (at !== undefined && !(Number.isInteger(at) && at >= 0)) throw new Error('--at needs a frame number, 0 or more');
  const done = await addToBlockProject(dir, blockId, { set, frames: number('--frames'), at, index: number('--index'), id: option(argv, '--id') });
  console.log(`Added ${blockId} to ${dir}: ${done.where === 'overlays' ? `an overlay from frame ${done.at}` : `scene ${done.index + 1}`}, ${done.frames} frames. Look at it: mr make ${join(dir, 'video.tsx')}`);
}

export async function runTheme(argv: string[]): Promise<void> {
  const [, themeId, target] = argv;
  if (!themeId || themeId.startsWith('--')) {
    const themes = await listThemes();
    if (argv.includes('--json')) { console.log(JSON.stringify(themes, null, 2)); return; }
    const width = Math.max(...themes.map(theme => theme.id.length)) + 1;
    for (const theme of themes) console.log(`  ${theme.id.padEnd(width)} ${theme.description}\n  ${''.padEnd(width)}${['bg', 'surface', 'text', 'muted', 'accent', 'accent2'].map(name => `${name} ${theme.variables[name]}`).join('  ')}`);
    console.log('\nApply a look to a video made of blocks with: mr theme <look> <folder>');
    return;
  }
  if (target && /\.json$/i.test(target)) throw new Error(oldFormat(target));
  const dir = folderOf(target);
  const { isBlockProject, setBlockProjectTheme } = await import('./block-project');
  if (!(await isBlockProject(dir))) throw new Error(`${dir} is not a video made of blocks. In a code video, wrap it in <ThemeProvider theme="${themeId}">.`);
  await setBlockProjectTheme(dir, themeId);
  console.log(`Theme of ${dir} is now ${themeId}.`);
}
