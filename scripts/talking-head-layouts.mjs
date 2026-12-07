import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const wordKey = text => text.toLowerCase().replace(/^[\p{P}\s]+|[\p{P}\s]+$/gu, '');

export function layoutFrame(cue, words, fps) {
  if (Number.isFinite(cue.seconds) && cue.seconds >= 0) return Math.round(cue.seconds * fps);
  if (typeof cue.word !== 'string' || !wordKey(cue.word)) throw new Error('Use a nonnegative seconds or a word cue.');
  const occurrence = cue.occurrence ?? 1;
  if (!Number.isInteger(occurrence) || occurrence < 1) throw new Error('Cue occurrence must be a positive integer.');
  const match = words.filter(word => wordKey(word.text) === wordKey(cue.word))[occurrence - 1];
  if (!match || !Number.isFinite(match.start) || match.start < 0) {
    throw new Error(`No usable timing for "${cue.word}" occurrence ${occurrence}.`);
  }
  return Math.round(match.start * fps);
}

function valueAt(keys, frame, fallback) {
  if (!keys.length) return fallback;
  const next = keys.findIndex(key => key.frame >= frame);
  if (next < 0) return keys.at(-1).value;
  if (next === 0 || keys[next].frame === frame) return keys[next].value;
  const a = keys[next - 1], b = keys[next];
  return a.value + (b.value - a.value) * (frame - a.frame) / (b.frame - a.frame);
}

function cropForScene(crop, from, to) {
  const camera = { ...crop };
  camera.animations = (crop.animations ?? []).map(track => {
    const keys = track.keyframes;
    const first = valueAt(keys, from, crop[track.property]);
    camera[track.property] = first;
    return { ...track, keyframes: [
      { frame: 0, value: first },
      ...keys.filter(key => key.frame > from && key.frame < to).map(key => ({ ...key, frame: key.frame - from })),
      ...(to - from > 1 && !keys.some(key => key.frame === to - 1)
        ? [{ frame: to - from - 1, value: valueAt(keys, to - 1, first) }] : []),
    ] };
  });
  return camera;
}

export function buildLayouts(config, track, words = []) {
  const { fps, width, height, durationFrames } = track;
  const crop = track.scenes[0].layers.find(layer => layer.type === 'video');
  if (!crop) throw new Error('The crop project needs a video layer in its first scene.');
  const cues = config.cues.map(cue => ({ ...cue, frame: layoutFrame(cue, words, fps) }));
  if (cues[0]?.frame !== 0 || cues.some((cue, i) => cue.frame >= durationFrames ||
    (i > 0 && cue.frame <= cues[i - 1].frame))) {
    throw new Error('Layout cues must start at frame zero, increase strictly, and stay within the take.');
  }
  const assets = [{ id: 'take', type: 'video', src: config.source }, { id: 'dialogue', type: 'audio', src: config.audio }];
  if (config.broll) assets.push({ id: 'cutaway', type: config.brollType ?? 'image', src: config.broll });
  if (config.captions) assets.push({ id: 'captions', type: 'captions', src: config.captions });
  const scenes = cues.map((cue, index) => {
    const from = cue.frame, to = cues[index + 1]?.frame ?? durationFrames;
    const video = { id: 'camera', type: 'video', src: 'take', trimStart: from, muted: true };
    let layers;
    if (cue.layout === 'camera') {
      layers = [{ ...cropForScene(crop, from, to), ...video }];
    } else if (cue.layout === 'split') {
      const x = Math.round(width * .08), w = width - 2 * x, y = Math.round(height * .36);
      layers = [
        { id: 'paper', type: 'rect', width, height, fill: '#f3ede0' },
        { id: 'accent', type: 'rect', x, y: Math.round(height * .16), width: Math.round(w * .26), height: 8, fill: '#f3c946' },
        { id: 'heading', type: 'text', x, y: Math.round(height * .185), maxWidth: w,
          fontSize: Math.round(width * .079), fontWeight: 900, color: '#1b1916', content: cue.title ?? 'On the mic.' },
        { ...video, x, y, width: w, height: Math.round(height * .43), radius: 24, objectFit: 'cover' },
      ];
    } else if (cue.layout === 'broll' && config.broll) {
      layers = [{ id: 'cutaway', type: config.brollType ?? 'image', src: 'cutaway', width, height, objectFit: 'cover',
        ...(config.brollType === 'video' ? { muted: true } : {}) }];
    } else {
      throw new Error(`Unsupported layout or missing B-roll asset: ${cue.layout}`);
    }
    return { id: `layout-${index + 1}`, name: cue.layout, startFrame: from, durationFrames: to - from, layers };
  });
  scenes.push({ id: 'continuous-dialogue', name: 'Continuous dialogue', startFrame: 0, durationFrames, layers: [
    { id: 'dialogue', type: 'audio', src: 'dialogue' },
    ...(config.captions ? [{ id: 'captions', type: 'captions', src: 'captions', x: Math.round(width * .5),
      y: Math.round(height * .73), maxWidth: Math.round(width * .75), fontSize: Math.round(width * .05),
      highlightColor: '#f3c946', maxWords: 4 }] : []),
  ] });
  return { version: '1.0', id: 'talking-head-layouts', name: 'Talking-head layout demo',
    width, height, fps, durationFrames, assets, scenes, export: { loudness: -16 } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [configPath, out] = process.argv.slice(2);
  if (!configPath || !out || dirname(resolve(configPath)) !== dirname(resolve(out))) {
    throw new Error('Usage: node scripts/talking-head-layouts.mjs <config.json> <composition.json> (same folder)');
  }
  const read = async path => JSON.parse(await readFile(resolve(dirname(configPath), path), 'utf8'));
  const config = await read(resolve(configPath));
  const words = config.captions ? (await read(config.captions)).words : [];
  await writeFile(out, JSON.stringify(buildLayouts(config, await read(config.track), words), null, 2) + '\n');
}
