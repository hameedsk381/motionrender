import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import type { Transcript } from '@ove/ai';

const timedWord = z.object({ text: z.string().trim().min(1), start: z.number().nonnegative(), end: z.number().nonnegative() })
  .refine(word => word.end >= word.start, 'Word end must be at or after its start');

/** Transfers reviewed spelling onto reviewed word slots. Adding or removing words requires editing their timings too. */
export async function readEditTranscript(path: string, correctedTextPath?: string): Promise<Transcript> {
  const { words } = z.object({ words: z.array(timedWord).min(1) }).parse(JSON.parse(await readFile(path, 'utf8')));
  if (words.some((word, index) => index > 0 && word.start < words[index - 1]!.start)) {
    throw new Error('Transcript words must be in chronological order');
  }
  const corrected = correctedTextPath ? (await readFile(correctedTextPath, 'utf8')).trim().split(/\s+/) : undefined;
  if (corrected && (corrected.length !== words.length || !corrected[0])) {
    throw new Error(`Corrected text must have ${words.length} words to reuse the existing timings. For added or removed words, edit the timed words in the transcript JSON.`);
  }
  const aligned = corrected ? words.map((word, index) => ({ ...word, text: corrected[index]! })) : words;
  return { words: aligned, text: aligned.map(word => word.text).join(' '), cues: [] };
}
