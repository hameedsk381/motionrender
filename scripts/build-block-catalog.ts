// Writes packages/blocks/src/catalog.json (what lists the blocks without loading React) from the blocks' own metadata. Run it after adding a block to registry.ts or changing a block's `meta`:
//   node node_modules/tsx/dist/cli.mjs scripts/build-block-catalog.ts
// A unit test (tests/unit/blocks.test.ts) fails when the catalog and the blocks disagree.
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { blocks } from '../packages/blocks/src/index';

const catalog = blocks.map(block => {
  const { Component: _component, props: _props, ...meta } = block as Record<string, unknown>;
  return meta;
});
writeFileSync(join(resolve(import.meta.dirname, '..'), 'packages/blocks/src/catalog.json'), JSON.stringify(catalog, null, 2) + '\n');
console.log(`${catalog.length} blocks listed in packages/blocks/src/catalog.json`);
