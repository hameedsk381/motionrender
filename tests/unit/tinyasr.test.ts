import { createHash } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AiProvider } from '../../packages/ai/src/providers';
import { matchesAsset, recordingTranscriber, tinyAsrLanguage, tinyAsrTranscript, transcribeLocally, transcribesRecordings } from '../../packages/ai/src/tinyasr';

const heard = { text: 'Hi', words: [{ text: 'Hi', start: 0, end: 0.3 }], cues: [] };
const provider = (id: string, extra: Partial<AiProvider> = {}): AiProvider => ({ id, model: 'm', baseUrl: '', chat: async () => '', transcribe: async () => heard, ...extra });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('who transcribes a recording', () => {
  it('uses a key that can, and TinyASR for one that cannot', () => {
    expect(transcribesRecordings(provider('groq', { apiKey: 'k' }))).toBe(true);
    expect(transcribesRecordings(provider('custom'))).toBe(true);
    for (const id of ['anthropic', 'claude', 'google', 'gemini', 'nvidia', 'mock']) expect(recordingTranscriber(provider(id, { apiKey: 'k' })).id, id).toBe('tinyasr');
    expect(recordingTranscriber(provider('groq', { apiKey: '' })).id).toBe('tinyasr');
    expect(recordingTranscriber(provider('custom', { transcribe: undefined })).id).toBe('tinyasr');
  });

  it('keeps the answer of a working key', async () => {
    const chosen = recordingTranscriber(provider('groq', { apiKey: 'k' }));
    await expect(chosen.transcribe!(new Uint8Array(), 'a.wav')).resolves.toEqual(heard);
    expect(chosen.id).toBe('groq');
  });

  it('says why and falls back when the key is refused', async () => {
    const said: string[] = [];
    const chosen = recordingTranscriber(provider('groq', { apiKey: 'k', transcribe: async () => { throw new Error('Organization has been restricted'); } }), message => said.push(message));
    await expect(chosen.transcribe!(new Uint8Array(), 'a.wav', { language: 'xx' })).rejects.toThrow(/no model for the language "xx"/);
    expect(said.join()).toMatch(/groq could not transcribe \(Organization has been restricted\)/);
    expect(chosen.id).toBe('tinyasr');
  });

  it('does not fall back when the person cancelled', async () => {
    const chosen = recordingTranscriber(provider('groq', { apiKey: 'k', transcribe: async () => { throw new Error('stopped'); } }));
    await expect(chosen.transcribe!(new Uint8Array(), 'a.wav', { signal: AbortSignal.abort() })).rejects.toThrow('stopped');
  });
});

describe('languages', () => {
  it('reads regions and old codes', () => {
    expect(tinyAsrLanguage('te-IN')).toEqual({ code: 'te', base: 'te' });
    expect(tinyAsrLanguage('EN_us').code).toBe('en');
    expect(tinyAsrLanguage('nb').code).toBe('no');
    expect(tinyAsrLanguage('zh-TW').code).toBe('zh-Hant');
    expect(() => tinyAsrLanguage('xx')).toThrow(/It knows: am, ar/);
  });
});

describe('the transcript', () => {
  it('joins word parts, makes a cue per sentence and drops a stray closing quote', () => {
    const result = tinyAsrTranscript([
      { text: 'Well-', start: 0, end: 0.2 }, { text: 'made.', start: 0.2, end: 0.5, join: true },
      { text: 'Yes', start: 1, end: 1.2 }, { text: "sir.'", start: 1.2, end: 1.5 },
    ], 'en');
    expect(result.words.map(word => word.text)).toEqual(['Well-made.', 'Yes', 'sir.']);
    expect(result.words[0]).toMatchObject({ start: 0, end: 0.5 });
    expect(result.cues).toEqual([{ text: 'Well-made.', start: 0, end: 0.5 }, { text: 'Yes sir.', start: 1, end: 1.5 }]);
  });

  it('keeps a real quotation, and the units of a language without spaces', () => {
    expect(tinyAsrTranscript([{ text: "'Yes", start: 0, end: 1 }, { text: "sir.'", start: 1, end: 2 }], 'en').text).toBe("'Yes sir.'");
    const chinese = tinyAsrTranscript([{ text: '你', start: 0, end: 0.2 }, { text: '好。', start: 0.2, end: 0.4, join: true }], 'zh');
    expect(chinese.words).toHaveLength(2);
    expect(chinese.text).toBe('你好。');
  });
});

describe('downloads', () => {
  it('knows a file by its git id or its SHA-256', () => {
    const data = new TextEncoder().encode('hello\n');
    expect(matchesAsset(data, { path: 'a', blob: 'ce013625030ba8dba906f756967f9e9ca394464a' })).toBe(true);
    expect(matchesAsset(data, { path: 'a', sha256: createHash('sha256').update(data).digest('hex') })).toBe(true);
    expect(matchesAsset(data, { path: 'a', blob: 'x' })).toBe(false);
  });

  it('never keeps or runs a file that is not the expected one', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ove-tinyasr-test-'));
    vi.stubEnv('OVE_SPEECH_DIR', dir);
    vi.stubGlobal('fetch', async () => new Response('something else'));
    try {
      await expect(transcribeLocally(new Uint8Array([1]), { language: 'en' })).rejects.toThrow(/not the expected file/);
      expect(await readdir(dir)).toEqual([]);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});
