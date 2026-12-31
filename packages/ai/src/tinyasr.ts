// Speech to text on this computer with TinyASR (github.com/dkaraush/tinyasr, Apache-2.0): no key, no Python, no upload.
// The engine is the project's own WebAssembly build. It and the models are downloaded on first use from one pinned
// commit, checked against the hashes below, and kept in ~/.motionrender/speech (or OVE_SPEECH_DIR).
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { ensureFfmpeg, ffmpegPath } from '@ove/ffmpeg';
import { createProvider, type AiProvider, type ProviderConfig, type Transcript, type TranscriptCue, type TranscriptWord } from './providers';

const COMMIT = 'c2e03f26442ab2e4b9e14c3919a85eede2f86d84';
const SOURCE = `https://raw.githubusercontent.com/dkaraush/tinyasr/${COMMIT}`;
const RATE = 16_000;
/** How much of the start of a recording the language is judged from. */
const DETECT_SECONDS = 60;

const ENGINE = { path: 'web/tinyasr.wasm', sha256: 'feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7' };
const VAD = { path: 'models/silero_vad.onnx.gz', blob: 'a7c248644718ed29544de783889463a292995045' };
const DETECTOR = { path: 'models/tinylid.bin.gz', blob: '80dfd7679551ab9c2e8e4319e77810aeadea3dd8' };
type Asset = { path: string; sha256?: string; /** Git's own id of the file at the pinned commit. */ blob?: string };

// Each model file, its git blob id, and the languages it is used for.
const MODELS: [file: string, blob: string, languages: string][] = [
  ['am', '16a7dd25be899759c681947841406842d7687f32', 'am'],
  ['ar', 'e5b5af55e1ffcb6a8810ac80c3f84070c519e02d', 'ar'],
  ['be', '4511fad2161cfce94c09f848f9a7ce9930f0c2af', 'be'],
  ['bg-sr-hr-bs-sl-mk', 'b9ac452fb4267758da0232cb4420d6fa2fa7e804', 'bg sr hr bs sl mk'],
  ['bn', 'ee34ebaeaf5d2688142e9a1fb9daab21744f19a0', 'bn'],
  ['el', '5818dac493899ecc51719473660717419e3ff072', 'el'],
  ['en-es-it-pt', 'fa7fd4dd5521159511303a93b307cef17dfbd7b7', 'es it pt'],
  ['en-km', 'd27d2c9df9ecf6fdb60a7a4f5a08e22a402c2264', 'km'],
  ['en-ru-uk', 'b3c9fc7d8f0270eaeae847dfb85d43e81450308f', 'en ru uk'],
  ['fa', '548616f1c77cf1bc24e23b851b1d4f83310f2871', 'fa'],
  ['fr-de', '12ade73014b8d33d2b7b12fa23b8e8fd5e9180e0', 'fr de'],
  ['gu-bn-pa-si-or-as', '55dd275c1bdfaf5ed1d01f5681bac8d145a0c1f2', 'gu pa si or as'],
  ['he', '31950e1a4d12af7f8964f91aefaf7d0b8449eb45', 'he'],
  ['hi-mr-ur', '27176a4e7ca0cb5f1b4fe709a5c60c257c372aeb', 'hi mr ur'],
  ['hu-fi-et', '06470ed242f8447ce4fbd9ff5474ab6a1bc18161', 'hu fi et'],
  ['id-ms', 'e62b09365ba24bfeb475a8704dd6c37104669bf6', 'id ms'],
  ['ja', '72c82e4d2acc91d8a00adabec8f50d2e7c1266e4', 'ja'],
  ['ka-hy', '912d07579523bce90740b97f6c34507873ecd3dd', 'ka hy'],
  ['kk-ky', '2c7ee4f5d434a94861f4b47bc2fa406a59605ee1', 'kk ky'],
  ['ko', 'f9bdfb76ffc02fc10a2ae16b1b759f62f5679b08', 'ko'],
  ['ku', 'de6b8d4792a4e1aaaba0ccf8cc228ff0fa72f65a', 'ku'],
  ['lt-lv', '86b59bf69fd4cba0d93dbf651f8c6f20320f57d8', 'lt lv'],
  ['mn', 'a41a44c3da359041fa0ba9e0a9220cd4bd11a799', 'mn'],
  ['my', '43675ed1906ef782fd3e6638925d9512b7a50d9a', 'my'],
  ['nl-sv-no-da-is-af', '3899856af968762647f00c6d296a93497e87b93b', 'nl sv no da is af'],
  ['pl-cs-sk', '793fdfaa21522e330f0e2d62b8bd8154be4d40df', 'pl cs sk'],
  ['ro-sq', '46092b338d97dc2892daa5025f33ea5ce5cccf6c', 'ro sq'],
  ['ta-te-kn-ml', '023013fca051f4992c716fc187a42eb3ffd15deb', 'ta te kn ml'],
  ['tg', '4890e8659d226ac50c34392eb592f522c1387aa7', 'tg'],
  ['th-lo', '63c26a1290c918b402e7cb198f3a9e934bc73ff5', 'th lo'],
  ['tk', '4747052681da3087fc354083ac8924fad98e2e24', 'tk'],
  ['tr-az', '1aaa2c366bd33dc6d269f126d5704a2b4aecc2c7', 'tr az'],
  ['tt-ba', 'a1416247f9cfb009222f5ae4fe6ee2463b132fdb', 'tt ba'],
  ['uz', 'c401f86636f691edb358866ac1deafed68cc812f', 'uz'],
  ['vi', 'eeb9ddeb0ea627bf6e808eb1381d3c5a2d6fd790', 'vi'],
  ['yue', '072482a3ba57013df0d1028769ff7af8dfa1e42d', 'yue'],
  ['zh', 'ba43ae0609a817720c61a403bf7f7dd3039740b4', 'zh'],
];

