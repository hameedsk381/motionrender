import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { indicVoiceText } from '../../packages/ai/src/indic-text';
import { isLocalVoice, localVoiceCredit } from '../../packages/ai/src/local-voices';
import { vocaGraphs } from '../../packages/ai/src/tiny-voca-graphs';
import { readGguf, synthesizeVocaSpeech, tinyVocaVoices, vocaTokens, vocaVoice, withWeights } from '../../packages/ai/src/tiny-voca';
import { hindiSounds, teluguSounds, vocaSymbols } from '../../packages/ai/src/voca-text';

const said = (sounds: { sound: string; nasal: boolean }[]) => sounds.map(({ sound, nasal }) => sound + (nasal ? '~' : '')).join(' ');
const read = (text: string, english: Record<string, string> = {}) => { const { words, sentences } = indicVoiceText(text, 'te', char => /[\u0c00-\u0c65,.?!]/.test(char), word => english[word]); return sentences.map(({ chars, from }) => vocaTokens(chars, from, 'te', (_, index) => /[A-Za-z]/.test(words[index]!))); };

// Tiny Voca reads sounds, not letters. What is expected here is what the original program gives for the same words.
describe('the sounds of a word', () => {
  it('reads Telugu as it is spelled', () => {
    const words: Record<string, string> = { 'సంఖ్య': 's a n kʰ j a', 'చెందిన': 'tʃ e n d̪ ɪ n a', 'రాష్ట్రం': 'r aː ʂ ʈ r a n', 'ఇళ్లతో': 'ɪ ɭ l a t̪ oː', 'పట్టణమైన': 'p a ʈ ʈ a ɳ a m a ɪ n a', 'ప్రారంభించాడు': 'p r aː r a n bʱ ɪ n tʃ aː ɖ ʊ' };
    for (const [word, sounds] of Object.entries(words)) expect(said(teluguSounds(word)), word).toBe(sounds);
    expect(said(teluguSounds('జ్ఞానం'))).toBe('ɡ n aː n a n');
  });
  it('leaves out the vowels Hindi does not say, and hears the nasal ones', () => {
    const words: Record<string, string> = { 'हिंदी': 'ɦ ɪ n d̪ iː', 'मैं': 'm ɛː~', 'कमरा': 'k ə m ɾ aː', 'राम': 'ɾ aː m', 'ज़रूरत': 'z ə ɾ uː ɾ ə t̪', 'ज्ञान': 'ɡ j aː n' };
    for (const [word, sounds] of Object.entries(words)) expect(said(hindiSounds(word)), word).toBe(sounds);
  });
  it('uses only sounds the voice knows', () => {
    for (const { sound } of [...teluguSounds('క్షమించండి ఋషి ఔను దుఃఖం'), ...hindiSounds('ऋषि दुःख फ़र्ज़ बढ़ना')]) expect(vocaSymbols).toContain(sound);
    expect(vocaSymbols).toHaveLength(84);
  });
});

describe('a text for the voice', () => {
  it('splits Telugu sentences, and ends each with a mark', () => {
    const parts = read('ఈరోజు బాగుంది. బయటకు వెళ్దాం');
    expect(parts).toHaveLength(2);
    for (const { ids } of parts) expect(vocaSymbols[ids.at(-2)!]).toBe('.');
  });
  it('spells short forms and marks English words as English', () => {
    const [tokens] = read('మీ OTP పంపాను', {}), sounds = tokens!.ids.filter((_, i) => tokens!.from[i] === 1).map(id => vocaSymbols[id]);
    expect(sounds.join(' ')).toContain('oː');
    expect(sounds.join(' ')).toContain('iː');
    expect(new Set(tokens!.languages.filter((_, i) => tokens!.from[i] === 1))).toEqual(new Set([22]));
    expect(new Set(tokens!.languages.filter((_, i) => tokens!.from[i] === 0))).toEqual(new Set([20]));
  });
  it('remembers the written word of every sound', () => {
    const [tokens] = read('మీ షాప్ 11 గంటలకు');
    expect([...new Set(tokens!.from.filter(word => word >= 0))]).toEqual([0, 1, 2, 3]);
    for (const list of [tokens!.nasal, tokens!.languages, tokens!.from]) expect(list).toHaveLength(tokens!.ids.length);
  });
});

