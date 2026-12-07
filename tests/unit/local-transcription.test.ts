import { EventEmitter } from 'node:events';
import { execFile } from 'node:child_process';
import { afterEach, expect, it, vi } from 'vitest';
import { localTranscriptionProvider } from '../../packages/cli/src/local-transcription';

vi.mock('node:child_process', () => ({ execFile: vi.fn() }));
afterEach(() => vi.unstubAllEnvs());

it('passes audio to the offline worker and returns its word timings', async () => {
  vi.stubEnv('OVE_LOCAL_WHISPER_MODEL', 'local-model');
  const audio = new Uint8Array([1, 2, 3]);
  const transcript = { text: 'Test', words: [{ text: 'Test', start: 0.1, end: 0.4 }], cues: [] };
  const stdin = Object.assign(new EventEmitter(), { end: vi.fn() });
  vi.mocked(execFile).mockImplementation((...args: any[]) => {
    const callback = args[3];
    queueMicrotask(() => callback(null, JSON.stringify(transcript), ''));
    return { stdin } as any;
  });
  const provider = localTranscriptionProvider();
  await expect(provider.transcribe!(audio, 'clip.m4a', { language: 'te' })).resolves.toEqual(transcript);
  const [command, args, options] = vi.mocked(execFile).mock.calls[0]!;
  expect(command).toBe('uv');
  expect(args).toContain('--offline');
  expect(args?.slice(-2)).toEqual(['local-model', 'te']);
  expect(options).toMatchObject({ env: { HF_HUB_OFFLINE: '1' } });
  expect(stdin.end).toHaveBeenCalledWith(audio);
});