const byLanguage = new Map(MODELS.flatMap(([file, blob, languages]) => languages.split(' ').map(code => [code, { path: `models/${file}.tzf.gz`, blob }] as const)));
export const tinyAsrLanguages: readonly string[] = [...byLanguage.keys()];
const aliases: Record<string, string> = { nb: 'no', nn: 'no', iw: 'he', in: 'id', cmn: 'zh' };
// Written without spaces between words: each unit stays its own caption word.
const unspaced = new Set(['zh', 'yue', 'ja', 'th', 'lo', 'km', 'my']);

/** The TinyASR language for a code such as `te`, `en-US` or `zh-TW`: what to ask the model for, and the plain language. */
export function tinyAsrLanguage(code: string): { code: string; base: string } {
  const parts = code.trim().toLowerCase().split(/[-_]/), base = aliases[parts[0]!] ?? parts[0]!;
  if (!byLanguage.has(base)) throw new Error(`TinyASR has no model for the language "${code}". It knows: ${tinyAsrLanguages.join(', ')}`);
  return { base, code: base === 'zh' && parts.slice(1).some(part => ['tw', 'hk', 'mo', 'hant'].includes(part)) ? 'zh-Hant' : base };
}

export const speechDir = () => process.env.OVE_SPEECH_DIR || join(homedir(), '.motionrender', 'speech');

/** Whether these are the bytes the pinned commit holds. */
export function matchesAsset(data: Uint8Array, asset: Asset): boolean {
  if (asset.sha256) return createHash('sha256').update(data).digest('hex') === asset.sha256;
  return createHash('sha1').update(`blob ${data.byteLength}\0`).update(data).digest('hex') === asset.blob;
}

const downloads = new Map<string, Promise<Uint8Array>>();

