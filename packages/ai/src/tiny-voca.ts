// Telugu and Hindi speech on this computer with Tiny Voca Indic 30M (RL10x; weights CC BY 4.0, code Apache-2.0; huggingface.co/RL10x/tiny-voca-indic-30m): a woman's
// voice in eight styles, 39 MB for both languages. The networks run on the same engine as the other offline voices; its sound maker (a pulse train and noise, shaped
// bin by bin) is written out here. Numbers, short forms and English words become the language's own letters first, so they are said as people say them.
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { indicVoiceText } from './indic-text';
import { pcmToWav, type TranscriptWord } from './providers';
import { loadSpeechFile } from './speech-files';
import { englishWords, inverseFourier, noise, voiceEngine, type Runtime, type Session, type TinySpeech } from './tiny-tts';
import { vocaGraphs } from './tiny-voca-graphs';
import { hindiSounds, teluguSounds, vocaSymbols, vocaVowels, type VocaSound } from './voca-text';

const SOURCE = 'https://huggingface.co/RL10x/tiny-voca-indic-30m/resolve/87dac47b8a2c3a3f51cdea0c3fbbd5e7a737a311';
const MODEL = { name: 'tiny-voca/indic-30m-q8.gguf', url: `${SOURCE}/models/tts_indic_30m_q8_0.gguf`, sha256: '87a9b43251a04e85cd731d8e8c9e91e6c0e6a323cac409b96a83b614507019a9' };
const LOANWORDS = { name: 'tiny-voca/english.json', url: `${SOURCE}/tiny_voca/m22_english.json`, blob: 'c5a4cefe2e28abaa2d0d49d0e73cd84426a004ac' };
/** What the licences (CC BY 4.0) ask to be said wherever the voice is used. */
export const tinyVocaCredit = 'Voice: Tiny Voca Indic 30M by RL10x (huggingface.co/RL10x/tiny-voca-indic-30m), trained on Rasa by AI4Bharat, CC BY 4.0';

const STYLES = ['neutral', 'conv', 'happy', 'sad', 'anger', 'fear', 'surprise', 'disgust'] as const;
const LANGUAGES: Record<string, { speaker: number; id: number; letters: RegExp; sounds: (word: string) => VocaSound[] }> = {
  te: { speaker: 6, id: 20, letters: /[\u0c00-\u0c65]/, sounds: teluguSounds },
  hi: { speaker: 0, id: 5, letters: /[\u0900-\u0963\u0970-\u097f]/, sounds: hindiSounds },
};
const ENGLISH = 22, RATE = 24000, HOP = 256, LIMIT = 0.47, MAX_FRAMES = 3000;
export const tinyVocaVoices: readonly string[] = Object.keys(LANGUAGES).flatMap(language => [`voca-${language}`, ...STYLES.filter(style => style !== 'conv').map(style => `voca-${language}-${style}`)]);
export const isVocaVoice = (voice: string | undefined): boolean => Boolean(voice && /^voca-/i.test(voice));
/** `voca-te` speaks as in a conversation; `voca-te-happy` and the others name a style. */
export function vocaVoice(voice: string): { language: string; style: number } {
  const id = voice.toLowerCase().replace(/-conv$/, '');
  if (!tinyVocaVoices.includes(id)) throw new Error(`There is no voice "${voice}". The Tiny Voca voices are: ${tinyVocaVoices.join(', ')}`);
  const [, language, style = 'conv'] = id.split('-') as [string, string, string?];
  return { language, style: STYLES.indexOf(style as (typeof STYLES)[number]) };
}

