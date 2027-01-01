// The speech engines' files (TinyASR, Tiny TTS, Tiny Voca): downloaded on first use, checked against a known hash every time, and kept in ~/.motionrender/speech
// (or OVE_SPEECH_DIR).
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export type SpeechFile = { /** Where it is kept, inside the speech folder. */ name: string; url: string; sha256?: string; /** Git's own id of the file. */ blob?: string };

export const speechDir = () => process.env.OVE_SPEECH_DIR || join(homedir(), '.motionrender', 'speech');

/** Whether these are the expected bytes. */
export function matchesAsset(data: Uint8Array, asset: Pick<SpeechFile, 'sha256' | 'blob'>): boolean {
  if (asset.sha256) return createHash('sha256').update(data).digest('hex') === asset.sha256;
  return createHash('sha1').update(`blob ${data.byteLength}\0`).update(data).digest('hex') === asset.blob;
}

const downloads = new Map<string, Promise<Uint8Array>>();

export async function loadSpeechFile(asset: SpeechFile, label: string, onProgress?: (message: string) => void): Promise<Uint8Array> {
  const file = join(speechDir(), asset.name);
  const kept = await readFile(file).catch(() => undefined);
  if (kept && matchesAsset(kept, asset)) return kept;
  const running = downloads.get(file);
  if (running) return running;
  const download = (async () => {
    onProgress?.(`Downloading ${label} (once)…`);
    const help = `Check the internet connection, or save ${asset.url} as ${file}.`;
    let data: Uint8Array;
    try {
      const response = await fetch(asset.url, { signal: AbortSignal.timeout(10 * 60_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      data = new Uint8Array(await response.arrayBuffer());
    } catch (error) { throw new Error(`Could not download ${label}: ${(error as Error).message}. ${help}`); }
    if (!matchesAsset(data, asset)) throw new Error(`The download of ${label} is not the expected file, so it was not used. ${help}`);
    await mkdir(dirname(file), { recursive: true });
    const partial = `${file}.${randomUUID()}.partial`;
    try { await writeFile(partial, data); await rename(partial, file); }
    catch (error) { await rm(partial, { force: true }); throw error; }
    return data;
  })();
  downloads.set(file, download);
  try { return await download; } finally { downloads.delete(file); }
}
