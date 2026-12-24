// What a real run on a small plan did wrong (2026-12-23): half a file was sent back to be repaired, and a price nobody gave became a scene.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { codeSlips, endsEarly, withModelRotation, inventedClaims, runVideoAgent, writeDirection, type AiProvider, type ChatMessage } from '@ove/ai';

const fake = (replies: string[]) => {
  const seen: ChatMessage[][] = [];
  const provider: AiProvider = { id: 'fake', model: 'm', baseUrl: '', chat: async messages => { seen.push(messages.map(message => ({ ...message }))); return replies[Math.min(seen.length, replies.length) - 1]!; } };
  return { seen, provider };
};
const direction = (idea: string) => JSON.stringify({ concept: 'A bean becomes a cup', art: 'Paper', structure: [{ name: 'Reveal', seconds: 15, idea }], avoid: [] });
const brief = 'A 15 second launch film for a coffee subscription';

describe('an answer that was cut off', () => {
  it('is told apart from a finished one', () => {
    expect(endsEarly('```tsx\nconst a = 1;')).toBe(true);
    expect(endsEarly('```tsx\nconst a = 1;\n```')).toBe(false);
    expect(endsEarly('const a = 1;')).toBe(false);
  });

  it('is asked for again, shorter, without sending the half back', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ove-cut-'));
    try {
      const half = `\`\`\`tsx\nexport default function Film() {\n${'  // HALF\n'.repeat(400)}`, whole = '```tsx\nexport default function Film() { return null; }\n```';
      const { seen, provider } = fake([half, whole]); let builds = 0;
      const result = await runVideoAgent(provider, { brief, dir, direction: false, polishRounds: 0 }, async () => { if (!builds++) throw new Error('Expected identifier but found end of file'); });
      expect(result.attempts).toBe(2);
      const retry = JSON.stringify(seen[1]);
      expect(retry).toMatch(/cut off after \d+ lines/);
      expect(retry).not.toContain('HALF');
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});

describe('figures nobody gave', () => {
  it('finds prices, discounts and customer counts, and leaves given and descriptive numbers alone', () => {
    expect(inventedClaims('The card shows “$19.99 / mo”, 20% off, loved by 10,000 customers', brief)).toEqual(['$19.99', '20% off', '10,000 customers']);
    expect(inventedClaims('The price, $19.99, lands', 'Coffee for $19.99 a month')).toEqual([]);
    expect(inventedClaims('A 250 g bag is 18 mornings; the bean fills 60% of the frame in 3 seconds', brief)).toEqual([]);
  });

  it('sends a direction with a made-up price back, then takes the price out if it stays', async () => {
    const priced = direction('The card flips, showing $19.99 / mo');
    const fixed = fake([priced, direction('The card flips, showing the name')]);
    const first = await writeDirection(fixed.provider, { brief, width: 1920, height: 1080, fps: 30, durationSeconds: 15 });
    expect(JSON.stringify(fixed.seen[1])).toContain('$19.99');
    expect(first.direction!.structure[0]!.idea).toBe('The card flips, showing the name');
    const stubborn = await writeDirection(fake([priced]).provider, { brief, width: 1920, height: 1080, fps: 30, durationSeconds: 15 });
    expect(stubborn.direction!.structure[0]!.idea).not.toContain('19.99');
    const given = await writeDirection(fake([priced]).provider, { brief, known: 'It costs $19.99', width: 1920, height: 1080, fps: 30, durationSeconds: 15 });
    expect(given.direction!.structure[0]!.idea).toContain('$19.99');
  });
});

// A second real run (2026-12-24): twelve sounds at once, an offer nobody made, and small drawings on an empty ground that nobody told the model about.
describe('mistakes that build without a word', () => {
  it('names a sound cue timed with a prop that does not exist', () => {
    expect(codeSlips('<Audio key={i} src={s.src} frame={s.frame} volume={0.5} />', brief)).toMatch(/no "frame" prop.*Sequence from/);
    expect(codeSlips('<Sequence from={48} durationInFrames={30}><Audio src="sfx:thump" volume={0.6} /></Sequence>', brief)).toBeUndefined();
  });

  it('finds offers without a number, and leaves the ones the brief makes', () => {
    expect(codeSlips("const words = \"first cup's on us\";", brief)).toContain('on us');
    expect(inventedClaims('Cancel anytime, free delivery', brief)).toEqual(['Cancel anytime', 'free delivery']);
    expect(inventedClaims('Free delivery', 'Coffee with free delivery')).toEqual([]);
    expect(inventedClaims('The light falls on us and the free hand pours', brief)).toEqual([]);
  });

  it('sends the review\'s advice back for a rewrite even when no critic can look', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ove-advice-'));
    try {
      const { seen, provider } = fake(['```tsx\n// small\n```', '```tsx\n// large\n```']); let checks = 0;
      const blind: AiProvider = { ...provider, chat: async () => { throw new Error('down'); } };
      const result = await runVideoAgent(provider, { brief, dir, direction: false, critiqueProvider: blind, critiqueFrames: async () => [{ label: '1', png: Buffer.from('x') }],
        visualCheck: async () => ({ passed: true, report: '', ...(checks++ ? {} : { advice: ['The picture fills only about 34% of the usable height'] }) }) }, async (_source, output) => {
        const { writeFile } = await import('node:fs/promises');
        await writeFile(output, JSON.stringify({ version: '1.0', id: 'v', name: 'v', width: 64, height: 36, fps: 30, durationFrames: 30, scenes: [{ id: 's', name: 's', startFrame: 0, durationFrames: 30, layers: [] }] }));
      });
      expect(JSON.stringify(seen[1])).toContain('fills only about 34%');
      expect(result.code).toContain('large'); expect(result.polished).toBe(1);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it('keeps the finished film when the rewrite cannot be asked for', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ove-keep-'));
    try {
      let calls = 0; const provider: AiProvider = { id: 'fake', model: 'm', baseUrl: '', chat: async () => { if (calls++) throw new Error('Request too large'); return '```tsx\n// first\n```'; } };
      const result = await runVideoAgent(provider, { brief, dir, direction: false, critiqueFrames: async () => [{ label: '1', png: Buffer.from('x') }], critiqueProvider: { ...provider, chat: async () => { throw new Error('down'); } },
        visualCheck: async () => ({ passed: true, report: '', advice: ['Too small'] }) }, async (_source, output) => {
        const { writeFile } = await import('node:fs/promises');
        await writeFile(output, JSON.stringify({ version: '1.0', id: 'v', name: 'v', width: 64, height: 36, fps: 30, durationFrames: 30, scenes: [{ id: 's', name: 's', startFrame: 0, durationFrames: 30, layers: [] }] }));
      });
      expect(result.code).toContain('first'); expect(result.polished).toBeUndefined();
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it('asks the next model when one answers with nothing', async () => {
    const asked: unknown[] = []; const primary: AiProvider = { id: 'groq', model: 'a', baseUrl: '', chat: async (_messages, options) => { asked.push(options?.model); if (options?.model === 'a') throw new Error('groq via Vercel AI SDK returned no text'); return 'yes'; } };
    expect(await withModelRotation(primary, ['a', 'b'], { sleep: async () => {} }).chat([{ role: 'user', content: 'x' }])).toBe('yes');
    expect(asked).toEqual(['a', 'b']);
  });

  it('is told of the 3D models in the project, and of none when there are none', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ove-glb-'));
    try {
      const { mkdir, writeFile } = await import('node:fs/promises'); const ask = async (folder: string) => { const { seen, provider } = fake(['```tsx\n// film\n```']); await runVideoAgent(provider, { brief, dir: folder, direction: false, polishRounds: 0 }, async () => {}); return String(seen[0]![0]!.content); };
      await mkdir(join(dir, 'with', 'assets'), { recursive: true }); await writeFile(join(dir, 'with', 'assets', 'pot.glb'), 'x'); await writeFile(join(dir, 'with', 'assets', 'notes.txt'), 'x');
      const told = await ask(join(dir, 'with')); expect(told).toContain('<Model src="assets/pot.glb"'); expect(told).not.toContain('notes.txt');
      expect(await ask(join(dir, 'without'))).not.toContain('<Model');
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});
