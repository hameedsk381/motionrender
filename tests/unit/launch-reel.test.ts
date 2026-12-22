import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collectLaunchPack, launchBrief, launchReelTagline, type AiProvider, type ChatMessage } from '@ove/ai';
import { launchFilm, runLaunchReel, writeItYourself } from '../../packages/cli/src/launch-reel';

// A launch film is written for its product: what is collected is only what is true, there are no styles to pick from, and without a model the material is left with a brief.
let dir = '', image = '';
beforeAll(async () => {
  process.env.OVE_AI_CRITIQUE = '0';
  dir = await mkdtemp(join(tmpdir(), 'mr-launch-')); image = join(dir, 'dashboard.png');
  await writeFile(image, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
});
afterAll(async () => { delete process.env.OVE_AI_CRITIQUE; await rm(dir, { recursive: true, force: true }); });
const given = { name: 'NexusAI', brandColor: '#6366f1', tagline: 'Agents for software teams.', ctaText: 'Start free', voice: false } as const;

describe('the material for a launch film', () => {
  it('keeps the picture, the given copy and a brief, and claims nothing else', async () => {
    const pack = await collectLaunchPack({ ...given, urlOrImage: image, aspect: '1:1', outputDir: join(dir, 'pack') });
    expect(pack).toMatchObject({ name: 'NexusAI', brandColor: '#6366f1', cta: 'Start free', screenshot: 'assets/screenshot.png', width: 1080, height: 1080, durationSeconds: 15, excerpts: [] });
    expect((await stat(join(pack.projectDir, pack.screenshot!))).size).toBeGreaterThan(0);
    const kept = JSON.parse(await readFile(join(pack.projectDir, 'launch.json'), 'utf8'));
    expect(kept.brief).toContain('Agents for software teams.'); expect(kept.brief).toContain('./assets/screenshot.png'); expect(kept.brief).toMatch(/no invented features/);
    expect(JSON.stringify(kept)).not.toContain(dir.replace(/\\/g, '\\\\'));   // the project can move: no path of this machine in it
  });

  it('has no made-up picture when the page cannot be captured', async () => {
    const pack = await collectLaunchPack({ ...given, urlOrImage: 'https://launch-reel-test.invalid', outputDir: join(dir, 'offline') });   // .invalid never resolves (RFC 6761)
    expect(pack.screenshot).toBeUndefined(); expect(await readdir(pack.projectDir)).toEqual(['launch.json']);
    expect(launchBrief(pack)).toMatch(/no picture of the product: do not draw a made-up interface/);
  }, 60_000);

  it('selects a complete website sentence or leaves a long description out', () => {
    const long = 'A ministry for students and young adults from parishes and communities across Andhra Pradesh and Telangana.';
    expect(launchReelTagline(long)).toBe('');
    expect(launchReelTagline(`A ministry for young adults. ${long}`)).toBe('A ministry for young adults.');
  });
});

describe('the launch film', () => {
  it('is written by the model around the material', async () => {
    const seen: ChatMessage[][] = [];
    const code = "```tsx\nimport { AbsoluteFill, Img, useCurrentFrame } from 'motionrender/react';\nexport const config = { id: 'nexus', name: 'NexusAI', width: 1080, height: 1920, fps: 30, durationInFrames: 60, background: '#12110f', assets: [{ id: 'product', type: 'image', src: './assets/screenshot.png' }] };\nexport default function Film() { const f = useCurrentFrame(); return <AbsoluteFill><Img src=\"product\" style={{ position: 'absolute', left: 90 + f * 6, top: 300, width: 600, height: 400 }} /><div style={{ position: 'absolute', left: 90, top: 900 + f, fontSize: 120, lineHeight: 1.2, color: '#f4f3f0' }}>NexusAI</div></AbsoluteFill>; }\n```";
    const model: AiProvider = { id: 'fake', model: 'm', baseUrl: 'fake://', chat: async messages => { seen.push(messages); return code; } };
    const result = await launchFilm({ ...given, urlOrImage: image, durationSeconds: 2, outputDir: join(dir, 'film') }, () => model);
    expect(result.video).toBe(join(dir, 'film', 'video.tsx'));
    expect(await readFile(result.video!, 'utf8')).toContain('export default function Film');
    expect(JSON.stringify(seen)).toContain('Agents for software teams.');
    expect(await readdir(join(dir, 'film'))).not.toContain('composition.json');
  }, 120_000);

  it('without a model leaves the material and says how to go on', async () => {
    const result = await launchFilm({ ...given, urlOrImage: image, outputDir: join(dir, 'no-model') }, () => { throw new Error('GROQ_API_KEY is not set'); });
    expect(result.video).toBeUndefined(); expect(result.reason).toBe('GROQ_API_KEY is not set');
    expect(writeItYourself(result.pack)).toContain('Write video.tsx there from that brief');
  });

  it('refuses the old styles with the reason', async () => {
    await expect(runLaunchReel(['launch-reel', image, '--style', 'neon'])).rejects.toThrow(/styles .* were removed in 0\.15/);
    await expect(runLaunchReel(['launch-reel', image, '--engine', 'json'])).rejects.toThrow(/removed/);
  });
});
