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

type Run = { marker: MediaMarker; start: number; last: number; boxes: NonNullable<MediaClip['box']>[]; engines: string[] };

const turns = ['yaw', 'pitch', 'roll', 'tilt'], numbers = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);
/**
 * The values an engine layer is drawn with that follow the frame, as the variables the engine animates: a model's angles and field of view are added to the ones
 * it starts with, its zoom and light multiply them, and a shader's or sketch's own `vars` are the values themselves.
 */
function engineMotion(engines: string[]): NonNullable<MediaClip['motion']> {
  if (engines.every(value => value === engines[0])) return [];
  let specs: Record<string, any>[];
  try { specs = engines.map(value => JSON.parse(value)); } catch { return []; }
  const first = specs[0]!, motion: NonNullable<MediaClip['motion']> = [];
  const add = (property: string, values: number[]) => { if (values.some(value => value !== values[0])) motion.push({ property, keyframes: keyframes(values) }); };
  if (first.type === 'model') {
    for (const field of [...turns, 'fov']) {
      const rest = field === 'fov' ? 35 : 0, base = numbers(first[field]) ?? rest; let last = base;
      // An angle kept between 0 and 360 jumps back at the end of a turn; the model keeps turning the same way.
      add(`--${field}`, specs.map(spec => { let value = numbers(spec[field]) ?? rest; if (field !== 'fov') value += 360 * Math.round((last - value) / 360); last = value; return value - base; }));
    }
    for (const field of ['zoom', 'light']) { const base = numbers(first[field]) ?? 1; if (base > 0) add(`--${field}`, specs.map(spec => (numbers(spec[field]) ?? 1) / base)); }
  }
  for (const name of Object.keys(first.vars ?? {})) if (name.startsWith('--') && specs.every(spec => numbers(spec.vars?.[name]) !== undefined)) add(name, specs.map(spec => spec.vars[name]));
  return motion;
}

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
      if (run && run.last === frame - 1) { run.last = frame; run.boxes.push(box); run.engines.push(a.engine ?? ''); } else runs.push({ marker, start: frame, last: frame, boxes: [box], engines: [a.engine ?? ''] });
    }
  }
  if (failed) return { clips: [], failed };
  const clips: MediaClip[] = [];
  for (const runs of seen.values()) for (const run of runs) {
    const clip = clipOf(run.marker, defaults, run.start, run.last + 1);
    if (run.marker.kind === 'video') {
      const first = run.boxes[0]!, moving = (['x', 'y', 'width', 'height'] as const).filter(key => run.boxes.some(box => box[key] !== first[key]));
      const motion = [...moving.map(property => ({ property: property as string, keyframes: keyframes(run.boxes.map(box => box[property])) })), ...(clip.engine ? engineMotion(run.engines) : [])];
      if (motion.length) clip.motion = motion;
    }
    clips.push(clip);
  }
  return { clips };
}
