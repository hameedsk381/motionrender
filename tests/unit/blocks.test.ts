import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { blocks as registry } from '@ove/blocks';
import { loadComposition } from '@ove/schema';
import { blockCatalog, listReactBlocks, listThemes, themeTokens } from '../../packages/cli/src/blocks';
import { starterDir } from '../../packages/cli/src/init';

// The blocks are React components (packages/blocks); the catalog is what lists them without React (the CLI, MCP, composer and studio read it), so it must say exactly what they say.
// Themes are the colours and type they read. That every block renders is blocks-react.test.ts.
describe('the block catalog', () => {
  it('is exactly the registry\'s metadata: one entry for every block component, with its params', async () => {
    const catalog = blockCatalog();
    expect(catalog.map(block => block.id)).toEqual(registry.map(block => block.id));
    expect(catalog.map(block => block.id)).toEqual(await listReactBlocks());
    for (const entry of catalog) {
      const { Component: _component, props, ...meta } = registry.find(block => block.id === entry.id)! as Record<string, any>;
      expect(entry, `${entry.id}: run node node_modules/tsx/dist/cli.mjs scripts/build-block-catalog.ts`).toEqual(meta);
      expect(Object.keys(entry.params), entry.id).toEqual(Object.keys(props));
    }
  });

  it('has the scene and overlay blocks, and the whole effect library', () => {
    const catalog = blockCatalog(), effects = catalog.filter(block => block.category === 'effect');
    expect(catalog.length).toBeGreaterThanOrEqual(63);
    expect(effects.length).toBeGreaterThanOrEqual(41);
    for (const id of ['fx-logo-reveal', 'fx-onetake-flow', 'fx-papercut-explainer', 'fx-broll-loop', 'fx-paper-collage', 'fx-glass-cards', 'fx-stats-split', 'fx-timeline', 'title-hero', 'big-stat', 'badge']) expect(catalog.map(block => block.id), id).toContain(id);
    expect(new Set(catalog.map(block => block.kind))).toEqual(new Set(['scene', 'overlay']));
  });
});

describe('themes', () => {
  it('every theme fills in every token, and the designed looks and hand-made themes are all there', async () => {
    const themes = await listThemes();
    expect(themes.map(theme => theme.id)).toEqual(expect.arrayContaining(['midnight', 'paper', 'neon', 'espresso', 'signal']));
    for (const theme of themes) expect(Object.keys(theme.variables).sort(), theme.id).toEqual([...themeTokens].sort());
  });
});

describe('the starter composition', () => {
  it('is a valid composition', async () => {
    const raw = JSON.parse(await readFile(join(starterDir, 'composition.json'), 'utf8'));
    expect(loadComposition(raw).scenes.length).toBeGreaterThan(0);
  });
});
