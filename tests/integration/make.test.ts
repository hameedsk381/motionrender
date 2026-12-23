import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeVideo, makeReport } from '../../packages/cli/src/make';

// The one-call loop end to end on a real browser and FFmpeg: a video.tsx becomes a contact sheet of the whole video and, when asked, a
// quick draft that is smaller than the video itself.
let dir = '';
beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'ove-make-')); });
afterAll(() => rm(dir, { recursive: true, force: true }));

const source = `import { AbsoluteFill, Sequence, interpolate, useCurrentFrame } from 'motionrender/react';
export const config = { id: 'caches', name: 'Caches', width: 1080, height: 1920, fps: 30, durationInFrames: 60, background: '#f4efe2' };
const Line = ({ text }: { text: string }) => { const f = useCurrentFrame(); return <div style={{ position: 'absolute', left: 90, top: interpolate(f, [0, 29], [700, 780]), color: '#15110c', fontFamily: 'Inter', fontWeight: 800, fontSize: 110, lineHeight: 1.3 }}>{text}</div>; };
export default function Video() { return <AbsoluteFill><Sequence name="One" from={0} durationInFrames={30}><Line text="A cache" /></Sequence><Sequence name="Two" from={30} durationInFrames={30}><Line text="is a copy" /></Sequence></AbsoluteFill>; }
`;

describe('make, end to end', () => {
  it('builds, reviews and draws one contact sheet without rendering when no render is asked for', async () => {
    const file = join(dir, 'video.tsx');
    await writeFile(file, source);
    const result = await makeVideo({ file });
    expect(result.ok).toBe(true);
    expect(result.summary).toMatchObject({ width: 1080, height: 1920 });
    expect((await stat(result.review!.sheet)).size).toBeGreaterThan(10_000);
    expect(result.video).toBeUndefined();
    expect(makeReport(result)).toMatch(/Contact sheet of the whole video[\s\S]*render "draft"/);
  }, 180_000);

  it('renders a quick draft at half size when asked, and keeps the final for later', async () => {
    const file = join(dir, 'video.tsx');
    const result = await makeVideo({ file, render: 'draft' });
    expect(result.ok).toBe(true);
    expect(result.video).toMatchObject({ draft: true });
    expect(result.video!.output.endsWith('draft.mp4')).toBe(true);
    expect((await stat(result.video!.output)).size).toBeGreaterThan(1_000);
    expect(await readFile(file, 'utf8')).toBe(source);   // the file is untouched: only the draft is smaller
    expect(result.summary!.width).toBe(1080);
    expect(makeReport(result)).toMatch(/Draft video:/);
  }, 240_000);
});
