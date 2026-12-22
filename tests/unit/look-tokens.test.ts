import { describe, expect, it } from 'vitest';
import { explainerLookDefs, explainerLooks, lookTokens } from '@ove/schema';
import { contrast } from '@ove/schema/palette';

describe('designed looks', () => {
  it('carry the look whole: its colours, type, texture and motion', () => {
    const def = explainerLookDefs.swiss;
    expect(lookTokens('swiss')).toMatchObject({ bg: def.colors.bg, accent: def.colors.accent, fontDisplay: 'Archivo', fontBody: 'Inter', texture: 'grid', radius: 4, headWeight: 900, layout: 'editorial' });
    expect(lookTokens('sunset').headWeight).toBe(600);
  });

  it('keep text readable and the accent visible on every ground', () => {
    for (const id of explainerLooks) {
      const v = lookTokens(id) as unknown as Record<string, string>;
      expect(contrast(v.text!, v.bg!), `${id} text`).toBeGreaterThanOrEqual(7);
      expect(contrast(v.muted!, v.bg!), `${id} muted`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(v.accent!, v.bg!), `${id} accent`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
