// The lines a video speaks, for a sidecar .srt/.vtt (uploads, accessibility) and for review's caption checks: every <Captions> component's words grouped
// into lines the way the component draws them, placed in the whole video, in seconds. The same job captionTrack does for a composition's captions layers.
import { groupCaptionWords, type CaptionCue } from '@ove/schema';
import type { ProgramManifest } from './types';

export function captionCues(manifest: ProgramManifest, fps: number): CaptionCue[] {
  return manifest.captions.flatMap(track => {
    const shift = track.clockStart / fps, end = track.to / fps;
    return groupCaptionWords(track.words, track.maxWords).map(cue => ({ text: cue.text, start: cue.start + shift, end: Math.min(cue.end + shift, end) })).filter(cue => cue.end > cue.start);
  }).sort((a, b) => a.start - b.start);
}

/** The frames where a named scene starts after the first: the cuts of the video, for the strip drawn around each. */
export const sceneCuts = (manifest: ProgramManifest): number[] => [...new Set(manifest.markers.map(marker => marker.from).filter(frame => frame > 0))].sort((a, b) => a - b);
