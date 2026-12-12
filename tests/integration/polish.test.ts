import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AiProvider } from '@ove/ai';
import { makeVideo } from '../../packages/cli/src/make';
import { polishVideo } from '../../packages/cli/src/polish';

// `mr polish` on a real video: a title that runs off the frame is found by the real review, a scripted stand-in for the editing model fixes it, the real build checks the fix, and a scripted
// stand-in for the vision model is sent real rendered stills and approves them. Everything but the two models is the real thing.
let dir = '', file = '';
const video = (left: number) => `import { AbsoluteFill } from '@ove/react';
export const config = { id: 'p', width: 640, height: 360, fps: 30, durationInFrames: 60, background: '#0f172a' };
export default function V() {
  return <AbsoluteFill>
    <div style={{ position: 'absolute', left: ${left}, top: 120, fontFamily: 'Inter', fontWeight: 800, fontSize: 72, color: '#f1f5f9', whiteSpace: 'nowrap' }}>Launch day</div>
  </AbsoluteFill>;
}
`;
const sent: { task?: string; images: number; labels: string[] }[] = [];
const standIn = (fixed: string): AiProvider => ({
  id: 'stand-in', model: 'stand-in', baseUrl: '',
  async chat(messages, options) {
    if (options?.task === 'vision') {
      const content = messages[messages.length - 1]!.content as any[];
      const labels = String(content.find(part => part.type === 'text' && /Frames, in order: /.test(part.text)).text.split('Frames, in order: ')[1]).split(' ; ');
      sent.push({ task: options.task, images: content.filter(part => part.type === 'image_url').length, labels });
      return JSON.stringify({ frames: labels.map(label => ({ label, seen: 'the words Launch day in white on a dark blue ground' })), score: 9, problems: [], ready: true });
    }
    return '```tsx\n' + fixed + '```';
  },
});
beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'ove-polish-')); file = join(dir, 'video.tsx'); await writeFile(file, video(380)); }, 60_000);
afterAll(() => rm(dir, { recursive: true, force: true }));

describe('mr polish on a real video', () => {
  it('finds the problem, fixes it, checks the fix, then looks at real frames and approves', async () => {
    expect((await makeVideo({ file, allowCode: true, log: () => {} })).ok).toBe(false);   // the title runs off the right edge
    const progress: string[] = [];
    const result = await polishVideo(standIn(video(40)), file, { rounds: 3, critiqueProvider: standIn(video(40)), onProgress: message => progress.push(message) });
    expect(result.rounds[0]).toMatchObject({ kind: 'review', kept: true });
    expect(result).toMatchObject({ clean: true, approved: true, looked: true, score: 9 });
    expect(await readFile(file, 'utf8')).toContain('left: 40');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.images).toBe(sent[0]!.labels.length);                                 // every label came with a picture
    expect(sent[0]!.images).toBeGreaterThanOrEqual(3);
    expect(progress.join('\n')).toMatch(/asking for a fix/);
  }, 600_000);

  it('puts the file back when the model returns a fix that does not build', async () => {
    await writeFile(file, video(380));
    const result = await polishVideo(standIn('export default function V() { return <div>'), file, { rounds: 3, look: false });
    expect(result.clean).toBe(false);
    expect(result.rounds.every(round => !round.kept)).toBe(true);
    expect(await readFile(file, 'utf8')).toBe(video(380));
  }, 600_000);
});
