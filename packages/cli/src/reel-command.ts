// `mr reel`: a faceless short, from a script. A reel is a folder with reel.json (the spoken lines, one picture or clip per line, the look) and a video.tsx that turns it
// into a vertical video: each picture moves slowly under its line, the narration is recorded line by line with a free Edge voice (Telugu, Hindi, English and the other Edge
// languages), and bold word-timed captions pop in as each word is said. The pictures themselves come from anywhere (an AI generator, stock, your own): drop them under assets/.
//   mr reel init my-reel --voice te-IN-ShrutiNeural     the folder, with a sample script (--template 3d: a low-poly 3D world the camera flies through)
//   mr reel voice my-reel                               record the lines and time every word
//   mr reel build my-reel [--draft | --final]           record, then check and render (the same as mr make)
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeVoice } from './voice-command';

export const starterReelDir = fileURLToPath(new URL('../starter-reel', import.meta.url));
/** The 3D explainer starter: a low-poly world (scene.tsx) with a camera flying through it, one spoken line per beat. */
export const starterReel3dDir = fileURLToPath(new URL('../starter-reel-3d', import.meta.url));
const option = (argv: string[], name: string) => { const index = argv.indexOf(name); return index < 0 ? undefined : argv[index + 1]; };

export type ReelWord = { text: string; start: number; end: number };
export type ReelLineTiming = { start: number; frames: number; audio: string; words: ReelWord[] };
export type ReelTiming = { fps: number; totalFrames: number; lines: ReelLineTiming[] };
export type ReelRecording = { audio: string; seconds: number; words: ReelWord[] };

/** Cuts the recorded lines end to end: each shot lasts as long as its line plus a short gap, and the last one keeps a tail so the final word is not clipped. */
export function planReel(recordings: ReelRecording[], fps = 30, gapFrames = 6, tailFrames = 12): ReelTiming {
  let start = 0;
  const lines = recordings.map((recording, i) => {
    const frames = Math.ceil(recording.seconds * fps) + (i === recordings.length - 1 ? tailFrames : gapFrames);
    const line: ReelLineTiming = { start, frames, audio: recording.audio, words: recording.words };
    start += frames;
    return line;
  });
  return { fps, totalFrames: Math.max(30, start), lines };
}

const ENGLISH = [
  { say: 'What does a street food cart really earn?', illustration: 'truck', kicker: 'STREET FOOD MATHS', title: 'Pani puri' },
  { say: 'One plate sells for twenty rupees.', illustration: 'coin', title: '₹20 a plate' },
  { say: 'Flour, water and spices cost just eight.', illustration: 'bars', title: 'Cost: ₹8' },
  { say: 'That is twelve rupees of profit on every plate.', illustration: 'bolt', title: 'Profit: ₹12' },
];

/** Starts a reel folder from the starter: the Telugu sample for a Telugu voice, an English one otherwise. */
export async function initReel(dir: string, options: { voice?: string; format?: string; force?: boolean; template?: string } = {}): Promise<string[]> {
  const target = resolve(dir);
  await mkdir(target, { recursive: true });
  const three = options.template === '3d';
  if (options.template && !three && options.template !== 'pictures') throw new Error(`Unknown --template "${options.template}": use pictures (the default) or 3d`);
  await cp(three ? starterReel3dDir : starterReelDir, target, { recursive: true, force: options.force ?? false, errorOnExist: false });
  const file = join(target, 'reel.json'), reel = JSON.parse(await readFile(file, 'utf8'));
  const voice = options.voice ?? (three ? reel.voice : 'en-US-AriaNeural');
  reel.voice = voice;
  if (!three && !/^te-/i.test(voice)) { reel.lines = ENGLISH; reel.title = 'Pani puri profit'; reel.rate = 0; }
  if (options.format) reel.format = options.format;
  await writeFile(file, JSON.stringify(reel, null, 2) + '\n');
  await mkdir(join(target, 'assets'), { recursive: true });
  await writeFile(join(target, '.gitignore'), '.motionrender/\nout.mp4\ndraft.mp4\nreview.png\n');
  return ['reel.json', 'video.tsx', '.gitignore'];
}

/** Records every line of reel.json and writes reel.timing.json beside it. Lines already recorded with the same voice are reused. */
export async function recordReel(dir: string, log: (message: string) => void = () => {}): Promise<ReelTiming> {
  const folder = resolve(dir), reel = JSON.parse(await readFile(join(folder, 'reel.json'), 'utf8'));
  if (!Array.isArray(reel.lines) || reel.lines.length === 0) throw new Error('reel.json needs a "lines" list: each with a "say" (what is spoken) and a picture ("image" or "clip") or an "illustration"');
  const fps = reel.fps ?? 30, recordings: ReelRecording[] = [];
  for (const [i, line] of reel.lines.entries()) {
    if (typeof line.say !== 'string' || !line.say.trim()) throw new Error(`reel.json: line ${i + 1} has no "say"`);
    const voice = await makeVoice(folder, line.say, { voice: reel.voice, rate: reel.rate, fps });
    const words = JSON.parse(await readFile(join(folder, voice.wordsFile), 'utf8')) as ReelWord[];
    log(`  line ${i + 1}: ${voice.seconds} s, ${voice.words} words ${voice.fresh ? '(recorded)' : '(reused)'}`);
    recordings.push({ audio: voice.file, seconds: voice.seconds, words });
  }
  const timing = planReel(recordings, fps);
  await writeFile(join(folder, 'reel.timing.json'), JSON.stringify(timing, null, 1) + '\n');
  log(`  ${timing.lines.length} lines, ${(timing.totalFrames / fps).toFixed(1)} s`);
  return timing;
}

export async function runReel(argv: string[]): Promise<void> {
  const action = argv[1], dir = argv[2];
  if (!action || action.startsWith('--') || !dir) throw new Error('Usage: mr reel init <dir> [--voice te-IN-ShrutiNeural] [--format vertical|landscape] [--template pictures|3d]\n       mr reel voice <dir>\n       mr reel build <dir> [--draft | --final]   (a faceless short: reel.json is the script; pictures and clips go under assets/)');
  if (action === 'init') {
    const files = await initReel(dir, { voice: option(argv, '--voice'), format: option(argv, '--format'), force: argv.includes('--force'), template: option(argv, '--template') });
    console.log(`Started ${dir}: ${files.join(', ')}\nNext: edit reel.json (the lines, a picture per line), then mr reel build ${dir} --draft`);
    return;
  }
  if (action === 'voice' || action === 'build') {
    console.log(`Recording ${dir}/reel.json`);
    await recordReel(dir, message => console.log(message));
    if (action === 'voice') { console.log(`Next: mr make ${join(dir, 'video.tsx')}`); return; }
    const { runMake } = await import('./make-command');
    await runMake(['make', join(dir, 'video.tsx'), ...argv.slice(3)]);
    return;
  }
  throw new Error(`Unknown reel command "${action}": use init, voice or build`);
}
