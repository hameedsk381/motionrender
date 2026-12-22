import { describe, expect, it } from 'vitest';
import { buildRegistry, describeCapabilities, movesGlossary, registryVersion } from '@ove/ai';

// The capability registry: pure metadata assembled from the built-in effects, moves, sounds and React kit, which
// the planner looks up by kind and id.

describe('buildRegistry', () => {
  const registry = buildRegistry();

  it('keeps the built-in kinds apart, and has no ready-made blocks', () => {
    expect(registry.counts().sound).toBe(13);
    expect(registry.find('component', 'GlassCard')).toBeDefined();
    expect(registry.find('effect', 'GlassCard')).toBeUndefined();
    expect(Object.keys(registry.counts())).not.toContain('block');
    expect(registry.version).toBe(registryVersion);
  });

  it('lists built-in sounds and transitions with their stable ids', () => {
    expect(registry.find('sound', 'sfx:ding')!.paths).toEqual(['json', 'react']);
    expect(registry.find('effect', 'transition-slide')).toBeDefined();
    expect(registry.find('effect', 'transition-fade')!.params.map(p => p.name)).toContain('durationFrames');
  });

  it('registers the named motion moves with a recipe each', () => {
    expect(registry.counts().move).toBeGreaterThanOrEqual(12);
    const kenBurns = registry.find('move', 'ken-burns')!;
    expect(kenBurns.paths).toEqual(['json']);
    expect(kenBurns.example).toContain('"camera"');
    expect(registry.find('move', 'count-up')!.paths).toEqual(['react']);
    // Every move carries the two things consumers need: a prompt glossary hint and a valid-JSON example.
    for (const move of registry.select('move')) {
      expect(move.example, `${move.id} example`).toBeTruthy();
      expect((move as any).hint, `${move.id} hint`).toBeTruthy();
    }
  });

  it('describes the moves to the planner under their own heading', () => {
    const text = describeCapabilities(registry, { width: 1080, height: 1080 });
    expect(text).toContain('Motion moves:');
    expect(text).toContain('  - ken-burns: ');
    expect(movesGlossary).toContain('ken-burns (');
    expect(movesGlossary).toContain('word-cascade (');
  });
});

describe('describeCapabilities', () => {
  const registry = buildRegistry();

  it('explains the React kit as reference when react is not allowed', () => {
    const text = describeCapabilities(registry, { width: 1080, height: 1080 });
    expect(text).toContain('React components:');
    expect(text).toContain('this host will not write React code');
    expect(describeCapabilities(registry, { width: 1080, height: 1080, allowReact: true })).not.toContain('this host will not write React code');
  });
});
