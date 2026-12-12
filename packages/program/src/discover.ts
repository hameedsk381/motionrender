// Finding what a React video contains without rendering every frame. One render in which every Sequence, Loop and timed AbsoluteFill shows its children
// (see `Discovery` in @ove/react) says which sounds, clips, captions and scenes there are and the frames each is on screen. That answer is only as good
// as the component is plain (a sound shown by `frame > 30 && <Audio/>` is invisible to it), so it is CHECKED: at the frames where something starts or
// stops, and at others spread over the video, the markers an ordinary render draws must be exactly the ones discovery expects. Any difference (or a
// footage box that moves, which one render cannot see) sends the build back to the scan of every frame, and says so.
import { clipOf, parseMediaMarkers, scanMedia, type Defaults, type MediaMarker } from './scan';
import type { CaptionTrack, ManifestMode, MediaClip, Marker, ProgramManifest } from './types';

/** The registry `@ove/react` fills while discovering; written out here so this package needs nothing from React. */
export type Discovered = {
  clips: { kind: 'audio' | 'video'; props: Record<string, unknown>; window: { from: number; to: number }; start: number }[];
  captions: { words: { text: string; start: number; end: number }[]; maxWords?: number; window: { from: number; to: number }; start: number }[];
  markers: { kind: 'scene'; name: string; from: number; to: number }[];
  overflow?: boolean;
};

/** A built video, as far as finding its contents goes: `render(frame)` is its markup at one frame; `discover()` is its discovery render, when the build has one. */
export type VideoSource = { render(frame: number): string; discover?(): Discovered };
export type ManifestResult = { manifest: ProgramManifest; mode: ManifestMode; /** Why discovery was not used, or why nothing was found. */ note?: string };

const attr = (value: unknown, fallback: unknown) => String(value ?? fallback);

/** The marker a clip's component draws, as the build's scan reads it (React turns every prop into a string attribute). */
function markerOf(entry: Discovered['clips'][number]): MediaMarker {
  const p = entry.props, a: Record<string, string> = { src: attr(p.src, ''), trim: attr(p.startFrom, 0), volume: attr(p.volume, 1), rate: attr(p.playbackRate, 1), loop: p.loop ? '1' : '0', name: attr(p.name, '') };
  if (entry.kind === 'audio') a.start = String(entry.start);
  else Object.assign(a, { radius: attr(p.radius, 0), left: attr(p.left, 0), top: attr(p.top, 0), width: attr(p.width, 0), height: attr(p.height, 0), fit: attr(p.objectFit, 'cover'), layer: attr(p.layer, 'back'), muted: p.muted ? '1' : '0' });
  if (entry.kind === 'video' && p.matte) a.matte = JSON.stringify(p.matte);
  if (entry.kind === 'video' && p.engine) a.engine = JSON.stringify(p.engine);
  return { kind: entry.kind, attrs: a };
}

/** Clips, caption tracks and markers from a discovery render, clipped to the video's length. */
export function fromDiscovery(found: Discovered, total: number, defaults: Defaults): ProgramManifest {
  const media: MediaClip[] = [];
  for (const entry of found.clips) {
    const from = Math.max(0, entry.window.from), to = Math.min(total, entry.window.to);
    if (!(to > from)) continue;
    media.push(clipOf(markerOf(entry), defaults, from, to));
  }
  media.sort((a, b) => a.from - b.from);
  const captions: CaptionTrack[] = found.captions.flatMap((entry, i) => {
    const from = Math.max(0, entry.window.from), to = Math.min(total, entry.window.to);
    return to > from ? [{ id: `captions-${i + 1}`, from, to, clockStart: entry.start, maxWords: entry.maxWords ?? 5, words: entry.words }] : [];
  });
  const markers: Marker[] = found.markers.flatMap(m => (Math.min(total, m.to) > Math.max(0, m.from) ? [{ kind: 'scene' as const, label: m.name, from: Math.max(0, m.from), to: Math.min(total, m.to) }] : []));
  markers.sort((a, b) => a.from - b.from);
  return { media, captions, markers };
}

