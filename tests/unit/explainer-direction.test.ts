import { describe, expect, it } from 'vitest';
import { directScenes, suitableVariants } from '../../packages/core/src/explainer-direction';
import { explainerSchema } from '../../packages/schema/src/explainer';

const steps = (n: number, detail = true) => ({ kind: 'steps', items: Array.from({ length: n }, (_, k) => ({ title: `Step ${k + 1}`, ...(detail ? { detail: 'A short detail' } : {}) })) });
const script = (topic: string, scenes: object[]) => explainerSchema.parse({ topic, scenes });

describe('explainer direction', () => {
  it('offers only the drawings that suit the content', () => {
    expect(suitableVariants(script('T', [steps(5, false)]).scenes[0]!)).toEqual(['list']);
    expect(suitableVariants(script('T', [steps(3)]).scenes[0]!)).toEqual(expect.arrayContaining(['ladder', 'cards']));
    expect(suitableVariants(script('T', [{ kind: 'stat', value: '1.46 billion', label: 'people' }]).scenes[0]!)).toEqual(['hero', 'stacked', 'bleed']);   // the figure is set large, its unit under it
  });

  it('offers the full-bleed drawings only where the content fits them', () => {
    const one = (scene: object) => suitableVariants(script('T', [scene]).scenes[0]!);
    expect(one({ kind: 'stat', value: '95%', label: 'of loads' })).toContain('bleed');
    expect(one({ kind: 'stat', value: '1.46 billion', label: 'people' })).toContain('bleed');   // the figure is fitted to the band, its unit under it
    expect(one({ kind: 'title', brand: 'TLS', lines: ['A', 'B', 'C'] })).toContain('bleed');
    expect(one({ kind: 'title', lines: ['How does the whole internet', 'MANAGE TO NAME EVERYTHING', 'at once?'] })).not.toContain('bleed');
    expect(one({ kind: 'compare', left: { title: 'HTTP', points: ['Readable'] }, right: { title: 'HTTPS', points: ['Private'] } })).toContain('halves');
    expect(one({ kind: 'quote', text: 'x'.repeat(130), source: 'S' })).toEqual(['pull']);
  });

  it('is deterministic, keeps a scene\'s own variant, and varies with the topic', () => {
    const scenes = [steps(3), { ...steps(3), variant: 'bento' }, { kind: 'quote', text: 'A short line.', source: 'Someone' }];
    const a = directScenes(script('How DNS works', scenes)), b = directScenes(script('How DNS works', scenes));
    expect(a).toEqual(b);
    expect((a[1] as any).variant).toBe('bento');
    const picks = new Set(['DNS', 'Caches', 'Load balancers', 'Queues', 'Indexes', 'Sharding', 'CDNs', 'TLS'].map(t => (directScenes(script(t, scenes))[0] as any).variant));
    expect(picks.size).toBeGreaterThan(1);
  });

  it('does not repeat a drawing for the next scene of the same kind', () => {
    const out = directScenes(script('Repeat', [steps(3), steps(3), steps(3)])).map(s => (s as any).variant);
    expect(out[0]).not.toBe(out[1]); expect(out[1]).not.toBe(out[2]);
  });

  it("draws a scene the look's way when that drawing suits it, and leaves a script's own choice alone", () => {
    const spec = script('T', [{ kind: 'title', lines: ['Short', 'URL'] }, { kind: 'stat', value: '1.46 billion', label: 'people' }, { kind: 'title', lines: ['Mine'], variant: 'centred' }]);
    const drawn = directScenes(spec, { title: 'bleed', stat: 'hero' }).map(scene => (scene as any).variant);
    expect(drawn).toEqual(['bleed', 'hero', 'centred']);
    // A ring is for a share of 100: a plain number does not suit it, so the look's wish gives way to a drawing that does.
    const ring = directScenes(script('T', [{ kind: 'stat', value: '40', label: 'x' }]), { stat: 'ring' })[0] as any;
    expect(['hero', 'stacked', 'bleed']).toContain(ring.variant);
  });
});
