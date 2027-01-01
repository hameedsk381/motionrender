// Text to speech on this computer in eleven Indian languages with Indic Tiny TTS (Sulabh Katiyar, CC BY 4.0; huggingface.co/sulabhkatiyar): no key, no upload, no Python. Its
// three networks run on ONNX Runtime's WebAssembly build (MIT), or on onnxruntime-node when the project has it, which is faster. Everything is downloaded on
// first use from pinned versions and checked. The network that decides how long each letter lasts also gives the exact time of every word.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { indicVoiceText } from './indic-text';
import { pcmToWav, type Transcript, type TranscriptWord } from './providers';
import { loadSpeechFile, speechDir, type SpeechFile } from './speech-files';

const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist';
const RUNTIME: SpeechFile[] = [
  { name: 'ort-1.31.1.mjs', url: `${ORT}/ort.wasm.bundle.min.mjs`, sha256: '51bd7168175767324ab0acfcfc4ca94a096a3826e3ebac9ccc4f195eb865f8dd' },
  { name: 'ort-1.31.1.wasm', url: `${ORT}/ort-wasm-simd-threaded.wasm`, sha256: '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d' },
];
const VOCODER = '44d36238a761750447038895ab194e2378f6f4ba2c2d089a4766fa52810ef353';   // the same file for every language
const LANGUAGES: Record<string, { name: string; commit: string; config: string; encoder: string; decoder: string }> = {
  as: { name: 'Assamese', commit: '4cdae62e0adf90d01f64751dd5cb98265613ac94', config: '83c132fe3a066d51008cd1e8345fb25de6796842', encoder: 'b8d19c5176fbb6ddde28914c5c3fafaeef5a390b30677bd779a966a72d8f668d', decoder: 'fbf92804c9bd55ce282c2bef6da79a8ba0818e8902d7ad32cad6bf79078a3802' },
  bn: { name: 'Bengali', commit: '7e1ca2947179f676e964de3dc9ff484c6948f71a', config: '568d6eba276a85f89bef4d4891e93a25788d9adb', encoder: 'd045dfbf357db187f92cb8c231610f0d5e04134f3a5202dfc540e093405f20f6', decoder: '1e29b324d5ee35945b22932184f8e44ab4de8bd656e2528749602ac071e505cf' },
  gu: { name: 'Gujarati', commit: '95992eb98bdf0c1c173752f26783410747a9e724', config: 'ba3ea5b80ac718ad2dd482fe8e9b9d0ddab8773a', encoder: '275820514eace183d8028a8a726cd69c8c3fe2eeec9ba8bbc71cc03162b5bc63', decoder: '4bd15fafdc493974198a6cfa9e9797da3b6c7b00ff12536ae8a1283e2aa58f19' },
  hi: { name: 'Hindi', commit: '0ec944736087f6815201c3efc6403e58b24ae091', config: 'd72cfe8692be8fcd771ded9db46a0ca9b22ef52f', encoder: '38df505ea822800d91a13bdc4a670f81ee964e9e0fe24a705590859fe7cfd08f', decoder: '923a0472ec4d4c05c43bfc8ea512f8f762cf447b9f6ce1f01043144e1f6d1252' },
  kn: { name: 'Kannada', commit: '94eeabb26d06168ea4c9a0e5fe0b0cefa7a65bfa', config: '63ec8b8929b59936b980d46bf7f66130bdce34eb', encoder: 'e730135421376088175852c081a6288ee70520fa7a162917cca7a5cd5573c668', decoder: '0d9d29de65f443c07e3f415537651145ed827c440a81bed8ce6c207570fb522c' },
  ml: { name: 'Malayalam', commit: '4a95a196354826c52729065d46da2fa3d4d1dd31', config: '6368eab10aecef2dbe00c07072740ff1f0271955', encoder: '0effe5e255503c531b4fdc53d7f77ce1e8d03055f5d99e1b8db9d98a335b2c75', decoder: 'b8bed09b9c34d9dc8495e05a3b85ca1f8ad1fa0c8828cd8d6c0269a4d4b86ae8' },
  mr: { name: 'Marathi', commit: '350f922dbd6b0b6d4f54cbc26e804ce7f24bca6d', config: '03d8fd666323a2587e6c41376e506b65572fb574', encoder: '32d26cf216f744cb23e8899d1aae9250a54fbff6e5a6e1a7a2cac0e6b5cfd8e3', decoder: 'a3c746cb8560955d478bef28b059ec25f719cffc72bc6eea014c2f42a356c806' },
  or: { name: 'Odia', commit: 'e1791a9da17c5f9c53128823b1b3d2b4046525bf', config: '8cc91f7a563404b4650cd8eb67c017832cc6e87e', encoder: '11d811b56c5f7a086d46a7b25c97249f2bc9e7275a43a6c8ecf3edd61908fc80', decoder: 'dca3028f30a6f017d175577661fc69b8368fc70f17d46b1e91b277c81473c126' },
  pa: { name: 'Punjabi', commit: '0a5769ef4ff9ec823cd64ba6b216bd6c8f3c4ca3', config: '8df49d0bc64432abfa16dba5fea337d65c4f5a9b', encoder: 'b4ba056dc085d64d159edffcf4c48638786f78d5724e26bccdfe03f5c0504abc', decoder: '3138e1ccd3d88dedcfee07633e574261c2735408eff23b7fac5e5c16e055af6a' },
  ta: { name: 'Tamil', commit: '17681b67fe591d4594a9d2da2efe116ce49575fd', config: 'b20ca417d0ca798a628af875d674705b7cd815e3', encoder: '913df02b6f584c6725ee74c955d7c55544ae5aab62bf66e3f8eb422612f41b67', decoder: '0cd773b1069dae3a79b9925026a9529a2bb2c4277f219ff76d469a7fcab1eabe' },
  te: { name: 'Telugu', commit: '135ea08dcf0ecae4c6df164598e9cc1d3091fbc4', config: '2b528208fe07a8cea932eed35bf09810fcaf17fc', encoder: '728d9c2529e00d30de480c598369fad24919f83cd0ac44994a64724bbd3e3839', decoder: 'a523c39fe6b5df3a8cc76953fce9572ea6b7d3b8677d9232a4d5968fec75c40d' },
};
const LEXICONS: Record<string, string> = {
  as: '364f37eead6b6d51a8c778abcf7dc64ff216af7dab05dcbe75c965c86378075e',
  bn: '02a62002750c4da87cc81fda9e57efb49eb9b7b33c76f6d751ec32f47e00f811',
  gu: '7c1730beb1c1f31d4bd94f987383ea48adeff9bf0f56d075d024b706d86f95a7',
  hi: '2956d724f6fbd184e02ccf40de46ab9749b4764082c4e3d8570da09714fca4f5',
  kn: '41f7ce1b102bcd168b192170efac262f2ac38e9d94bc845c5bfd441f77059f8b',
  ml: '86f1e2c670a3e9da2aa12189bf782cda7f9e7c5061e5585b3dd32c7937b182e9',
  mr: '274ce93b15b944f3449e7d1a2db7b70476fd2b1943b9c43c664ff5e4e754ca81',
  or: '4abe03ed360ca7186a4f34fd851b01a32b7490679ac598bf7154afca6ee2d9fc',
  pa: 'd0f44c43fc76d3d3499ae4393085ca99148ca8c818d3ae27865149fdc2294bfe',
  ta: 'c2ca3d4f461ec9c460f76ccf744513227a53302bbd52a95ac65e61efa5259e6f',
  te: 'd43ce588b3f124e538c23f40ec8e59102c4f895e3ff8e89d484d8e1312f1b003',
};
/** What the licence (CC BY 4.0) asks to be said wherever the voice is used. */
export const tinyTtsCredit = 'Voice: Indic Tiny TTS by Sulabh Katiyar (huggingface.co/sulabhkatiyar), trained on Rasa by AI4Bharat, CC BY 4.0';
const HOP = 256, FFT = 1024, BINS = FFT / 2 + 1;