/** What a marker says, as one comparable string (the instance id differs between renders and is left out; so does start for footage, which has none). */
const describe = (marker: MediaMarker) => { const a = marker.attrs; return JSON.stringify([marker.kind, a.src, a.name ?? '', marker.kind === 'audio' ? a.start : '', a.trim, a.volume, a.rate, a.loop, a.left, a.top, a.width, a.height, a.radius, a.fit, a.layer, a.muted, a.matte ?? '', a.engine ?? '']); };

/** The frames to compare: the first and last, every frame a clip starts, last shows and stops, and an even spread (about `spread`) between. */
export function sampleFrames(media: MediaClip[], total: number, spread = 16): number[] {
  const frames = new Set<number>([0, total - 1]);
  for (let i = 1; i < spread; i++) frames.add(Math.min(total - 1, Math.floor((i * total) / spread)));
  for (const clip of media) for (const f of [clip.from - 1, clip.from, clip.to - 1, clip.to]) if (f >= 0 && f < total) frames.add(f);
  return [...frames].sort((a, b) => a - b).slice(0, 96);
}

/** The first frame where an ordinary render draws other markers than discovery expects, with what each side had; undefined when they agree everywhere checked. */
export function firstDisagreement(source: VideoSource, found: Discovered, manifest: ProgramManifest, total: number): { frame: number; expected: number; drawn: number } | undefined {
  const expectedAt = (frame: number) => found.clips.filter(entry => entry.window.from <= frame && frame < entry.window.to).map(entry => describe(markerOf(entry))).sort();
  for (const frame of sampleFrames(manifest.media, total)) {
    let drawn: string[];
    try { drawn = parseMediaMarkers(source.render(frame)).map(describe).sort(); } catch { return undefined; }   // cannot render a frame in this process: nothing to compare with, trust discovery
    const expected = expectedAt(frame);
    if (drawn.length !== expected.length || drawn.some((value, i) => value !== expected[i])) return { frame, expected: expected.length, drawn: drawn.length };
  }
  return undefined;
}

/**
 * The manifest of a video: from discovery when it holds up against ordinary renders, otherwise from the scan of every frame (`mode` says which, `note` why).
 * `scanAlways` skips discovery (the old behaviour, for comparing the two).
 */
export function buildManifest(source: VideoSource, total: number, defaults: Defaults, options: { scanAlways?: boolean } = {}): ManifestResult {
  let note: string | undefined, partial: ProgramManifest | undefined;
  if (!options.scanAlways && source.discover) {
    try {
      const found = source.discover();
      if (found.overflow) note = 'a Loop repeats too many times to list';
      else {
        const manifest = fromDiscovery(found, total, defaults);
        partial = manifest;
        // A footage box that depends on the frame (left={frame * 2}) shows as different markup from frame to frame, which the check below catches.
        const bad = firstDisagreement(source, found, manifest, total);
        if (!bad) return { manifest, mode: 'discovery' };
        note = `frame ${bad.frame} draws ${bad.drawn} sound/footage marker${bad.drawn === 1 ? '' : 's'} where discovery expected ${bad.expected} (media that depends on the frame is only found by looking at every frame)`;
      }
    } catch (error) { note = `discovery could not render the video (${(error as Error).message?.split('\n')[0] ?? error})`; }
  }
  const scanned = scanMedia(source.render, total, defaults);
  if (scanned.failed) return { manifest: { media: [], captions: [], markers: [] }, mode: 'none', note: scanned.failed };
  // Captions and scenes can only be discovered; a scan finds sound and footage alone, so what discovery found of those is kept.
  return { manifest: { media: scanned.clips, captions: partial?.captions ?? [], markers: partial?.markers ?? [] }, mode: 'scan', note };
}
