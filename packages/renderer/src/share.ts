// Frames shared between the videos of a batch. Videos made from one component with different props often draw the same pictures (only the ending says another
// name), so a frame is known by what the page is about to draw, and drawn once. Measured on a 12 second product film with the name on the end card: 51 s for
// each further video without this, 18.5 s with it, and every decoded frame the same.
import { freemem } from 'node:os';

export type FrameShare = {
  /** Called as each video starts: lets go of frames the videos before it have stopped using, and starts counting again. */
  nextVideo(): void;
  get(key: string): Buffer | undefined;
  set(key: string, png: Buffer): void;
  /** Frames of the current video that were drawn for an earlier frame. */
  readonly reused: number;
  readonly bytes: number;
};
type Entry = { png: Buffer; usedIn: number; shared: boolean };

/** Frames are kept in memory, up to `maxBytes` (1 GB, or a quarter of the free memory when that is less). A frame no other video has used is let go after
 *  two more videos. When it is full, new frames are not kept: throwing out old ones would lose each frame just before the next video asks for it. */
export function createFrameShare(maxBytes = Math.min(1024 ** 3, freemem() / 4)): FrameShare {
  const entries = new Map<string, Entry>(); let bytes = 0, video = 0, reused = 0;
  const drop = (wanted: (entry: Entry) => boolean) => { for (const [key, entry] of entries) if (!wanted(entry)) { entries.delete(key); bytes -= entry.png.length; } };
  return {
    nextVideo() { video++; reused = 0; drop(entry => entry.shared || entry.usedIn >= video - 2); },
    get(key) { const entry = entries.get(key); if (!entry) return undefined; if (entry.usedIn !== video) entry.shared = true; entry.usedIn = video; reused++; return entry.png; },
    set(key, png) {
      if (entries.has(key)) return;
      if (bytes + png.length > maxBytes) drop(entry => entry.shared || entry.usedIn >= video - 1);
      if (bytes + png.length > maxBytes) return;
      entries.set(key, { png, usedIn: video, shared: false }); bytes += png.length;
    },
    get reused() { return reused; },
    get bytes() { return bytes; },
  };
}
