import { readFile } from 'node:fs/promises';
import { expect, it, vi } from 'vitest';
import { readEditTranscript } from '../../packages/cli/src/edit-transcript';

vi.mock('node:fs/promises', () => ({ readFile: vi.fn() }));

it('preserves supplied timings while replacing words', async () => {
  vi.mocked(readFile)
    .mockResolvedValueOnce('{"words":[{"text":"Reddy","start":1,"end":1.8}]}')
    .mockResolvedValueOnce('Ready');
  const transcript = await readEditTranscript('words.json', 'corrected.txt');
  expect(transcript.words).toEqual([{ text: 'Ready', start: 1, end: 1.8 }]);
});

it('rejects corrections that would shift existing word slots', async () => {
  vi.mocked(readFile)
    .mockResolvedValueOnce('{"words":[{"text":"Reddy","start":1,"end":1.8}]}')
    .mockResolvedValueOnce('Get ready');
  await expect(readEditTranscript('words.json', 'corrected.txt')).rejects.toThrow('must have 1 words');
});
