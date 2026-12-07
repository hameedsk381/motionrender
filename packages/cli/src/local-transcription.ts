import { execFile } from 'node:child_process';
import type { AiProvider } from '@ove/ai';

const transcribe = `
import io, json, sys
from faster_whisper import WhisperModel

model = WhisperModel(sys.argv[1], device="cpu", compute_type="int8", local_files_only=True)
segments, _ = model.transcribe(io.BytesIO(sys.stdin.buffer.read()),
    language=sys.argv[2] or None, word_timestamps=True, vad_filter=True)
words, cues = [], []
for segment in segments:
    cues.append({"text": segment.text.strip(), "start": segment.start, "end": segment.end})
    for word in segment.words or []:
        if word.word.strip():
            words.append({"text": word.word.strip(), "start": word.start, "end": word.end,
                          "confidence": word.probability})
print(json.dumps({"text": " ".join(cue["text"] for cue in cues), "words": words, "cues": cues}))
`;

export function localTranscriptionProvider(): AiProvider {
  const model = process.env.OVE_LOCAL_WHISPER_MODEL || 'large-v3-turbo';
  return {
    id: 'faster-whisper',
    model,
    baseUrl: '',
    async chat() { throw new Error('Local Whisper only supports transcription'); },
    transcribe(audio, _filename, options) {
      return new Promise((resolve, reject) => {
        const child = execFile('uv', [
          'run', '--offline', '--no-project', '--python', '3.11', '--with', 'faster-whisper==1.2.1',
          'python', '-c', transcribe, model, options?.language ?? '',
        ], {
          signal: options?.signal, windowsHide: true, maxBuffer: 16 * 1024 * 1024,
          env: { ...process.env, HF_HUB_OFFLINE: '1' },
        }, (error, stdout, stderr) => {
          if (error) {
            reject(new Error(`Local transcription failed. Check the uv and model setup in docs/ai.md. ${stderr.trim() || error.message}`));
            return;
          }
          try { resolve(JSON.parse(stdout)); } catch (error) { reject(error); }
        });
        child.stdin?.on('error', () => {});
        child.stdin?.end(audio);
      });
    },
  };
}
