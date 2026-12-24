// The old composition's layers for a manifest's sound and footage, so the engine that still reads a composition (until the renderer takes the program
// directly) sees exactly what the build's scan used to give it. Goes away with composition.json.
import type { MediaClip } from './types';

export type MediaLayers = { audio: Record<string, unknown>[]; video: Record<string, unknown>[]; videoFront: Record<string, unknown>[] };

export function clipsToLayers(clips: MediaClip[]): MediaLayers {
  const layers: MediaLayers = { audio: [], video: [], videoFront: [] };
  const moves = (clip: MediaClip) => (clip.motion ?? []).map(m => ({ property: m.property, keyframes: m.keyframes }));
  let serial = 0;
  for (const clip of clips) {
    const base = { startFrame: clip.from, endFrame: clip.to, src: clip.src, trimStart: clip.trim, volume: clip.volume, playbackRate: clip.rate, loop: clip.loop };
    if (clip.kind === 'audio') { layers.audio.push({ id: `audio-${++serial}`, type: 'audio', ...base }); continue; }
    if (clip.engine) {
      // A layer of the engine's own kind (a model, a shader, a Lottie, ...): drawn by the engine, so sound, speed and trim do not apply to it.
      const drawn = { id: `${clip.engine.type}-${++serial}`, startFrame: clip.from, endFrame: clip.to, ...(clip.src ? { src: clip.src } : {}), ...clip.box, ...clip.engine,
        ...(clip.motion?.length ? { animations: [...(Array.isArray(clip.engine.animations) ? clip.engine.animations : []), ...moves(clip)] } : {}) };
      (clip.layer === 'front' ? layers.videoFront : layers.video).push(drawn);
      continue;
    }
    const layer = { id: `video-${++serial}`, type: 'video', ...base, muted: clip.muted ?? false, objectFit: clip.fit, ...(clip.radius ? { radius: clip.radius } : {}), ...(clip.matte ? { matte: clip.matte } : {}), ...clip.box,
      ...(clip.motion?.length ? { animations: moves(clip) } : {}) };
    (clip.layer === 'front' ? layers.videoFront : layers.video).push(layer);
  }
  return layers;
}
