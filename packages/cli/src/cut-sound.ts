// Whether the changes of picture land on a sound, heard from the finished file: where the sound jumps up, and how many cuts have such a jump beside them.
import { spawn } from 'node:child_process';
import { ffmpegPath } from '@ove/ffmpeg';

const rate = 8000, hop = 80;   // 10 ms steps

/** The moments (seconds) where the sound jumps by 6 dB or more over what came just before. */
export function soundOnsets(samples: Int16Array): number[] {
  const levels: number[] = [];
  for (let start = 0; start + hop <= samples.length; start += hop) {
    let sum = 0;
    for (let i = start; i < start + hop; i++) sum += (samples[i]! / 32768) ** 2;
    levels.push(10 * Math.log10(sum / hop + 1e-9));
  }
  const onsets: number[] = [];
  for (let i = 0; i < levels.length; i++) {
    const before = i < 6 ? -90 : levels.slice(i - 6, i - 1).reduce((sum, level) => sum + level, 0) / 5, at = i * hop / rate;
    if (levels[i]! > -45 && levels[i]! - before >= 6 && (!onsets.length || at - onsets[onsets.length - 1]! > 0.1)) onsets.push(at);
  }
  return onsets;
}

/** How many of the cuts (seconds) have a sound starting within 80 ms of them. */
export const cutsOnSound = (cuts: number[], onsets: number[]): number => cuts.filter(cut => onsets.some(onset => Math.abs(onset - cut) <= 0.08)).length;

/** The sound of a file as 8 kHz mono samples. */
export const readSamples = (file: string): Promise<Int16Array> => new Promise((resolve, reject) => {
  const child = spawn(ffmpegPath(), ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', String(rate), '-f', 's16le', '-'], { stdio: ['ignore', 'pipe', 'ignore'] });
  const chunks: Buffer[] = [];
  child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
  child.on('error', reject);
  child.on('close', () => { const all = new Uint8Array(Buffer.concat(chunks)); resolve(new Int16Array(all.buffer, 0, all.byteLength >> 1)); });
});
