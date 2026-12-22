import { describe, expect, it } from 'vitest';
import catalog from '@ove/blocks/catalog';
import { composeBlockProject, composable, validateBlockProject, type AiProvider, type BlockCatalogEntry } from '@ove/ai';

// The composer that writes a video from ready-made blocks: the model chooses and fills in, the catalog decides what is allowed.
const blocks = catalog as unknown as BlockCatalogEntry[];
const good = { theme: 'ink', scenes: [{ block: 'title-hero', props: { headline: 'Fresh roasted' } }, { block: 'big-stat', props: { value: '48 h', label: 'from roaster to door' }, frames: 75 }, { block: 'cta-end' }] };
const scripted = (replies: string[]) => { const seen: string[] = []; let at = 0; const provider: AiProvider = { id: 'stand-in', model: 'stand-in', baseUrl: '', async chat(messages) { seen.push(String(messages[messages.length - 1]!.content)); return replies[Math.min(at++, replies.length - 1)]!; } }; return { provider, seen }; };

describe('validateBlockProject', () => {
  it('accepts a project that fits the catalog, and keeps only what the model gave', () => {
    const checked = validateBlockProject(good, blocks);
    expect(checked.problems).toEqual([]);
    expect(checked.project).toMatchObject({ theme: 'ink', scenes: [{ block: 'title-hero' }, { block: 'big-stat', frames: 75 }, { block: 'cta-end' }] });
  });

  it('lists every problem with where it is', () => {
    const { problems } = validateBlockProject({ theme: 'neon-navy', scenes: [{ block: 'no-such' }, { block: 'badge', props: { label: 'x' } }, { block: 'big-stat', props: { nope: 1, value: 5 } }], overlays: [{ block: 'big-stat', at: 10 }, { block: 'badge', at: -1 }] }, blocks);
    expect(problems.join('\n')).toMatch(/theme: "neon-navy" is not a look/);
    expect(problems.join('\n')).toMatch(/scenes\[0\]: no block "no-such"/);
    expect(problems.join('\n')).toMatch(/scenes\[1\]: badge is an overlay block/);
    expect(problems.join('\n')).toMatch(/scenes\[2\]\.props\.nope: big-stat has no prop "nope"\. Its props: value, label, variant/);
    expect(problems.join('\n')).toMatch(/scenes\[2\]\.props\.value: must be text/);
    expect(problems.join('\n')).toMatch(/overlays\[0\]: big-stat is a scene block/);
    expect(problems.join('\n')).toMatch(/overlays\[1\]\.at: must be the frame/);
  });

  it('checks the length against the target, and that an overlay appears while the video plays', () => {
    const long = { theme: 'ink', scenes: Array.from({ length: 8 }, () => ({ block: 'big-stat' })) };
    expect(validateBlockProject(long, blocks, { frames: 300 }).problems.join('')).toMatch(/scenes add up to 720 frames; the video should be about 300/);
    expect(validateBlockProject({ ...good, overlays: [{ block: 'badge', at: 5000 }] }, blocks).problems.join('')).toMatch(/after the video ends/);
    expect(validateBlockProject(good, blocks, { frames: 300 }).problems).toEqual([]);   // 90 + 75 + the call to action: close enough
  });

  it('is only offered the blocks that stand on their own', () => {
    const offered = composable(blocks).map(block => block.id);
    expect(offered).toContain('big-stat');
    expect(offered.some(id => id.startsWith('fx-'))).toBe(false);
  });
});

describe('composeBlockProject', () => {
  it('sends the model its problems, all at once, and takes the corrected answer', async () => {
    const { provider, seen } = scripted([JSON.stringify({ theme: 'ink', scenes: [{ block: 'no-such' }, { block: 'big-stat', props: { nope: 1 } }] }), JSON.stringify(good)]);
    const made = await composeBlockProject(provider, { brief: 'A launch reel for a coffee subscription', durationSeconds: 10, catalog: blocks });
    expect(made.attempts).toBe(2);
    expect(made.project.scenes.map(scene => scene.block)).toEqual(['title-hero', 'big-stat', 'cta-end']);
    expect(seen[1]).toMatch(/no block "no-such"[\s\S]*has no prop "nope"/);
  });

  it('asks again when the reply is not JSON, and gives up with the last problems', async () => {
    const { provider } = scripted(['here you go! a lovely video', 'still not json']);
    await expect(composeBlockProject(provider, { brief: 'x', catalog: blocks, maxAttempts: 2 })).rejects.toThrow(/did not produce a block project that fits the catalog after 2 attempts/);
    const bad = scripted([JSON.stringify({ theme: 'ink', scenes: [{ block: 'nope' }] })]);
    await expect(composeBlockProject(bad.provider, { brief: 'x', catalog: blocks, maxAttempts: 2 })).rejects.toThrow(/no block "nope"/);
  });

  it('tells the model the catalog, the looks, the target length and the script it must follow', async () => {
    const { provider } = scripted([JSON.stringify(good)]);
    const seenSystem: string[] = [];
    const spy: AiProvider = { ...provider, async chat(messages, options) { seenSystem.push(String(messages[0]!.content) + '\n' + String(messages[1]!.content)); return provider.chat(messages, options); } };
    await composeBlockProject(spy, { brief: 'Coffee', durationSeconds: 12, fps: 30, catalog: blocks, language: 'Telugu', content: { beats: [{ name: 'Hook', seconds: 4, onScreen: 'Stale coffee is a choice.' }] } as never });
    expect(seenSystem[0]).toMatch(/about 360 frames \(12\.0 s at 30 fps\)/);
    expect(seenSystem[0]).toMatch(/- big-stat \[scene, \d+ frames\]/);
    expect(seenSystem[0]).toMatch(/neon/);
    expect(seenSystem[0]).toMatch(/Write all copy in Telugu/);
    expect(seenSystem[0]).toMatch(/Stale coffee is a choice\./);
    expect(seenSystem[0]).not.toMatch(/- fx-/);
  });
});