export const tinyTtsVoices: readonly string[] = Object.keys(LANGUAGES).flatMap(language => [`tiny-${language}-female`, `tiny-${language}-male`]);
export const isTinyVoice = (voice: string | undefined): boolean => Boolean(voice && /^tiny-/i.test(voice));
export function tinyVoice(voice: string): { language: string; gender: string } {
  const id = voice.toLowerCase();
  if (!tinyTtsVoices.includes(id)) throw new Error(`There is no voice "${voice}". The voices that run on this computer are: ${tinyTtsVoices.join(', ')}`);
  const [, language, gender] = id.split('-') as [string, string, string];
  return { language, gender };
}

export type Tensor = { data: any; dims: readonly number[] };
export type Session = { run(feeds: Record<string, unknown>): Promise<Record<string, Tensor>> };
export type Runtime = { InferenceSession: { create(model: Uint8Array, options?: object): Promise<Session> }; Tensor: new (type: string, data: unknown, dims: number[]) => Tensor };

let runtime: Promise<Runtime> | undefined;
/** The voice engine, started once. */
export function voiceEngine(onProgress?: (message: string) => void): Promise<Runtime> { runtime ??= startRuntime(onProgress); runtime.catch(() => { runtime = undefined; }); return runtime; }
async function startRuntime(onProgress?: (message: string) => void): Promise<Runtime> {
  try { return createRequire(join(process.cwd(), 'package.json'))('onnxruntime-node') as Runtime; } catch { /* not installed: the WebAssembly build */ }
  const [, wasm] = await Promise.all(RUNTIME.map(file => loadSpeechFile(file, 'the voice engine, 15 MB', file.name.endsWith('wasm') ? onProgress : undefined)));
  const loaded: any = await import(/* @vite-ignore */ pathToFileURL(join(speechDir(), RUNTIME[0]!.name)).href), ort = loaded.InferenceSession ? loaded : loaded.default;
  ort.env.wasm.wasmBinary = wasm; ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
  return ort;
}

