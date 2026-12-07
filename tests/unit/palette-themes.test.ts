import { describe, expect, it } from 'vitest';
import { applyTheme, listThemes, lookThemes } from '../../packages/cli/src/blocks';
import { explainerLookDefs, explainerLooks } from '@ove/schema';
import { contrast } from '@ove/schema/palette';

// The designed looks are the block themes too, so a JSON video built from blocks and an explainer share one set of designs.
describe('look themes', () => {
  it('offers every designed look, and keeps the hand-made themes no look replaces', async () => {
    const ids = (await listThemes()).map(theme => theme.id);
    expect(ids).toEqual(['espresso', 'midnight', 'signal', ...explainerLooks]);
  });

  it('carries the look whole: its colours, type, texture and motion', () => {
    const swiss = lookThemes().find(t => t.id === 'swiss')!.variables;
    const def = explainerLookDefs.swiss;
    expect(swiss).toMatchObject({ bg: def.colors.bg, accent: def.colors.accent, fontDisplay: 'Archivo', fontBody: 'Inter', texture: 'grid', radius: 4, headWeight: 900, layout: 'editorial' });
    expect(lookThemes().find(t => t.id === 'sunset')!.variables.headWeight).toBe(600);
  });

  it('keeps text readable and the accent visible on every ground', () => {
    for (const theme of lookThemes()) {
      const v = theme.variables as Record<string, string>;
      expect(contrast(v.text!, v.bg!), `${theme.id} text`).toBeGreaterThanOrEqual(7);
      expect(contrast(v.muted!, v.bg!), `${theme.id} muted`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(v.accent!, v.bg!), `${theme.id} accent`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('sets the composition background to the theme ground', () => {
    const theme = lookThemes().find(t => t.id === 'paper')!;
    const raw = applyTheme({ background: '#101827' }, theme);
    expect(raw.background).toBe(theme.variables.bg);
  });
});
