// One spoken line as a WAV recording with the time of every word, kept beside it so the same line is recorded once (`mr voice` and reels use it).
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { synthesizeEdgeSpeech } from './edge-tts';
import { isLocalVoice, synthesizeLocalSpeech } from './local-voices';

export function wavSeconds(bytes: Uint8Array): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), tag = (at: number) => String.fromCharCode(...bytes.slice(at, at + 4));
  if (bytes.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('That is not a WAV recording');
  let byteRate = 0;
  for (let at = 12; at + 8 <= bytes.length;) {
    const size = view.getUint32(at + 4, true);
    if (tag(at) === 'fmt ') byteRate = view.getUint32(at + 16, true);
    if (tag(at) === 'data') { if (!byteRate) break; return Math.min(size, bytes.length - at - 8) / byteRate; }
    at += 8 + size + (size % 2);
  }
  throw new Error('That WAV recording has no readable length');
}

/** One spoken word and when it is said, in seconds from the start of the recording. */
export type SpokenWord = { text: string; start: number; end: number };

const readWords = async (file: string): Promise<SpokenWord[] | undefined> => {
  try {
    const list = JSON.parse(await readFile(file, 'utf8'));
    return Array.isArray(list) && list.every(word => typeof word?.text === 'string' && Number.isFinite(word.start) && Number.isFinite(word.end)) ? list : undefined;
  } catch { return undefined; }
};

/**
 * Records a line with an Edge voice, or a voice on this computer (`voca-te`, `tiny-te-male`), to `file`, or reuses the recording made earlier for the same words, voice and speed. The voice
 * reports when each word is said; that is kept beside the recording (`file.words.json`) and returned, so captions follow the real speech.
 * A recording made before word timings were kept is recorded again once.
 */
export async function speakLine(text: string, voice: string | undefined, file: string, rate?: number, onProgress?: (message: string) => void): Promise<{ seconds: number; fresh: boolean; words: SpokenWord[] }> {
  const stamp = createHash('sha1').update(`edge\n\n${voice ?? ''}\n${rate ? `rate ${rate}\n` : ''}${text}`).digest('hex'), mark = `${file}.txt`, wordsFile = `${file}.words.json`;
  const same = await readFile(mark, 'utf8').then(saved => saved === stamp, () => false);
  if (same) {
    const [bytes, words] = await Promise.all([readFile(file).catch(() => undefined), readWords(wordsFile)]);
    if (bytes && words) return { seconds: wavSeconds(bytes), fresh: false, words };
  }
  const speech = isLocalVoice(voice) ? await synthesizeLocalSpeech(text, { voice: voice!, rate, onProgress }) : await synthesizeEdgeSpeech(text, { voice, rate });
  if (!/wav/i.test(speech.extension)) throw new Error(`The voice answered with ${speech.extension} audio; only WAV is read here`);
  const bytes = Buffer.from(speech.data), words = (speech.transcript?.words ?? []).map(word => ({ text: word.text, start: word.start, end: word.end }));
  await writeFile(file, bytes); await writeFile(wordsFile, JSON.stringify(words)); await writeFile(mark, stamp);
  return { seconds: wavSeconds(bytes), fresh: true, words };
}