// ---- the published file (GGUF) and the networks ----
type Weight = { dims: number[]; values: Float32Array };
/** The tensors of a GGUF file as plain numbers; 8-bit blocks (a scale and 32 values) are opened up. */
export function readGguf(file: Uint8Array): Map<string, Weight> {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength); let at = 8;
  const u32 = () => { at += 4; return view.getUint32(at - 4, true); }, u64 = () => { at += 8; return Number(view.getBigUint64(at - 8, true)); };
  const text = () => { const length = u64(); at += length; return Buffer.from(file.buffer, file.byteOffset + at - length, length).toString('utf8'); };
  const sizes: Record<number, number> = { 0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4, 6: 4, 7: 1, 10: 8, 11: 8, 12: 8 };
  const skip = (type: number): void => { if (type === 8) text(); else if (type === 9) { const inner = u32(), count = u64(); for (let i = 0; i < count; i++) skip(inner); } else at += sizes[type]!; };
  const tensors = u64(), fields = u64(); let align = 32;
  for (let i = 0; i < fields; i++) { const key = text(), type = u32(); if (key === 'general.alignment') align = u32(); else skip(type); }
  const list = Array.from({ length: tensors }, () => { const name = text(), dims = Array.from({ length: u32() }, u64).reverse(), type = u32(); return { name, dims, type, offset: u64() }; });
  const start = Math.ceil(at / align) * align, half = (bits: number) => { const sign = bits & 0x8000 ? -1 : 1, exponent = (bits >> 10) & 31, rest = bits & 1023; return sign * (exponent ? 2 ** (exponent - 15) * (1 + rest / 1024) : 2 ** -14 * (rest / 1024)); };
  return new Map(list.map(({ name, dims, type, offset }) => {
    const count = dims.reduce((product, size) => product * size, 1), values = new Float32Array(count), from = start + offset;
    if (type === 0) for (let i = 0; i < count; i++) values[i] = view.getFloat32(from + i * 4, true);
    else if (type === 8) for (let block = 0; block * 32 < count; block++) { const where = from + block * 34, scale = half(view.getUint16(where, true)); for (let i = 0; i < 32; i++) values[block * 32 + i] = scale * view.getInt8(where + 2 + i); }
    else throw new Error(`The voice file has numbers of a kind that is not read here (${type})`);
    return [name, { dims, values }] as const;
  }));
}
/** A weight as the networks name it: the file keeps some of them turned round or in three parts. */
function weight(file: Map<string, Weight>, name: string): Weight {
  const found = file.get(name);
  if (found && /depthwise\.weight$/.test(name)) {
    const [taps, channels] = found.dims as [number, number], values = new Float32Array(found.values.length);
    for (let c = 0; c < channels; c++) for (let k = 0; k < taps; k++) values[c * taps + k] = found.values[k * channels + c]!;
    return { dims: [channels, 1, taps], values };
  }
  if (found) return found;
  const parts = [0, 1, 2].map(k => file.get(`${name}.k${k}`));
  if (parts.some(part => !part)) throw new Error(`The voice file has no "${name}"`);
  const values = new Float32Array(parts[0]!.values.length * 3); parts.forEach((part, k) => part!.values.forEach((value, i) => { values[i * 3 + k] = value; }));
  return { dims: [...parts[0]!.dims, 3], values };
}
const varint = (value: number): Buffer => { const bytes: number[] = []; let rest = value; do { bytes.push((rest % 128) | (rest >= 128 ? 128 : 0)); rest = Math.floor(rest / 128); } while (rest); return Buffer.from(bytes); };
const field = (number: number, body: Uint8Array): Buffer => Buffer.concat([varint(number * 8 + 2), varint(body.length), body]);
/** Puts weights into an ONNX graph that has none: a second `graph` message adds its tensors to the first (protocol buffers join repeated messages). */
export function withWeights(graph: Uint8Array, weights: [string, Weight][]): Uint8Array {
  const tensors = weights.map(([name, { dims, values }]) => field(5, Buffer.concat([...dims.flatMap(size => [varint(8), varint(size)]), varint(16), varint(1), field(8, Buffer.from(name)), field(9, Buffer.from(values.buffer, values.byteOffset, values.byteLength))])));
  return Buffer.concat([graph, field(7, Buffer.concat(tensors))]);
}
let networks: Promise<Record<keyof typeof vocaGraphs, Session>> | undefined;
async function loadNetworks(ort: Runtime, onProgress?: (message: string) => void) {
  const file = readGguf(await loadSpeechFile(MODEL, 'the Tiny Voca voice, 39 MB', onProgress));
  const open = async (packed: string) => { const { weights, graph } = JSON.parse(gunzipSync(Buffer.from(packed, 'base64')).toString('utf8')) as { weights: string[]; graph: string }; return ort.InferenceSession.create(withWeights(Buffer.from(graph, 'base64'), weights.map(name => [`m.${name}`, weight(file, name)]))); };
  return { encoder: await open(vocaGraphs.encoder), prosody: await open(vocaGraphs.prosody), sound: await open(vocaGraphs.sound) };
}