describe('the voice file', () => {
  it('reads plain and 8-bit numbers', () => {
    const text = (value: string) => { const bytes = Buffer.from(value), size = Buffer.alloc(8); size.writeBigUInt64LE(BigInt(bytes.length)); return Buffer.concat([size, bytes]); };
    const u32 = (value: number) => { const b = Buffer.alloc(4); b.writeUInt32LE(value); return b; }, u64 = (value: number) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(value)); return b; };
    const head = Buffer.concat([Buffer.from('GGUF'), u32(3), u64(2), u64(1), text('name'), u32(8), text('voice'), text('plain'), u32(2), u64(2), u64(1), u32(0), u64(0), text('small'), u32(2), u64(32), u64(1), u32(8), u64(32)]);
    const body = Buffer.alloc(32 + 34); body.writeFloatLE(1.5, 0); body.writeFloatLE(-2, 4); body.writeUInt16LE(0x3800, 32); body.writeInt8(-7, 34); body.writeInt8(100, 65);
    const file = readGguf(Buffer.concat([head, Buffer.alloc(-head.length & 31), body]));
    expect(file.get('plain')).toEqual({ dims: [1, 2], values: Float32Array.of(1.5, -2) });
    expect([file.get('small')!.values[0], file.get('small')!.values[31]]).toEqual([-3.5, 50]);
  });
  it('adds weights behind a graph without changing it', () => {
    const graph = Buffer.from([1, 2, 3]), joined = withWeights(graph, [['m.a', { dims: [2], values: Float32Array.of(1, 2) }]]);
    expect(Buffer.from(joined.subarray(0, 3))).toEqual(graph);
    expect(joined[3]).toBe(7 * 8 + 2);
    expect(Buffer.from(joined.subarray(-8))).toEqual(Buffer.from(Float32Array.of(1, 2).buffer));
  });
  it('ships three networks, each with the names of its weights', () => {
    for (const packed of Object.values(vocaGraphs)) { const { weights, graph } = JSON.parse(gunzipSync(Buffer.from(packed, 'base64')).toString('utf8')); expect(weights.length).toBeGreaterThan(60); expect(graph.length).toBeGreaterThan(10_000); }
  });
  it('refuses a download that is not the expected file', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'ove-voca-')), before = process.env.OVE_SPEECH_DIR, fetched = globalThis.fetch;
    process.env.OVE_SPEECH_DIR = folder; globalThis.fetch = (async () => new Response('not a voice')) as typeof fetch;
    try { await mkdir(join(folder, 'tiny-voca')); await writeFile(join(folder, 'tiny-voca/english.json'), '{}'); await expect(synthesizeVocaSpeech('సరే', { voice: 'voca-te' })).rejects.toThrow(/not the expected file/); }
    finally { globalThis.fetch = fetched; if (before === undefined) delete process.env.OVE_SPEECH_DIR; else process.env.OVE_SPEECH_DIR = before; await rm(folder, { recursive: true, force: true }); }
  });
});

describe('the names of the voices', () => {
  it('speaks as in a conversation unless a style is named', () => {
    expect(tinyVocaVoices).toHaveLength(16);
    expect(vocaVoice('voca-te')).toEqual({ language: 'te', style: 1 });
    expect(vocaVoice('Voca-HI-Happy')).toEqual({ language: 'hi', style: 2 });
    expect(() => vocaVoice('voca-ta')).toThrow(/voca-te-happy/);
  });
  it('counts both families as voices of this computer, each with its own credit', () => {
    expect([isLocalVoice('voca-te'), isLocalVoice('tiny-te-male'), isLocalVoice('te-IN-ShrutiNeural'), isLocalVoice(undefined)]).toEqual([true, true, false, false]);
    expect(localVoiceCredit('voca-hi-sad')).toContain('RL10x');
    expect(localVoiceCredit('tiny-hi-male')).toContain('Sulabh Katiyar');
    expect(localVoiceCredit('en-US-AriaNeural')).toBeUndefined();
  });
});
