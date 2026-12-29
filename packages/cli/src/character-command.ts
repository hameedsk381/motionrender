// `mr character <folder of drawings>`: turns drawings of one figure, a file per pose, into a character that can act in a video.tsx: the background taken away, the
// eyes and mouth found, and a sheet (theo.json) that <Character> reads. No AI and no key: the drawings are made elsewhere, by hand or with any image tool.
import { spawn } from 'node:child_process';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { basename, extname, join, relative, resolve } from 'node:path';
import { ensureFfmpeg, ffmpegPath, ffprobePath } from '@ove/ffmpeg';
import type { CharacterSheet } from '@ove/react';
import { clearPage, findFace, groundOf, keyOut, withoutMouth, type Picture } from './cut-out';

const run = (bin: string, args: string[], input?: Uint8Array): Promise<Buffer> => new Promise((done, fail) => {
  const child = spawn(bin, args, { stdio: ['pipe', 'pipe', 'pipe'] }), out: Buffer[] = []; let errors = '';
  child.stdout.on('data', (chunk: Buffer) => out.push(chunk)); child.stderr.on('data', chunk => { errors += chunk; });
  child.on('error', fail); child.stdin.on('error', () => {});
  child.on('close', code => (code === 0 ? done(Buffer.concat(out)) : fail(new Error(errors.trim().split('\n').pop() || `${basename(bin)} failed`))));
  child.stdin.end(input);
});
async function read(file: string): Promise<Picture> {
  const [width, height] = (await run(ffprobePath(), ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file])).toString().trim().split(',').map(Number) as [number, number];
  return { width, height, data: new Uint8Array(await run(ffmpegPath(), ['-v', 'error', '-i', file, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'])) };
}
const write = (file: string, { data, width, height }: Picture) => run(ffmpegPath(), ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${width}x${height}`, '-i', '-', '-frames:v', '1', file], data);

export type CharacterResult = { sheet: CharacterSheet; file: string; notes: string[] };
export async function makeCharacter(drawings: string, options: { dir?: string; name?: string; gaps?: Record<string, [number, number][]> } = {}): Promise<CharacterResult> {
  await ensureFfmpeg();
  const from = resolve(drawings), dir = resolve(options.dir ?? '.'), name = (options.name ?? basename(from)).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'character';
  const files = (await readdir(from)).filter(file => /\.(png|jpe?g|webp)$/i.test(file)).sort();
  if (!files.length) throw new Error(`${from} has no drawings: put one picture per pose in it (talk.png, point.png), all the same size with the figure in the same place`);
  const poseOf = (file: string) => basename(file, extname(file)).toLowerCase().replace(/^\d+[_-]/, '').replace(/[^a-z0-9]+/g, '-');
  const twice = files.map(poseOf).find((pose, i, all) => all.indexOf(pose) !== i);
  if (twice) throw new Error(`Two drawings are called "${twice}": give each pose its own name`);
  const unknown = Object.keys(options.gaps ?? {}).find(pose => !files.some(file => poseOf(file) === pose));
  if (unknown) throw new Error(`--gap names "${unknown}", but the drawings are ${files.map(poseOf).join(', ')}`);
  const out = join(dir, 'assets', name), notes: string[] = [], sheet: CharacterSheet = { name, width: 0, height: 0, poses: {} };
  await mkdir(out, { recursive: true });
  for (const file of files) {
    const pose = poseOf(file), picture = await read(join(from, file)), ground = groundOf(picture);
    if (!sheet.width) { sheet.width = picture.width; sheet.height = picture.height; }
    else if (picture.width !== sheet.width || picture.height !== sheet.height) throw new Error(`${file} is ${picture.width}x${picture.height}, but the first drawing is ${sheet.width}x${sheet.height}: every pose needs the same size, or the figure jumps`);
    if (ground === 'white') { clearPage(picture, options.gaps?.[pose]); if (!options.gaps?.[pose]) notes.push(`${pose}: on white, so gaps inside the figure (between an arm and the body) stay white. Name a point in each with --gap ${pose}:x,y, or draw it on flat green`); }
    else if (Array.isArray(ground)) keyOut(picture, ground);
    else if (!ground) notes.push(`${pose}: its background is not white or one flat colour, so it was left as it is`);
    const src = `assets/${name}/${pose}.png`, found = findFace(picture);
    await write(join(out, `${pose}.png`), picture);
    if (!found) { notes.push(`${pose}: no open eyes found, so it cannot blink or speak (fine for a pose that passes quickly)`); sheet.poses[pose] = { src }; continue; }
    sheet.poses[pose] = { src, ...found.face };
    if (found.face.mouth) { await write(join(out, `${pose}-bare.png`), withoutMouth(picture, found.face, found.mouthCells)); sheet.poses[pose]!.bare = `assets/${name}/${pose}-bare.png`; }
    else notes.push(`${pose}: eyes found but no mouth, so it cannot speak`);
  }
  const file = join(dir, `${name}.json`);
  await writeFile(file, `${JSON.stringify(sheet, null, 2)}\n`);
  return { sheet, file, notes };
}

const usage = 'Usage: mr character <folder of drawings> [--name theo] [--dir .] [--gap pose:x,y] [--json]   (one picture per pose, all the same size, on white or flat green)';
export async function runCharacter(argv: string[]): Promise<void> {
  const value = (name: string) => { const at = argv.indexOf(name); return at < 0 ? undefined : argv[at + 1]; };
  if (!argv[1] || argv[1].startsWith('--')) throw new Error(usage);
  const gaps: Record<string, [number, number][]> = {};
  argv.forEach((arg, i) => { if (arg !== '--gap') return; const match = /^([a-z0-9-]+):(\d+),(\d+)$/i.exec(argv[i + 1] ?? ''); if (!match) throw new Error('--gap takes pose:x,y, e.g. --gap talk:774,640'); (gaps[match[1]!.toLowerCase()] ??= []).push([Number(match[2]), Number(match[3])]); });
  const { sheet, file, notes } = await makeCharacter(argv[1], { dir: value('--dir'), name: value('--name'), gaps });
  if (argv.includes('--json')) { console.log(JSON.stringify({ sheet, file, notes }, null, 2)); return; }
  const poses = Object.entries(sheet.poses), id = sheet.name.replace(/-(\w)/g, (_, c: string) => c.toUpperCase()), first = poses.find(([, pose]) => pose.bare)?.[0] ?? poses[0]![0];
  console.log(`${sheet.name}: ${poses.map(([name, pose]) => `${name}${pose.bare ? ' (speaks)' : ''}`).join(', ')}\n  ${relative(process.cwd(), file) || file}, pictures in assets/${sheet.name}/${notes.map(note => `\n  note ${note}`).join('')}

In video.tsx (words come from mr voice):
import { Character, blinkAt, characterAssets, mouthAt } from 'motionrender/react';
import ${id} from './${sheet.name}.json';

config: assets: [...characterAssets(${id})]
<Character sheet={${id}} pose="${first}" mouth={mouthAt(words, frame / fps)} blink={blinkAt(frame / fps, [1, 3.5])} height={900} />`);
}