// ---- sound ----
const hann = (size: number) => Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
/** The spectrum of every window: real and imaginary parts, one row of `size / 2 + 1` a step. */
function spectra(wave: Float64Array, size: number, hop: number) {
  const steps = Math.floor(wave.length / hop) + 1, bins = size / 2 + 1, window = hann(size), re = new Float64Array(steps * bins), im = new Float64Array(steps * bins), a = new Float64Array(size), b = new Float64Array(size), end = wave.length - 1;
  for (let step = 0; step < steps; step++) {
    for (let i = 0; i < size; i++) { let at = step * hop + i - size / 2; if (at < 0) at = -at; if (at > end) at = 2 * end - at; a[i] = wave[at]! * window[i]!; b[i] = 0; }
    inverseFourier(a, b);   // turned the other way round, which for a real signal only flips the sign of the imaginary part
    for (let bin = 0; bin < bins; bin++) { re[step * bins + bin] = a[bin]!; im[step * bins + bin] = -b[bin]!; }
  }
  return { re, im, steps, bins };
}
/** Back from spectra to sound, added onto `out`. */
function soundOf(re: Float64Array, im: Float64Array, steps: number, size: number, hop: number, out: Float64Array): void {
  const bins = size / 2 + 1, window = hann(size), a = new Float64Array(size), b = new Float64Array(size), sum = new Float64Array(out.length), weight = new Float64Array(out.length);
  for (let step = 0; step < steps; step++) {
    for (let bin = 0; bin < bins; bin++) { const edge = bin === 0 || bin === bins - 1, r = re[step * bins + bin]!, i = edge ? 0 : im[step * bins + bin]!; a[bin] = r; b[bin] = i; if (!edge) { a[size - bin] = r; b[size - bin] = -i; } }
    inverseFourier(a, b);
    for (let i = 0; i < size; i++) { const at = step * hop + i - size / 2; if (at >= 0 && at < out.length) { sum[at]! += (a[i]! / size) * window[i]!; weight[at]! += window[i]! ** 2; } }
  }
  for (let i = 0; i < out.length; i++) out[i]! += sum[i]! / Math.max(weight[i]!, 1e-11);
}
/** The buzz of the voice before the mouth shapes it: every harmonic of the pitch at equal strength. */
function pulses(pitch: Float64Array): Float64Array {
  const out = new Float64Array(pitch.length * HOP); let turn = 0;
  for (let i = 0; i < out.length; i++) {
    const at = i / HOP, low = Math.floor(at), part = at - low, hz = Math.exp(Math.log(pitch[low]!) * (1 - part) + Math.log(pitch[Math.min(low + 1, pitch.length - 1)]!) * part);
    turn = (turn + (2 * Math.PI * hz) / RATE) % (2 * Math.PI);
    const harmonics = Math.max(1, (LIMIT * RATE) / hz), whole = Math.floor(harmonics), under = 2 * Math.sin(turn / 2);
    const core = Math.abs(under) < 1e-7 ? whole : Math.sin((whole + 0.5) * turn) / under - 0.5;
    out[i] = (core + (harmonics - whole) * Math.cos((whole + 1) * turn)) * Math.sqrt(2 / harmonics);
  }
  return out;
}

export type VocaTokens = { ids: number[]; nasal: number[]; languages: number[]; /** The written word each sound belongs to, or -1. */ from: number[] };
/** The sounds of one sentence. `english` says which words (in the language's letters) came from English. */
export function vocaTokens(chars: string[], from: number[], language: string, english: (word: string, index: number) => boolean): VocaTokens {
  const { id, letters, sounds } = LANGUAGES[language]!, out: VocaTokens = { ids: [1], nasal: [0], languages: [id], from: [-1] };
  const push = (symbol: string, nasal: boolean, tongue: number, word: number) => { const number = vocaSymbols.indexOf(symbol); out.ids.push(number < 0 ? 4 : number); out.nasal.push(nasal ? 1 : 0); out.languages.push(tongue); out.from.push(word); };
  for (let i = 0; i < chars.length;) {
    if (letters.test(chars[i]!)) {
      let end = i; while (end < chars.length && letters.test(chars[end]!)) end++;
      const word = chars.slice(i, end).join(''), said = sounds(word), tongue = english(word, from[i]!) ? ENGLISH : id;
      if (said.length) { if (out.ids.at(-1)! >= 17) push('<sp>', false, id, -1); for (const { sound, nasal } of said) push(sound, nasal, tongue, from[i]!); }
      i = end;
    } else { const mark = vocaSymbols.indexOf(chars[i]!); if (mark >= 5 && mark < 17 && out.ids.at(-1) !== mark) push(chars[i]!, false, id, -1); i++; }
  }
  if (!/[.?!,;:…]/.test(vocaSymbols[out.ids.at(-1)!]!)) push('.', false, id, -1);   // without a mark at the end the sound breaks off
  push('<eos>', false, id, -1);
  return out;
}

