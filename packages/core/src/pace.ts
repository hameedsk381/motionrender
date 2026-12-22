// Pace: how much the picture changes, second by second, read from the review's sampled frames (64-pixel greyscale thumbnails; nothing extra is rendered).
// A video can pass every mechanical check and still drag, or never let up. This finds the quiet passages worth a second look and the busiest moment, and
// says whether the whole video moves at one level. Like every review check it says where to look, not whether a passage is good: a breath before the
// closing line is meant to be quiet. A stretch that does not move at all is the `frozen` check's job and is left to it.

export type PaceQuiet = { from: number; to: number; seconds: number; /** Its activity as a share of the video's typical activity (0 to 1). */ level: number };
export type Pace = {
  /** Seconds between the samples the profile is read from. */ stepSeconds: number;
  /** The video's typical amount of change between samples (mean grey levels), the middle of the moving samples. */ typical: number;
  /** Change between each pair of samples, as a share of the typical (1 is typical), one value for each sample after the first. */ activity: number[];
  /** Passages that move far less than the rest of the video. */ quiet: PaceQuiet[];
  /** The busiest sample: its frame, and how many times the typical it moves. */ busiest?: { frame: number; times: number };
  /** The whole video changes by about the same amount all the way through. */ flat: boolean;
};
export type PaceOptions = {
  /** Shortest quiet passage worth mentioning, in seconds (default 2). */ minQuiet?: number;
  /** A sample is quiet below this share of the typical change (default 0.3). */ quietBelow?: number;
  /** The frame the video ends at: a closing hold shorter than `tail` seconds is not a fault (default 1.5). */ tail?: number;
  /** Frame ranges another check already reports (a frozen stretch), left out here. */ skip?: { from: number; to: number }[];
};

const median = (values: number[]) => { const sorted = [...values].sort((a, b) => a - b), mid = sorted.length >> 1; return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2; };

/** Mean absolute change between consecutive thumbnails. */
export const thumbChange = (thumbs: ArrayLike<number>[]): number[] => thumbs.slice(1).map((now, i) => { const before = thumbs[i]!; let sum = 0; for (let k = 0; k < now.length; k++) sum += Math.abs(now[k]! - before[k]!); return sum / Math.max(1, now.length); });

/**
 * Reads the pace of a video from the change between its sampled frames. `frames` are the frame numbers the samples were taken at (increasing), `change[i]` is the
 * change between sample i and sample i + 1. Returns nothing for a video too short to have a pace (under about 4 seconds of samples).
 */
export function paceOf(change: number[], frames: number[], fps: number, options: PaceOptions = {}): Pace | undefined {
  if (change.length < 6 || frames.length !== change.length + 1) return undefined;
  const moving = change.filter(value => value >= 0.5);   // below half a grey level is stillness, not pace (the frozen check reports it)
  if (moving.length < 4) return undefined;
  const typical = median(moving), minQuiet = options.minQuiet ?? 2, quietBelow = options.quietBelow ?? 0.3, tail = options.tail ?? 1.5, end = frames[frames.length - 1]!;
  const activity = change.map(value => Math.round((value / typical) * 100) / 100);
  const step = (frames[frames.length - 1]! - frames[0]!) / (frames.length - 1) / fps;
  const skipped = (from: number, to: number) => (options.skip ?? []).some(range => from < range.to && to > range.from);
  const quiet: PaceQuiet[] = [];
  let runStart = -1;
  for (let i = 0; i <= change.length; i++) {
    // A run of samples (not stillness: that is `frozen`) that move far less than the rest.
    const isQuiet = i < change.length && change[i]! >= 0.5 && activity[i]! < quietBelow;
    if (isQuiet) { runStart = runStart < 0 ? i : runStart; continue; }
    if (runStart >= 0) {
      const from = frames[runStart]!, to = frames[i]!, length = (to - from) / fps;
      if (length >= minQuiet && !skipped(from, to) && !(to >= end - 1 && length < tail)) {
        const mean = activity.slice(runStart, i).reduce((sum, value) => sum + value, 0) / (i - runStart);
        quiet.push({ from, to, seconds: Math.round(length * 10) / 10, level: Math.round(mean * 100) / 100 });
      }
      runStart = -1;
    }
  }
  const top = activity.reduce((best, value, i) => (value > activity[best]! ? i : best), 0);
  const spread = Math.max(...activity) / Math.max(0.01, Math.min(...activity.filter(value => value > 0)));
  return { stepSeconds: Math.round(step * 100) / 100, typical: Math.round(typical * 100) / 100, activity, quiet, busiest: { frame: frames[top]!, times: activity[top]! }, flat: change.length >= 12 && spread < 2.2 };
}
