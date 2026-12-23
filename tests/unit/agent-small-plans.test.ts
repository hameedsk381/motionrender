// What a real run on a small plan did wrong (2026-12-23): half a file was sent back to be repaired, and a price nobody gave became a scene.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { endsEarly, inventedClaims, runVideoAgent, writeDirection, type AiProvider, type ChatMessage } from '@ove/ai';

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