/** Speaks a text. `rate` is a percentage: 10 is a tenth faster. */
export async function synthesizeVocaSpeech(text: string, options: { voice: string; rate?: number; signal?: AbortSignal; onProgress?: (message: string) => void }): Promise<TinySpeech> {
  const { language, style } = vocaVoice(options.voice), { signal, onProgress } = options, spec = LANGUAGES[language]!, known = (char: string) => spec.letters.test(char) || ',.?!'.includes(char);
  const [loanwords, lexicon] = await Promise.all([loadSpeechFile(LOANWORDS, 'the list of borrowed words'), /[A-Za-z]/.test(text) ? englishWords(language) : undefined]);
  const borrowed = new Set((JSON.parse(Buffer.from(loanwords).toString('utf8')) as Record<string, string[]>)[language]);
  const { words, sentences } = indicVoiceText(text, language, known, word => lexicon?.get(word));
  const ort = await voiceEngine(onProgress); networks ??= loadNetworks(ort, onProgress); networks.catch(() => { networks = undefined; });
  const { encoder, prosody, sound } = await networks;
  const whole = (values: number[], dims = [1, values.length]) => new ort.Tensor('int64', BigInt64Array.from(values.map(BigInt)), dims), real = (data: Float32Array, dims: number[]) => new ort.Tensor('float32', data, dims);
  const speed = Math.min(4, Math.max(0.25, 1 + (options.rate ?? 0) / 100)), who = { speaker: whole([spec.speaker], [1]), style: whole([style], [1]) }, seed = createHash('sha1').update(`${options.voice}\n${text}`).digest().readUInt32LE(0);
  const parts: Float64Array[] = [], said: (TranscriptWord | undefined)[] = words.map(() => undefined); let samples = 0;

  for (const [number, { chars, from }] of sentences.entries()) {
    signal?.throwIfAborted();
    const tokens = vocaTokens(chars, from, language, (word, index) => borrowed.has(word) || /[A-Za-z]/.test(words[index]!));
    const heard = await encoder.run({ tokens: whole(tokens.ids), stress: whole(tokens.nasal), langs: whole(tokens.languages), ...who }), lasting = heard.duration!.data as Float32Array;
    // A sound lasts at least one frame; a pause (an edge, a mark, a gap between words) only when the voice wants one.
    const frames = tokens.ids.map((id, i) => (id >= 17 || id === 4 || lasting[i * 2 + 1]! > 0 ? Math.max(1, Math.round(Math.expm1(Math.min(Math.log1p(400), Math.max(0, lasting[i * 2]!))) / speed)) : 0));
    const total = frames.reduce((sum, n) => sum + n, 0), owner: number[] = [], place = new Float32Array(total * 3);
    if (total > MAX_FRAMES) throw new Error('One sentence is too long to say in one breath: put a full stop in it');
    frames.forEach((count, token) => { for (let k = 0; k < count; k++) { const at = owner.length, relative = (k + 0.5) / count; owner.push(token); place.set([relative, 1 - relative, Math.log1p(count) / 4], at * 3); } });
    const melody = await prosody.run({ hidden: heard.hidden!, index: whole(owner, [total]), place: real(place, [1, total, 3]), ...who }), sung = melody.prosody!.data as Float32Array;
    const voiced = owner.map((token, t) => vocaVowels.has(vocaSymbols[tokens.ids[token]!]!) || sung[t * 3 + 1]! > 0);   // a vowel is always voiced
    // Sudden jumps to twice the pitch are softened: above the middle of the sentence the pitch bends towards 1.6 times it.
    const middle = [...voiced.keys()].filter(t => voiced[t]).map(t => sung[t * 3]!).sort((a, b) => a - b), centre = middle[(middle.length - 1) >> 1] ?? 0, top = Math.log(1.6);
    const note = Float64Array.from({ length: total }, (_, t) => { const over = sung[t * 3]! - centre; return over > 0 ? centre + top * Math.tanh(over / top) : sung[t * 3]!; });
    const condition = new Float32Array(total * 3); for (let t = 0; t < total; t++) condition.set([Math.min(1.5, Math.max(-2, note[t]!)), voiced[t] ? 1 : 0, Math.min(3, Math.max(-4.5, sung[t * 3 + 2]!))], t * 3);
    const pitch = note.map(value => Math.min(600, Math.max(50, 200 * Math.exp(value)))), on = (t: number) => (voiced[Math.min(total - 1, Math.max(0, t))] ? 1 : 0), open = Float32Array.from({ length: total }, (_, t) => (on(t - 1) + on(t) + on(t + 1)) / 3);
    const buzz = pulses(pitch); for (let i = 0; i < buzz.length; i++) buzz[i]! *= open[Math.floor(i / HOP)]!;
    const voice = spectra(buzz, 512, 128), breath = spectra(Float64Array.from(noise(seed + number, total * HOP, 1)), 128, 32), steps = voice.steps;
    signal?.throwIfAborted();
    const shape = (await sound.run({ frames: melody.frames!, condition: real(condition, [1, total, 3]), pitch: real(Float32Array.from(pitch, hz => Math.log(hz / 200)), [1, total]), voiced: real(open, [1, total]),
      pulses: real(Float32Array.from(voice.re, (r, i) => Math.log(Math.hypot(r, voice.im[i]!) + 1e-4)), [1, steps, voice.bins]),
      frame: whole(Array.from({ length: steps }, (_, i) => Math.min(total - 1, i >> 1)), [steps]), sub: whole(Array.from({ length: steps }, (_, i) => (i < 2 * total ? i % 2 : 2)), [steps]) })).out!.data as Float32Array, row = shape.length / steps;
    for (let step = 0; step < steps; step++) for (let bin = 0; bin < voice.bins; bin++) {
      const at = step * voice.bins + bin, gain = Math.exp(Math.min(6, shape[step * row + bin]!)), turn = shape[step * row + voice.bins + bin]!, c = Math.cos(turn) * gain, s = Math.sin(turn) * gain, r = voice.re[at]!, i = voice.im[at]!;
      voice.re[at] = r * c - i * s; voice.im[at] = r * s + i * c;
    }
    for (let step = 0; step < breath.steps; step++) for (let bin = 0; bin < breath.bins; bin++) {
      const gain = Math.exp(Math.min(6, shape[(step >> 2) * row + 2 * voice.bins + (step & 3) * breath.bins + bin]!)); breath.re[step * breath.bins + bin]! *= gain; breath.im[step * breath.bins + bin]! *= gain;
    }
    const wave = new Float64Array(total * HOP); soundOf(voice.re, voice.im, steps, 512, 128, wave); soundOf(breath.re, breath.im, breath.steps, 128, 32, wave);
    let at = 0;
    tokens.from.forEach((word, i) => {
      const start = (samples + at * HOP) / RATE; at += frames[i]!; const end = (samples + at * HOP) / RATE;
      if (word >= 0) said[word] = said[word] ? { ...said[word], end } : { text: words[word]!.replace(/^[^\p{L}\p{N}₹]+|[^\p{L}\p{M}\p{N}%]+$/gu, ''), start, end };
    });
    parts.push(wave); samples += wave.length;
  }
  const loudest = parts.reduce((peak, part) => part.reduce((most, value) => Math.max(most, Math.abs(value)), peak), 0), level = loudest > 0.99 ? 0.99 / loudest : 1, pcm = new Int16Array(samples); let at = 0;
  for (const part of parts) { part.forEach((value, i) => { pcm[at + i] = Math.round(value * level * 32767); }); at += part.length; }
  const round = (value: number) => Math.round(value * 1000) / 1000, timed = said.filter(word => word !== undefined).map(word => ({ ...word, start: round(word.start), end: round(word.end) }));
  return { data: pcmToWav(new Uint8Array(pcm.buffer), RATE, 1, 16), extension: 'wav', transcript: { text, words: timed, cues: timed.map(word => ({ ...word })) } };
}
