// Builds the live film on the landing page into site/media/film.js: node site/film/build.mjs
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const here = name => fileURLToPath(new URL(name, import.meta.url));
await build({ entryPoints: [here('bench.tsx')], outfile: here('../media/film.js'), bundle: true, minify: true, format: 'iife', target: 'es2020', jsx: 'automatic', legalComments: 'none', define: { 'process.env.NODE_ENV': '"production"' },
  alias: { '@ove/builder': here('../../packages/builder/src/index.ts') } });
console.log('site/media/film.js written');
