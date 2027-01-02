import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { makeReport, makeVideo } from '../../packages/cli/src/make';

// brief.md beside a video: what was asked for, read from the frames the film really draws.
let dir = '';
const brief = (text: string) => writeFile(join(dir, 'brief.md'), `# Cafe\n\n## Must have\n${text}\n`);
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ove-brief-'));
  // The offer is on screen for 8 frames, between two of the frames a review looks at (every 15th); the address is a long line; the price is drawn letter by letter.
  await writeFile(join(dir, 'video.tsx'), `import { AbsoluteFill, useCurrentFrame } from '@ove/react';
export const config = { id: 'b', width: 360, height: 640, fps: 30, durationInFrames: 60, background: '#102030', props: { name: 'Asha', price: '₹49' } };
export default function V({ name, price }: any) { const frame = useCurrentFrame();
  return <AbsoluteFill style={{ color: 'white', fontSize: 24, padding: 40 }}><div>{name === 'Gone' ? 'Hello' : name + ' Tea'}</div><div>{[...price].map((c: string, i: number) => <span key={i}>{c}</span>)}</div>
    {frame > 31 && frame < 40 && <div>Two for one</div>}<div style={{ opacity: 0.05 }}>Small print</div><div>Shop 12, the long lane behind the old bus stand, next to the clock tower, Guntur</div></AbsoluteFill>; }
`);
}, 60_000);
afterAll(() => rm(dir, { recursive: true, force: true }));

describe('a video with a brief.md', () => {
  it('passes what the film shows, however it is drawn, and lists what it cannot check', async () => {
    await brief('- 360x640\n- 2 seconds\n- "{{name}} Tea"\n- "{{price}}"\n- "two for one"\n- "clock tower, Guntur"\n- no "free"\n- steam rises from the cup');
    const result = await makeVideo({ file: join(dir, 'video.tsx') });
    expect(result.review!.errors.filter(issue => issue.code === 'brief')).toEqual([]);
    expect(result.brief!.met).toHaveLength(7); expect(makeReport(result)).toMatch(/Brief: 7 of 7 checked lines met\n {2}Not checked, look for yourself:\n {2}- steam rises from the cup/);
  }, 120_000);

  it('makes an error of each thing that is missing', async () => {
    await brief('- 1080x1920\n- 12 seconds\n- "₹4"\n- "Small print"\n- no "{{name}}"');
    const result = await makeVideo({ file: join(dir, 'video.tsx') });
    expect(result.ok).toBe(false); expect(result.review!.errors.filter(issue => issue.code === 'brief')).toHaveLength(5); expect(result.next.join()).toMatch(/not the brief/);
    await brief('- "{{nmae}}"'); const typo = await makeVideo({ file: join(dir, 'video.tsx') }); expect(typo.ok).toBe(false); expect(typo.problems.join()).toMatch(/nmae/);
  }, 120_000);

  it('checks each row of a batch with its own values, and leaves out only the one that fails', async () => {
    await brief('- "{{name}}"\n- "{{price}}"');
    await writeFile(join(dir, 'rows.json'), JSON.stringify([{ name: 'Ravi', price: '₹99' }, { name: 'Gone' }, { name: 'Meena' }]));
    const run = spawnSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'packages/cli/src/index.ts', 'render', join(dir, 'video.tsx'), '--batch', join(dir, 'rows.json'), '--output', join(dir, '{{name}}.mp4')], { encoding: 'utf8', cwd: join(__dirname, '..', '..') });
    expect(run.status).toBe(1); expect(run.stderr + run.stdout).toMatch(/1 of 3 videos do not meet brief\.md[\s\S]*Row 2[\s\S]*"Gone" is in the brief/);
    expect(['Ravi', 'Gone', 'Meena'].map(name => existsSync(join(dir, `${name}.mp4`)))).toEqual([true, false, true]);
  }, 200_000);
});
