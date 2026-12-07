import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLayouts } from './talking-head-layouts.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const cli = fileURLToPath(import.meta.resolve('tsx/cli'));
const mr = (...args) => run(process.execPath, [cli, join(root, 'packages/cli/src/index.ts'), ...args]);
const repoRelative = (from, to) => relative(from, to).replaceAll('\\', '/');
const read = async path => JSON.parse(await readFile(path, 'utf8'));
const write = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + '\n');

function run(executable, args) {
  execFileSync(executable, args, { cwd: root, stdio: 'inherit', windowsHide: true });
}

async function prepare(configFile, out) {
  const config = await read(configFile);
  const asset = path => resolve(dirname(configFile), path);
  const rough = join(out, 'rough');
  if (!config.clip) throw new Error('Set clip in the input config.');
  await mkdir(out, { recursive: true });
  const args = ['ai', 'edit', asset(config.clip), '--out', rough, '--keep-fillers',
    '--width', String(config.width ?? 720), '--height', String(config.height ?? 1280),
    '--fps', '30', '--max-silence', String(config.maxSilence ?? 0.5)];
  if (config.transcript) {
    args.push('--transcript', asset(config.transcript));
    if (config.correctedText) args.push('--corrected-text', asset(config.correctedText));
  } else {
    if (config.correctedText) throw new Error('correctedText needs a source-timed transcript.');
    args.push('--local-transcription');
    if (config.language) args.push('--language', config.language);
  }
  mr(...args);
  mr('validate', join(rough, 'composition.json'));
  const composition = await read(join(rough, 'composition.json'));
  const words = await read(join(rough, 'assets/edit-captions.json'));
  const sourceWords = await read(join(rough, 'assets/source-transcript.json'));
  await write(join(out, 'edit-plan.json'), {
    transcriptStatus: config.transcript ? 'supplied' : 'unverified',
    sourceTranscript: 'rough/assets/source-transcript.json',
    editedCaptions: 'rough/assets/edit-captions.json',
    wordsToReview: config.transcript ? [] : sourceWords.words.length,
    lowConfidenceWords: config.transcript ? [] : sourceWords.words
      .filter(word => typeof word.confidence === 'number' && word.confidence < 0.6),
    cuts: composition.scenes.flatMap(scene => scene.layers
      .filter(layer => layer.type === 'video')
      .map(layer => ({
        sourceStartFrame: layer.trimStart,
        sourceEndFrame: layer.trimStart + scene.durationFrames,
        editedStartFrame: scene.startFrame,
        editedEndFrame: scene.startFrame + scene.durationFrames,
      }))),
    editedWordCount: words.words.length,
    cues: config.cues ?? [{ seconds: 0, layout: 'camera' }],
    ...(config.broll ? { broll: asset(config.broll), brollType: config.brollType } : {}),
    ...(config.faceModel ? { faceModel: asset(config.faceModel) } : {}),
  });
  console.log(`Review ${join(out, 'edit-plan.json')} and the caption JSON, then run finish to export.`);
}

async function finish(out) {
  const rough = join(out, 'rough');
  const plan = await read(join(out, 'edit-plan.json'));
  const compositionPath = join(rough, 'composition.json');
  const composition = await read(compositionPath);
  const captionsPath = join(rough, 'assets/edit-captions.json');
  const { words } = await read(captionsPath);
  // Build and validate the cues before paying to export either cut.
  const fallbackTrack = { ...composition, scenes: [{ layers: [
    { type: 'video', width: composition.width, height: composition.height },
  ] }] };
  const layout = {
    source: 'picture.mp4', audio: 'dialogue.m4a', captions: repoRelative(out, captionsPath),
    cues: plan.cues, ...(plan.broll ? { broll: repoRelative(out, plan.broll), brollType: plan.brollType } : {}),
  };
  buildLayouts(layout, fallbackTrack, words);
  mr('make', compositionPath, '--no-voice', '--final', '--output', join(out, 'baseline.mp4'));
  const platePath = join(rough, 'picture.json');
  await write(platePath, {
    ...composition,
    scenes: composition.scenes.map(scene => ({ ...scene, layers: scene.layers.filter(layer => layer.type !== 'captions') }))
      .filter(scene => scene.layers.length),
  });
  mr('render', platePath, '--output', join(out, 'picture.mp4'));
  run('ffmpeg', ['-v', 'error', '-y', '-i', join(out, 'picture.mp4'), '-vn', '-c:a', 'copy', join(out, 'dialogue.m4a')]);
  let track = fallbackTrack;
  if (plan.faceModel) {
    const cropDir = join(out, 'reframe');
    run('uv', ['run', '--offline', '--no-project', '--python', '3.11', '--with', 'mediapipe==0.10.32',
      'python', join(root, 'scripts/reframe-phone.py'), join(out, 'picture.mp4'),
      '--model', plan.faceModel, '--out', cropDir]);
    track = { ...await read(join(cropDir, 'tracked.json')), durationFrames: composition.durationFrames };
  }
  const final = join(out, 'finished.json');
  await write(final, buildLayouts(layout, track, words));
  mr('make', final, '--no-voice', '--final', '--output', join(out, 'finished.mp4'));
}

const [command, first, second] = process.argv.slice(2);
try {
  if (command === 'prepare' && first && second) await prepare(resolve(first), resolve(second));
  else if (command === 'finish' && first && second === '--reviewed') await finish(resolve(first));
  else throw new Error('Usage: node scripts/editing-harness.mjs prepare <config.json> <out> | finish <out> --reviewed');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
