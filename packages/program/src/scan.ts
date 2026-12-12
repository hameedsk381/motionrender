// Finding the sound and footage of a React video by rendering every frame and watching for the markers <Audio> and <Video> draw (they draw an invisible
// <i data-ove-media>). It is exact for any component, however it decides what to show, and slow for a long video, so it is the fallback when discovery
// cannot be trusted (discover.ts). This is the build's original scan, moved here unchanged in what it finds.
import type { MediaClip } from './types';

export type MarkerAttrs = Record<string, string>;
export type MediaMarker = { kind: 'audio' | 'video'; attrs: MarkerAttrs };
export type Defaults = { width: number; height: number };

/** The audio and video markers in one frame's markup, in document order. */
export function parseMediaMarkers(html: string): MediaMarker[] {
  const found: MediaMarker[] = [];
  for (const tag of html.matchAll(/<i\b[^>]*data-ove-media="(audio|video)"[^>]*>/g)) {
    const attrs: MarkerAttrs = {};
    for (const a of tag[0].matchAll(/data-([a-z-]+)="([^"]*)"/g)) attrs[a[1]!] = a[2]!.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');   // what React writes into an attribute; &amp; last, so &amp;lt; stays &lt;
    found.push({ kind: tag[1] as 'audio' | 'video', attrs });
  }
  return found;
}

/** What one marker says about its clip, apart from the frames it is on screen. */
export function clipOf(marker: MediaMarker, defaults: Defaults, from: number, to: number): MediaClip {
  const a = marker.attrs;
  const base: MediaClip = { kind: marker.kind, src: a.src!, from, to, trim: Math.round(Number(a.trim) || 0), rate: Number(a.rate) || 1, loop: a.loop === '1', volume: Number(a.volume) };
  if (a.name) base.name = a.name;
  if (marker.kind === 'audio') { if (a.start !== undefined) base.start = Number(a.start); return base; }
  base.layer = a.layer === 'front' ? 'front' : 'back'; base.muted = a.muted === '1'; base.fit = a.fit;
  if (Number(a.radius) > 0) base.radius = Number(a.radius);
  if (a.engine) { try { base.engine = JSON.parse(a.engine); } catch { /* a malformed layer is left out */ } }
  if (a.matte) { try { base.matte = JSON.parse(a.matte); } catch { /* a malformed matte is left out */ } }
  base.box = { x: Number(a.left) || 0, y: Number(a.top) || 0, width: Number(a.width) || defaults.width, height: Number(a.height) || defaults.height };
  return base;
}

/** Keyframes for a value that changes over a clip: the first and last frames and every frame where it turns, counted from the clip's start. */
const keyframes = (values: number[]) => values.map((value, i) => ({ frame: i, value })).filter((k, i) => i === 0 || i === values.length - 1 || k.value !== values[i - 1] || k.value !== values[i + 1]);

type Run = { marker: MediaMarker; start: number; last: number; boxes: NonNullable<MediaClip['box']>[] };

/** Renders every frame (`render(frame)` gives its markup) and makes a clip of each run of frames where a sound or clip is shown. `failed` says why a render threw; the clips are then empty. */
export function scanMedia(render: (frame: number) => string, total: number, defaults: Defaults): { clips: MediaClip[]; failed?: string } {
  const seen = new Map<string, Run[]>();
  let failed: string | undefined;
  for (let frame = 0; frame < Math.min(total, 100_000); frame++) {
    let html: string;
    try { html = render(frame); } catch (error) { failed = `frame ${frame}: ${(error as Error)?.message ?? String(error)}`; break; }
    const counts = new Map<string, number>();
    for (const marker of parseMediaMarkers(html)) {
      const a = marker.attrs, identity = a.name || a.instance;
      const base = JSON.stringify([marker.kind, a.src, identity, a.start]);
      const n = counts.get(base) ?? 0; counts.set(base, n + 1);
      const runs = seen.get(`${base}|${n}`) ?? []; seen.set(`${base}|${n}`, runs);
      const box = { x: Number(a.left) || 0, y: Number(a.top) || 0, width: Number(a.width) || defaults.width, height: Number(a.height) || defaults.height };
      const run = runs[runs.length - 1];
      if (run && run.last === frame - 1) { run.last = frame; run.boxes.push(box); } else runs.push({ marker, start: frame, last: frame, boxes: [box] });
    }
  }
  if (failed) return { clips: [], failed };
  const clips: MediaClip[] = [];
  for (const runs of seen.values()) for (const run of runs) {
    const clip = clipOf(run.marker, defaults, run.start, run.last + 1);
    if (run.marker.kind === 'video') {
      const first = run.boxes[0]!, moving = (['x', 'y', 'width', 'height'] as const).filter(key => run.boxes.some(box => box[key] !== first[key]));
      if (moving.length) clip.motion = moving.map(property => ({ property, keyframes: keyframes(run.boxes.map(box => box[property])) }));
    }
    clips.push(clip);
  }
  return { clips };
}