const sessions = new Map<string, Promise<Session>>();
const session = (ort: Runtime, file: SpeechFile, label: string, onProgress?: (message: string) => void): Promise<Session> => {
  const key = file.sha256!;
  let found = sessions.get(key);
  if (!found) { found = loadSpeechFile(file, label, onProgress).then(data => ort.InferenceSession.create(data)); sessions.set(key, found); found.catch(() => sessions.delete(key)); }
  return found;
};

/** Normally distributed numbers, the same for the same seed on every machine. */
export function noise(seed: number, count: number, scale: number): Float32Array {
  let state = seed >>> 0;
  const next = () => { state = (state + 0x6d2b79f5) >>> 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Float32Array.from({ length: count }, () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()) * scale);
}

/** In-place inverse Fourier transform (radix 2, not divided by the size). */
export function inverseFourier(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!]; } }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1, angle = (2 * Math.PI) / size;
    for (let k = 0; k < half; k++) {
      const wr = Math.cos(angle * k), wi = Math.sin(angle * k);
      for (let i = k; i < n; i += size) { const j = i + half, tr = re[j]! * wr - im[j]! * wi, ti = re[j]! * wi + im[j]! * wr; re[j] = re[i]! - tr; im[j] = im[i]! - ti; re[i]! += tr; im[i]! += ti; }
    }
  }
}

/** A spectrum (bins by frames) back to sound: overlapping windowed frames, centred. */
export function spectrumToWave(real: Float32Array, imag: Float32Array, frames: number): Float32Array {
  const window = Float64Array.from({ length: FFT }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FFT)), total = FFT + HOP * (frames - 1), sum = new Float64Array(total), weight = new Float64Array(total);
  const re = new Float64Array(FFT), im = new Float64Array(FFT);
  for (let t = 0; t < frames; t++) {
    for (let bin = 0; bin < BINS; bin++) {
      const edge = bin === 0 || bin === FFT / 2, r = real[bin * frames + t]!, i = edge ? 0 : imag[bin * frames + t]!;
      re[bin] = r; im[bin] = i;
      if (!edge) { re[FFT - bin] = r; im[FFT - bin] = -i; }
    }
    inverseFourier(re, im);
    for (let i = 0; i < FFT; i++) { sum[t * HOP + i]! += (re[i]! / FFT) * window[i]!; weight[t * HOP + i]! += window[i]! ** 2; }
  }
  return Float32Array.from({ length: total - FFT }, (_, i) => sum[i + FFT / 2]! / weight[i + FFT / 2]!);
}