async function loadAsset(asset: Asset, label: string, onProgress?: (message: string) => void): Promise<Uint8Array> {
  const file = join(speechDir(), asset.path.split('/').at(-1)!);
  const kept = await readFile(file).catch(() => undefined);
  if (kept && matchesAsset(kept, asset)) return kept;
  const running = downloads.get(file);
  if (running) return running;
  const download = (async () => {
    onProgress?.(`Downloading ${label} (once)…`);
    const help = `Check the internet connection, or put the file from ${SOURCE}/${asset.path} in ${speechDir()}.`;
    let data: Uint8Array;
    try {
      const response = await fetch(`${SOURCE}/${asset.path}`, { signal: AbortSignal.timeout(10 * 60_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      data = new Uint8Array(await response.arrayBuffer());
    } catch (error) { throw new Error(`Could not download ${label}: ${(error as Error).message}. ${help}`); }
    if (!matchesAsset(data, asset)) throw new Error(`The download of ${label} is not the expected file, so it was not used. ${help}`);
    await mkdir(speechDir(), { recursive: true });
    const partial = `${file}.${randomUUID()}.partial`;
    try { await writeFile(partial, data); await rename(partial, file); }
    catch (error) { await rm(partial, { force: true }); throw error; }
    return data;
  })();
  downloads.set(file, download);
  try { return await download; } finally { downloads.delete(file); }
}

/** The recording as 16 kHz mono floats, a stretch at a time, so an hour of speech is never held in memory. */
async function* decode(file: string, signal?: AbortSignal): AsyncGenerator<Uint8Array> {
  await ensureFfmpeg();
  const child = spawn(ffmpegPath(), ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, signal });
  let error = '';
  child.stderr.on('data', data => error += data);
  const closed = new Promise<number | null>((resolve, reject) => { child.on('error', reject); child.on('close', resolve); });
  closed.catch(() => {});
  try {
    let rest: Buffer = Buffer.alloc(0);
    for await (const data of child.stdout as AsyncIterable<Buffer>) {
      rest = rest.length ? Buffer.concat([rest, data]) : data;
      const whole = rest.length - rest.length % 4;
      if (whole >= RATE * 4) { yield rest.subarray(0, whole); rest = Buffer.from(rest.subarray(whole)); }
    }
    if (await closed !== 0) throw new Error(`FFmpeg could not read the recording: ${error.trim().split('\n').at(-1) || 'unknown error'}`);
    if (rest.length >= 4) yield rest.subarray(0, rest.length - rest.length % 4);
  } finally { child.kill(); }
}

async function startEngine(bytes: Uint8Array) {
  const { instance } = await WebAssembly.instantiate(bytes as BufferSource, { env: { now: () => performance.now() / 1000 } }) as unknown as { instance: { exports: any } };
  const engine = instance.exports;
  const memory = () => new Uint8Array(engine.memory.buffer);
  const put = (data: Uint8Array): number => { const at = engine.tinyasr_alloc(data.length); memory().set(data, at); return at; };
  const text = (at: number): string => { const all = memory(); let end = at; while (all[end]) end++; return new TextDecoder().decode(all.subarray(at, end)); };
  /** Runs with the bytes in the engine's memory and frees them after. */
  const lend = <T>(data: Uint8Array, run: (at: number) => T): T => { const at = put(data); try { return run(at); } finally { engine.tinyasr_dealloc(at, data.length); } };
  return { engine, put, text, lend };
}
const cString = (value: string) => new TextEncoder().encode(`${value}\0`);
const pause = () => new Promise<void>(resolve => setImmediate(resolve));

type RawWord = { text: string; start: number; end: number; join?: boolean };

/** The engine's words as a transcript: word parts joined, one cue per sentence. */
export function tinyAsrTranscript(raw: RawWord[], base: string): Transcript {
  const words: TranscriptWord[] = [], joins: boolean[] = [];
  for (const item of raw) {
    const value = item.text.trim(), last = words.at(-1);
    if (!value) continue;
    if (item.join && last && !unspaced.has(base)) { last.text += value; last.end = item.end; continue; }
    words.push({ text: value, start: item.start, end: item.end }); joins.push(Boolean(item.join));
  }
  // The models can close a recording with a quote mark that was never opened.
  const final = words.at(-1);
  if (final && /[.?!।]['"]$/.test(final.text) && words.reduce((n, word) => n + word.text.split(final.text.at(-1)!).length - 1, 0) === 1) final.text = final.text.slice(0, -1);
  const joinText = (from: number, to: number) => words.slice(from, to).map((word, i) => (i && !joins[from + i] ? ' ' : '') + word.text).join('');
  const cues: TranscriptCue[] = [];
  let from = 0;
  words.forEach((word, i) => {
    if (i < words.length - 1 && !/[.?!।。？！]["'”’]?$/.test(word.text)) return;
    cues.push({ text: joinText(from, i + 1), start: words[from]!.start, end: word.end }); from = i + 1;
  });
  return { text: joinText(0, words.length), words, cues };
}

/** Transcribes a recording here. Without a language, the first minute decides it. */
export async function transcribeLocally(audio: Uint8Array, options: { language?: string; signal?: AbortSignal; onProgress?: (message: string) => void } = {}): Promise<Transcript> {
  const { signal, onProgress } = options;
  const asked = options.language ? tinyAsrLanguage(options.language) : undefined;
  const dir = await mkdtemp(join(tmpdir(), 'ove-speech-'));
  try {
    const file = join(dir, 'recording');   // a file, because MP4 audio cannot always be read from a pipe
    await writeFile(file, audio);
    const [engineBytes, vad] = await Promise.all([loadAsset(ENGINE, 'the TinyASR speech engine, 0.9 MB', onProgress), loadAsset(VAD, 'the voice detector, 2 MB', onProgress).then(data => gunzipSync(data))]);
    const { engine, put, text, lend } = await startEngine(engineBytes);
    const stream = decode(file, signal), held: Uint8Array[] = [];
    try {
      let language = asked;
      if (!language) {
        const detector = gunzipSync(await loadAsset(DETECTOR, 'the language detector, 4 MB', onProgress));
        let bytes = 0;
        while (bytes < DETECT_SECONDS * RATE * 4) { const next = await stream.next(); if (next.done) break; held.push(next.value); bytes += next.value.length; }
        const lid = lend(detector, at => engine.tinylid_load(at, detector.length));
        if (!lid) throw new Error('The TinyASR language detector did not load');
        lend(vad, at => engine.tinylid_set_vad(lid, at, vad.length));
        const start = Buffer.concat(held).subarray(0, DETECT_SECONDS * RATE * 4), answer = put(new Uint8Array(32));
        const found = start.length ? lend(start, at => lend(cString(tinyAsrLanguages.join(',')), names => engine.tinylid_detect(lid, at, start.length / 4, names, answer, 32, 0))) : 0;
        const code = found === 1 ? text(answer) : '';
        engine.tinylid_free(lid);
        if (!code) return { text: '', words: [], cues: [] };   // no speech in the first minute
        language = tinyAsrLanguage(code);
        onProgress?.(`Heard the language "${language.base}" (pass a language if that is wrong)`);
      }
      const model = gunzipSync(await loadAsset(byLanguage.get(language.base)!, `the "${language.base}" speech model, about 35 MB`, onProgress));
      const problem = put(new Uint8Array(512));
      const models = lend(model, at => lend(vad, vadAt => engine.tinyasr_load(at, model.length, vadAt, vad.length, problem, 512)));
      if (!models) throw new Error(`The TinyASR model did not load: ${text(problem)}`);
      const recording = lend(cString(language.code), at => engine.tinyasr_file_new(models, at, 0, problem, 512));
      if (!recording) throw new Error(`TinyASR could not start: ${text(problem)}`);
      const words: RawWord[] = [];
      // The engine works on this thread, so other work gets a turn between stretches.
      const drain = async () => { for (let at; (at = engine.tinyasr_file_next(recording));) { words.push(...JSON.parse(text(at))); await pause(); signal?.throwIfAborted(); } };
      const push = async (data: Uint8Array) => {
        for (let i = 0; i < data.length; i += RATE * 4) {
          const part = data.subarray(i, i + RATE * 4);
          lend(part, at => engine.tinyasr_file_push(recording, at, part.length / 4));
          await drain();
        }
      };
      for (const data of held.splice(0)) await push(data);
      for await (const data of stream) await push(data);
      engine.tinyasr_file_finish(recording);
      await drain();
      return tinyAsrTranscript(words, language.base);
    } finally { await stream.return(undefined); }
  } finally { await rm(dir, { recursive: true, force: true }); }
}

/** TinyASR as a provider that only transcribes. */
export function tinyAsrProvider(onProgress?: (message: string) => void): AiProvider {
  return {
    id: 'tinyasr', model: 'tinyasr', baseUrl: '',
    async chat() { throw new Error('TinyASR only turns speech into text'); },
    transcribe: (audio, _filename, options) => transcribeLocally(audio, { ...options, onProgress }),
  };
}

const chatOnly = new Set(['mock', 'anthropic', 'claude', 'google', 'gemini', 'nvidia', 'nim']);
/** Whether this provider can transcribe a recording it did not make itself. */
export const transcribesRecordings = (provider: AiProvider): boolean =>
  typeof provider.transcribe === 'function' && !chatOnly.has(provider.id) && !((provider.id === 'groq' || provider.id === 'openai') && !provider.apiKey);

/**
 * The provider when it can transcribe a recording, otherwise TinyASR on this computer. A key that is refused or out of
 * allowance falls back too, and `id` then says who did the work.
 */
export function recordingTranscriber(provider: AiProvider, onProgress?: (message: string) => void): AiProvider {
  if (transcribesRecordings(provider)) {
    const here = tinyAsrProvider(onProgress);
    const chosen: AiProvider = {
      id: provider.id, model: provider.model, baseUrl: provider.baseUrl, chat: here.chat,
      async transcribe(audio, filename, options) {
        try { return await provider.transcribe!(audio, filename, options); }
        catch (error) {
          if (options?.signal?.aborted) throw error;
          onProgress?.(`${provider.id} could not transcribe (${(error as Error).message.split('\n')[0]}), so TinyASR does it on this computer.`);
          Object.assign(chosen, { id: here.id, model: here.model, baseUrl: here.baseUrl });
          return here.transcribe!(audio, filename, options);
        }
      },
    };
    return chosen;
  }
  onProgress?.('No speech-to-text key, so TinyASR transcribes on this computer.');
  return tinyAsrProvider(onProgress);
}

/** The transcriber for this configuration; works with no key at all. */
export const createTranscriber = (config: ProviderConfig = {}, onProgress?: (message: string) => void): AiProvider =>
  recordingTranscriber(createProvider({ ...config, quiet: true }), onProgress);
