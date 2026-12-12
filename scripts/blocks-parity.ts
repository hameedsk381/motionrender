// Does a block converted to React look like the JSON block it came from? For each block: the old way (the block added to a composition, drawn by the canvas runtime) and the new
// way (the component in a one-scene video.tsx, drawn by React), at a few frames, compared with SSIM (1 is identical), and the sounds each finds compared by when they play.
//
//   node node_modules/tsx/dist/cli.mjs scripts/blocks-parity.ts                 every converted block
//   node node_modules/tsx/dist/cli.mjs scripts/blocks-parity.ts big-stat badge  these blocks
//   options: --out <folder> (side-by-side images of the blocks that differ), --min 0.97 (the SSIM below which a block is listed as different)
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRenderer, ffmpegPath, loadComposition } from '../packages/core/src/index';
import { addBlock, copyBlockFiles, emptyComposition, listBlocks } from '../packages/cli/src/blocks';
import { buildVideoSource } from '../packages/cli/src/build';

const args = process.argv.slice(2), option = (name: string) => { const at = args.indexOf(name); return at < 0 ? undefined : args[at + 1]; };
const flagged = new Set(['--out', '--min']);
const wanted = args.filter((a, i) => !a.startsWith('--') && !flagged.has(args[i - 1] ?? ''));
const minimum = Number(option('--min') ?? 0.97), outDir = option('--out') ? resolve(option('--out')!) : undefined;
const W = 1080, H = 1920, root = resolve(import.meta.dirname, '..');
const work = mkdtempSync(join(tmpdir(), 'mr-parity-'));

const ssim = (a: string, b: string): number => {
  const run = spawnSync(ffmpegPath(), ['-v', 'info', '-i', a, '-i', b, '-lavfi', 'ssim', '-f', 'null', '-'], { encoding: 'utf8' });
  const match = /All:([\d.]+)/.exec(run.stderr ?? '');
  return match ? Number(match[1]) : 0;
};
const quiet = async <T>(fn: () => Promise<T>): Promise<T> => { const log = console.log, warn = console.warn; console.log = () => {}; console.warn = () => {}; try { return await fn(); } finally { console.log = log; console.warn = warn; } };

const blocks = (await listBlocks()).filter(b => existsSync(join(root, 'packages/blocks/src', `${b.id}.tsx`)) && (!wanted.length || wanted.includes(b.id)));
const rows: { id: string; kind: string; scores: number[]; sounds: string; note: string }[] = [];

for (const block of blocks) {
  const dir = join(work, block.id); mkdirSync(dir, { recursive: true });
  const frames = [20, Math.floor(block.durationFrames / 2), Math.max(1, block.durationFrames - 12)].filter((f, i, all) => f < block.durationFrames && all.indexOf(f) === i);
  let note = '';
  try {
    // The old way.
    let base: any = emptyComposition('t', W, H);
    if (block.kind === 'overlay') base = { ...base, scenes: [{ id: 'main', name: 'Main', durationFrames: block.durationFrames, layers: [{ id: 'plate', type: 'rect', x: 0, y: 0, width: W, height: H, fill: '#202733' }] }] };
    const added = addBlock(base, block, {}) as any;
    await copyBlockFiles(added.files, dir);   // the old block's React bundle, if it has one
    const old = loadComposition(added.composition);
    const oldSounds = old.scenes.flatMap(scene => soundsIn(scene.layers, scene.startFrame ?? 0)).sort();
    // The new way: the component alone in a video of its own length.
    const plate = block.kind === 'overlay' ? `<div style={{ position: 'absolute', inset: 0, background: '#202733' }} />` : '';
    const source = join(dir, 'video.tsx');
    writeFileSync(source, `import { ThemeProvider } from '@ove/react';\nimport Block from ${JSON.stringify(join(root, 'packages/blocks/src', `${block.id}.tsx`).replace(/\\/g, '/'))};\n` +
      `export const config = { id: 'parity', width: ${W}, height: ${H}, fps: 30, durationInFrames: ${block.durationFrames}${(old as any).background ? `, background: ${JSON.stringify((old as any).background)}` : ''}${old.motionBlur ? `, motionBlur: ${JSON.stringify(old.motionBlur)}` : ''} };\n` +
      `export default function Parity() { return <ThemeProvider theme={{}}>${plate}<Block /></ThemeProvider>; }\n`);
    const built = await quiet(() => buildVideoSource(source));
    const neu = loadComposition(built.raw);
    const newSounds = built.manifest.media.filter(c => c.kind === 'audio').map(c => `${c.src}@${c.from}`).sort();
    const same = JSON.stringify(oldSounds) === JSON.stringify(newSounds);
    const a = await createRenderer(old, { baseDir: dir, concurrency: 1, allowCode: true }), b = await createRenderer(neu, { baseDir: dir, concurrency: 1, allowCode: true });
    const scores: number[] = [];
    try {
      for (const frame of frames) {
        const pa = join(dir, `old-${frame}.png`), pb = join(dir, `new-${frame}.png`);
        await a.captureFrame(frame, pa); await b.captureFrame(frame, pb);
        scores.push(ssim(pa, pb));
        if (outDir && scores.at(-1)! < minimum) { mkdirSync(outDir, { recursive: true }); spawnSync(ffmpegPath(), ['-v', 'error', '-y', '-i', pa, '-i', pb, '-filter_complex', 'hstack', join(outDir, `${block.id}-${frame}.png`)]); }
      }
    } finally { await a.close(); await b.close(); }
    rows.push({ id: block.id, kind: block.kind, scores, sounds: same ? `${newSounds.length} same` : `DIFFER old ${oldSounds.length} new ${newSounds.length}`, note });
  } catch (error) { rows.push({ id: block.id, kind: block.kind, scores: [], sounds: '', note: `ERROR ${(error as Error).message.split('\n')[0]!.slice(0, 120)}` }); }
  const last = rows.at(-1)!; console.log(`${last.id.padEnd(22)} ${last.scores.map(s => s.toFixed(3)).join(' ').padEnd(18)} ${last.sounds.padEnd(10)} ${last.note}`);
}
/** Every sound in a layer tree as `source@frame`, where nested layers start counting from their parent's start. */
function soundsIn(layers: any[], offset: number): string[] { return (layers ?? []).flatMap(l => [...(l.type === 'audio' ? [`${l.src}@${offset + (l.startFrame ?? 0)}`] : []), ...soundsIn(l.children, offset + (l.startFrame ?? 0))]); }

const worst = (r: { scores: number[] }) => (r.scores.length ? Math.min(...r.scores) : -1);
const different = rows.filter(r => r.note || worst(r) < minimum || r.sounds.startsWith('DIFFER'));
console.log(`\n${rows.length - different.length} of ${rows.length} blocks match (SSIM ≥ ${minimum} at every frame, same sounds). Different:`);
for (const r of different.sort((a, b) => worst(a) - worst(b))) console.log(`  ${r.id.padEnd(22)} worst ${worst(r).toFixed(3)}  ${r.sounds}  ${r.note}`);
rmSync(work, { recursive: true, force: true });
process.exit(0);