/** English words in a language's own letters, as people write them. */
export async function englishWords(language: string): Promise<Map<string, string>> {
  const spec = LANGUAGES[language]!;
  const list = await loadSpeechFile({ name: `tiny-tts/${language}/${language}.tsv.gz`, url: `https://huggingface.co/sulabhkatiyar/indic-tiny-tts-${spec.name.toLowerCase()}/resolve/${spec.commit}/indic_tiny_tts/textnorm/_translit/lexicon/${language}.tsv.gz`, sha256: LEXICONS[language]! }, 'the list of English words');
  return new Map(gunzipSync(list).toString('utf8').split('\n').map(line => line.split('\t').slice(0, 2) as [string, string]));
}

export type TinySpeech = { data: Uint8Array; extension: 'wav'; transcript: Transcript };

/** Speaks a text. `rate` is a percentage: 10 is a tenth faster. */
export async function synthesizeTinySpeech(text: string, options: { voice: string; rate?: number; signal?: AbortSignal; onProgress?: (message: string) => void }): Promise<TinySpeech> {
  const { language, gender } = tinyVoice(options.voice), { signal, onProgress } = options, spec = LANGUAGES[language]!;
  const file = (path: string, check: Partial<SpeechFile>): SpeechFile => ({ name: `tiny-tts/${language}/${path.split('/').at(-1)}`, url: `https://huggingface.co/sulabhkatiyar/indic-tiny-tts-${spec.name.toLowerCase()}/resolve/${spec.commit}/${path}`, ...check });
  const [config, english] = await Promise.all([
    loadSpeechFile(file('config.json', { blob: spec.config }), `the ${spec.name} voice settings`),
    /[A-Za-z]/.test(text) ? englishWords(language) : new Map<string, string>(),
  ]);
  const cfg = JSON.parse(Buffer.from(config).toString('utf8')), symbols = new Map<string, number>(cfg.vocab.symbols.map((symbol: string, i: number) => [symbol, i]));
  const { words, sentences } = indicVoiceText(text, language, char => symbols.has(`c:${char}`), word => english.get(word));

  const ort = await voiceEngine(onProgress), label = `the ${spec.name} voice, about 37 MB`;
  const [encoder, decoder, vocoder] = await Promise.all([
    session(ort, file('onnx/text_encoder.onnx', { sha256: spec.encoder }), label, onProgress), session(ort, file('onnx/flow_decoder.onnx', { sha256: spec.decoder }), label),
    session(ort, { ...file('onnx/vocoder.onnx', { sha256: VOCODER }), name: 'tiny-tts/vocoder.onnx' }, 'the sound generator every voice shares, 54 MB', onProgress),
  ]);
  const speaker = cfg.voices[gender], rate: number = cfg.sample_rate, bands: number = cfg.model_cfg.n_feats, [mean, spread] = cfg.mel_stats as [number, number], steps: number = cfg.synthesis.n_timesteps;
  const speed = Math.min(4, Math.max(0.25, 1 + (options.rate ?? 0) / 100)), stretch = Math.fround(cfg.synthesis.length_scale[speaker] / speed);
  const ids = (values: number[]) => new ort.Tensor('int64', BigInt64Array.from(values.map(BigInt)), values.length === 1 ? [1] : [1, values.length]), floats = (data: Float32Array, dims: number[]) => new ort.Tensor('float32', data, dims);
  const seed = createHash('sha1').update(`${options.voice}\n${text}`).digest().readUInt32LE(0);

  const parts: Float32Array[] = [], said: (TranscriptWord | undefined)[] = words.map(() => undefined), pause = new Float32Array(Math.round(cfg.synthesis.sentence_pause_s * rate));
  let samples = 0;
  for (const [index, { chars, from }] of sentences.entries()) {
    signal?.throwIfAborted();
    // Every character sits between two blanks: its place in the network's input is 2k + 1.
    const tokens = new Array<number>(chars.length * 2 + 1).fill(0);
    chars.forEach((char, k) => { tokens[2 * k + 1] = symbols.get(`c:${char}`) ?? symbols.get('c: ')!; });
    const heard = await encoder.run({ tokens: ids(tokens), token_lengths: ids([tokens.length]), language: ids([cfg.ids.language]), speaker: ids([cfg.ids.speakers[speaker]]), style: ids([cfg.ids.styles[cfg.synthesis.style]]) });
    const ends: number[] = []; let sum = 0;
    for (const value of heard.logw!.data as Float32Array) { sum += Math.fround(Math.ceil(Math.fround(Math.exp(value))) * stretch); ends.push(Math.fround(sum)); }
    const frames = Math.max(1, Math.floor(Math.fround(sum))), padded = frames + (frames % 2);
    if (frames < 2) continue;
    const mu = new Float32Array(bands * padded), mask = new Float32Array(padded), source = heard.mu_x!.data as Float32Array;
    for (let frame = 0, token = 0; frame < frames; frame++) {
      while (token < ends.length && ends[token]! <= frame) token++;
      if (token === ends.length) break;
      mask[frame] = 1;
      for (let band = 0; band < bands; band++) mu[band * padded + frame] = source[band * tokens.length + token]!;
    }
    const mel = noise(seed + index, bands * padded, cfg.synthesis.temperature);
    for (let step = 0; step < steps; step++) {
      signal?.throwIfAborted();
      const flow = (await decoder.run({ x: floats(mel, [1, bands, padded]), mask: floats(mask, [1, 1, padded]), mu: floats(mu, [1, bands, padded]), t: floats(Float32Array.of(step / steps), [1]), cond: heard.cond! })).v!.data as Float32Array;
      for (let i = 0; i < mel.length; i++) mel[i]! += flow[i]! / steps;
    }
    const spoken = new Float32Array(bands * frames);
    for (let band = 0; band < bands; band++) for (let frame = 0; frame < frames; frame++) spoken[band * frames + frame] = mel[band * padded + frame]! * spread + mean;
    const spectrum = await vocoder.run({ mel: floats(spoken, [1, bands, frames]) }), wave = spectrumToWave(spectrum.real!.data, spectrum.imag!.data, frames);
    if (parts.length) { parts.push(pause); samples += pause.length; }
    chars.forEach((char, k) => {
      const word = from[k]!;
      if (word < 0 || !/[\p{L}\p{M}]/u.test(char)) return;
      const start = (samples + (ends[2 * k] ?? 0) * HOP) / rate, end = (samples + ends[2 * k + 1]! * HOP) / rate;
      said[word] = said[word] ? { ...said[word], end } : { text: words[word]!.replace(/^[^\p{L}\p{N}₹]+|[^\p{L}\p{M}\p{N}%]+$/gu, ''), start, end };
    });
    parts.push(wave); samples += wave.length;
  }
  if (!parts.length) throw new Error('The voice made no sound for that text');
  const pcm = new Int16Array(samples); let at = 0;
  for (const part of parts) { for (let i = 0; i < part.length; i++) pcm[at + i] = Math.round(Math.max(-1, Math.min(1, part[i]!)) * 32767); at += part.length; }
  const round = (value: number) => Math.round(value * 1000) / 1000, timed = said.filter(word => word !== undefined).map(word => ({ ...word, start: round(word.start), end: round(word.end) }));
  return { data: pcmToWav(new Uint8Array(pcm.buffer), rate, 1, 16), extension: 'wav', transcript: { text, words: timed, cues: timed.map(word => ({ ...word })) } };
}
