import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { composeBlockProject, type AiProvider } from '@ove/ai';
import { makeVideo } from '../../packages/cli/src/make';
import { blockCatalog } from '../../packages/cli/src/blocks';
import { writeBlockProject } from '../../packages/cli/src/block-project';
import { buildVideoSource } from '../../packages/cli/src/build';

// The composer end to end, with only the model scripted: a brief becomes a block project, which is written, built and reviewed like any video. The catalog is the real one, so a block or a prop the
// model invents is sent back before anything is written.
let dir = '';
const answer = { theme: 'paper', scenes: [
  { block: 'title-hero', props: { headline: 'Fresh roasted, every Sunday', kicker: 'KETTLE & CO' } },
  { block: 'big-stat', props: { value: '48 h', label: 'from roaster to your door' }, frames: 75 },
  { block: 'cta-end', props: { headline: 'First bag free' } },
], overlays: [{ block: 'badge', props: { label: 'NEW' }, at: 20, frames: 60 }] };
const standIn = (replies: string[]): AiProvider => { let at = 0; return { id: 'stand-in', model: 'stand-in', baseUrl: '', async chat() { return replies[Math.min(at++, replies.length - 1)]!; } }; };
beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'ove-blockcompose-')); }, 60_000);
afterAll(() => rm(dir, { recursive: true, force: true }));

describe('a brief becomes a block project', () => {
  it('is composed from the catalog, written, built and passes the review, with its scenes named', async () => {
    const made = await composeBlockProject(standIn([JSON.stringify({ theme: 'paper', scenes: [{ block: 'invented-block' }] }), JSON.stringify(answer)]), { brief: 'A short launch reel for Kettle & Co, a coffee subscription', durationSeconds: 8, catalog: blockCatalog() });
    expect(made.attempts).toBe(2);                       // the invented block was sent back, then the corrected answer held
    await writeBlockProject(dir, made.project, { width: 1080, height: 1920, fps: 30, skill: false });
    const props = JSON.parse(await readFile(join(dir, 'props.json'), 'utf8'));
    expect(props.blocks).toMatchObject({ theme: 'paper', config: { width: 1080, height: 1920 }, scenes: [{ block: 'title-hero' }, { block: 'big-stat', frames: 75 }, { block: 'cta-end' }], overlays: [{ block: 'badge', at: 20 }] });
    const built = await buildVideoSource(join(dir, 'video.tsx'));
    expect(built.manifest.markers.map(marker => marker.label)).toEqual(['title-hero-1', 'big-stat-2', 'cta-end-3']);
    const checked = await makeVideo({ file: join(dir, 'video.tsx'), allowCode: true, log: () => {} });
    expect(checked.ok, [...checked.problems, ...(checked.review?.errors ?? []).map(issue => issue.message)].join('\n')).toBe(true);
  }, 600_000);

  it('writes nothing for a project the catalog does not allow', async () => {
    await expect(writeBlockProject(join(dir, 'bad'), { theme: 'paper', scenes: [{ block: 'no-such-block' }] }, { skill: false })).rejects.toThrow(/No block "no-such-block"/);
    await expect(readFile(join(dir, 'bad', 'video.tsx'), 'utf8')).rejects.toThrow();
    await expect(writeBlockProject(join(dir, 'bad2'), { theme: 'nope', scenes: [{ block: 'big-stat' }] }, { skill: false })).rejects.toThrow(/No theme "nope"/);
  }, 120_000);
});
