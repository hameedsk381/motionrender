import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { draftSettings, makeReport, makeVideo } from '../../packages/cli/src/make';
import { oldFileKind } from '../../packages/cli/src/convert';

// `mr make` is the one-call loop for agents. The pieces that need no browser: saying what an old kind of file is and what to do instead, and the shape of the report an agent reads.
let dir = '';
beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'ove-make-')); });
afterAll(() => rm(dir, { recursive: true, force: true }));

describe('make', () => {
  it('tells the old kinds of file apart', () => {
    expect(oldFileKind({ version: '1.0', scenes: [{ id: 's1', layers: [] }] })).toBe('composition');
    expect(oldFileKind({ topic: 'CACHES', scenes: [{ kind: 'title' }] })).toBe('explainer');
    expect(oldFileKind({ version: '1.0', scenes: [{ kind: 'title' }, { kind: 'closing' }] })).toBe('explainer');
    expect(oldFileKind({ kind: 'video-plan', id: 'launch', beats: [] })).toBe('video-plan');
    expect(oldFileKind({ name: 'something else' })).toBeUndefined();
  });

  it.each([['explainer.json', JSON.stringify({ topic: 'X', scenes: [{ kind: 'title' }] })], ['video.plan.json', JSON.stringify({ kind: 'video-plan', beats: [] })], ['video.md', '# Hook']])('refuses %s, saying it was removed and what to do instead', async (name, content) => {
    const file = join(dir, name);
    await writeFile(file, content);
    const result = await makeVideo({ file, render: 'draft' });
    expect(result.ok).toBe(false);
    expect(result.problems[0]).toMatch(/removed in 0\.15[\s\S]*mr agent[\s\S]*motionrender@0\.14\.1/);
    expect(result.video).toBeUndefined();
    expect(makeReport(result)).toMatch(/Could not build the video:/);
  });

  it('refuses a composition.json and says how to convert it (a video is a video.tsx, which is built and run as written)', async () => {
    const file = join(dir, 'code.json');
    await writeFile(file, JSON.stringify({ version: '1.0', id: 'c', name: 'C', width: 100, height: 100, fps: 30, durationFrames: 30,
      scenes: [{ id: 's', name: 'S', startFrame: 0, durationFrames: 30, layers: [{ id: 'r', type: 'react', src: 'video.bundle.js', width: 100, height: 100, durationInFrames: 30 }] }] }));
    const result = await makeVideo({ file });
    expect(result.ok).toBe(false);
    expect(result.problems[0]).toMatch(/mr convert/);
  });

  it('makes the draft much cheaper than the final render', () => {
    expect(draftSettings).toMatchObject({ scale: 0.5, preset: 'ultrafast', motionBlur: false });
    expect(draftSettings.crf).toBeGreaterThan(28);
  });

  it('writes a short report: what was built, what is wrong, where the files are, what to do next', () => {
    const text = makeReport({
      ok: false, kind: 'source', problems: [], composition: '/p/video.tsx', summary: { scenes: 5, seconds: 31.2, width: 1080, height: 1920, fps: 30 },
      review: { sheet: '/p/review.png', sheetFrames: [0, 30], errors: [{ severity: 'error', code: 'off-frame', message: 'text runs off the frame', frame: 120, layer: 'title' } as any], warnings: [], notes: [], repairs: [] },
      notes: [], timings: { build: 1.2, review: 14 }, next: ['Fix the review errors (see "errors"), then run make again.'],
    });
    expect(text).toContain('Built, with errors: /p/video.tsx (5 scenes, 31.2 s, 1080x1920)');
    expect(text).toContain('1 error, 0 warnings, 0 notes. Contact sheet of the whole video: /p/review.png');
    expect(text).toContain('ERROR frame 120: text runs off the frame [title]');
    expect(text).toContain('Time: build 1.2 s, review 14 s');
  });
});
