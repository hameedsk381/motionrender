import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { narrate } from '../../packages/ai/src/narrate';
import { indicNumber, indicVoiceText } from '../../packages/ai/src/indic-text';
import { isTinyVoice, spectrumToWave, synthesizeTinySpeech, tinyTtsVoices, tinyVoice } from '../../packages/ai/src/tiny-tts';

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
const letters = /[\p{L}\p{M} ,.!?]/u, english = (word: string) => ({ video: 'వీడియో', isro: 'ఇస్రో' })[word];
const read = (text: string, language = 'te') => indicVoiceText(text, language, char => letters.test(char), english);
const said = (text: string, language = 'te') => read(text, language).sentences.map(sentence => sentence.chars.join(''));

// The expected words are what the voices' own Python text rules give (indic_tiny_tts 0.4.4).
describe('numbers', () => {
  it('says them as each language does', () => {
    expect(indicNumber('2026', 'te')).toBe('రెండు వేల ఇరవై ఆరు');
    expect(indicNumber('1250', 'te')).toBe('వెయ్యి రెండు వందల యాభై');
    expect(indicNumber('2026', 'hi')).toBe('दो हज़ार छब्बीस');
    expect(indicNumber('1250', 'ta')).toBe('ஆயிரத்து இருநூற்று ஐம்பது');
    expect(indicNumber('2026', 'ml')).toBe('രണ്ടായിരത്തി ഇരുപത്തിയാറ്');
    expect(indicNumber('1999', 'mr')).toBe('एकोणीसशे नव्याण्णव');
  });

  it('reads money, percent, decimals and native digits', () => {
    expect(said('२०२६ में ₹1,250 और 50% छूट', 'hi')).toEqual(['दो हज़ार छब्बीस में एक हज़ार दो सौ पचास रुपये और पचास प्रतिशत छूट']);
    expect(said('3.5 కిలోలు')).toEqual(['మూడు పాయింట్ ఐదు కిలోలు']);
    expect(said('50%', 'kn')).toEqual(['ಶೇಕಡ ಐವತ್ತು']);
    expect(said('₹500', 'gu')).toEqual(['રૂપિયા પાંચ સો']);
  });
});

describe('the text a voice reads', () => {
  it('splits sentences and keeps the written word each letter came from', () => {
    const { words, sentences } = read('ధర ₹500 మాత్రమే! సరే.');
    expect(words).toEqual(['ధర', '₹500', 'మాత్రమే!', 'సరే.']);
    expect(sentences.map(sentence => sentence.chars.join(''))).toEqual(['ధర ఐదు వందలు రూపాయలు మాత్రమే!', 'సరే.']);
    const { chars, from } = sentences[0]!;
    expect(chars.filter((_, i) => from[i] === 1).join('')).toBe('ఐదువందలురూపాయలు');
    expect(chars).toHaveLength(from.length);
  });

  it('reads English words, spells short capitals, and names what it cannot read', () => {
    expect(said('ISRO video AI')).toEqual(['ఇస్రో వీడియో ఏ ఐ']);
    expect(() => read('మీ Xyzzyq video')).toThrow(/cannot read "Xyzzyq"/);
    expect(() => read('...')).toThrow(/nothing to say/);
  });

  it('cuts a very long sentence without losing any of it', () => {
    const long = Array.from({ length: 90 }, () => 'మూడు').join(' '), parts = said(long);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.join(' ')).toBe(long);
    expect(Math.max(...parts.map(part => part.length))).toBeLessThanOrEqual(250);
  });
});

describe('the voices', () => {
  it('are a woman and a man in eleven languages', () => {
    expect(tinyTtsVoices).toHaveLength(22);
    expect(tinyVoice('Tiny-TE-Female')).toEqual({ language: 'te', gender: 'female' });
    expect(() => tinyVoice('tiny-fr-female')).toThrow(/tiny-as-female/);
    expect(isTinyVoice('te-IN-ShrutiNeural')).toBe(false);
  });

  it('turn a steady spectrum back into its tone', () => {
    // One bin, turning by a quarter of the window each hop, is a pure cosine of 1024 / 16 = 64 samples.
    const frames = 12, bin = 16, real = new Float32Array(513 * frames), imag = new Float32Array(513 * frames);
    // The Hann window's own transform spreads the tone over three bins.
    for (let t = 0; t < frames; t++) for (const [at, size] of [[bin - 1, -128], [bin, 256], [bin + 1, -128]] as const) real[at * frames + t] = size;
    const wave = spectrumToWave(real, imag, frames);
    expect(wave).toHaveLength(256 * (frames - 1));
    for (const i of [600, 616, 632, 1000]) expect(wave[i]).toBeCloseTo(Math.cos((2 * Math.PI * i) / 64), 4);
  });

  it('never keep a download that is not the expected file', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ove-tiny-test-'));
    vi.stubEnv('OVE_SPEECH_DIR', dir); vi.stubGlobal('fetch', async () => new Response('something else'));
    try {
      await expect(synthesizeTinySpeech('సరే', { voice: 'tiny-te-female' })).rejects.toThrow(/not the expected file/);
      expect(await readdir(dir)).toEqual([]);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it('are refused where nobody allowed them, such as a server', async () => {
    await expect(narrate(undefined, { text: 'సరే', voice: 'tiny-te-female', outDir: join(tmpdir(), 'ove-tiny-unused') })).rejects.toThrow(/not available here/);
  });
});
