#!/usr/bin/env node
// Converts the JSON blocks (packages/cli/blocks/*.json) into React components (packages/blocks/src/*.tsx). A block was a scene as data with a template language:
// `{{round(canvas.width * 0.1)}}`, `{{variant == 'left' ? 1 : 0}}`, `if`, `repeat`/`each`. Those expressions are already JavaScript, so they carry over unchanged: the component
// gets `canvas`, `round`, `min`, the theme's tokens and its own props in scope, builds the same list of layers, and hands it to <Layers>. The output is ordinary source to read
// and edit (`mr add <block>` copies it into a project); this script is how the first version was made, and can be run again to compare.
//
//   node scripts/blocks-to-react.mjs                 every block that has no React-only parts
//   node scripts/blocks-to-react.mjs big-stat badge  these blocks
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const from = join(root, 'packages/cli/blocks'), to = join(root, 'packages/blocks/src');
const TOKENS = ['bg', 'surface', 'text', 'muted', 'accent', 'accent2', 'radius', 'headWeight', 'fontDisplay', 'fontBody', 'texture', 'textureColor', 'textureOpacity', 'motion', 'transition', 'layout', 'density'];
const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const pascal = id => id.split('-').map(part => part[0].toUpperCase() + part.slice(1)).join('');

// The fx-* blocks drew their effect with a bundled React layer (support/fx.bundle.js, `props.effect` picking which). Here that is an `element` layer holding the component itself.
const FX = { counter: 'CountUp', timecode: 'Timecode', highlight: 'Highlighter', rewrite: 'StrikeRewrite' };
const isFx = layer => layer.type === 'react' && layer.src === 'fx.bundle.js' && FX[layer.props?.effect];
let fxUsed = new Set();
const hasReactLayer = layers => (layers ?? []).some(layer => (layer.type === 'react' && !isFx(layer)) || hasReactLayer(layer.children) || hasReactLayer(layer.each));

/** A JSON string with {{…}} templates as a JavaScript expression: the whole string is one expression, or a template literal with the pieces in it. */
function expression(text) {
  const whole = /^\{\{([\s\S]*)\}\}$/.exec(text);
  if (whole && !whole[1].includes('}}') && !whole[1].includes('{{')) return whole[1].trim();
  if (!text.includes('{{')) return JSON.stringify(text);
  const body = text.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${').replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => `\${${e.trim()}}`);
  return '`' + body + '`';
}

/** One value as source. `layerList` marks an array of layers, where `if` and `repeat` are meaningful. */
function emit(value, indent, layerList = false) {
  const pad = '  '.repeat(indent + 1), end = '  '.repeat(indent);
  if (layerList && value && typeof value === 'object' && !Array.isArray(value) && isFx(value)) {
    const { src, props: { effect, ...props }, durationInFrames, ...rest } = value, name = FX[effect];
    fxUsed.add(name);
    const attrs = Object.entries(props).map(([key, v]) => `${key}={${emit(v, indent + 1)}}`).join(' ');
    const entries = Object.entries({ ...rest, type: 'element' }).map(([key, v]) => `${IDENT.test(key) ? key : JSON.stringify(key)}: ${emit(v, indent + 1, key === 'children' || key === 'each')}`);
    entries.push(`element: <${name} ${attrs} />`);
    return ['{', entries.map(e => pad + e).join(',\n') + ',', end + '}'].join('\n');
  }
  if (value === null || typeof value === 'number' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'string') return expression(value);
  if (Array.isArray(value)) {
    if (!value.length) return '[]';
    const items = value.map(item => {
      if (layerList && item && typeof item === 'object' && item.repeat !== undefined) {
        const list = expression(item.repeat), as = item.as ?? 'item';
        return `...(${list}).flatMap((${as}, index, { length: count }) => ${emit(item.each ?? [], indent + 1, true)})`;   // index and count: where this item is and how many there are
      }
      if (layerList && item && typeof item === 'object' && item.if !== undefined) {
        const { if: condition, ...rest } = item;
        return `...(${expression(condition)} ? [${emit(rest, indent + 1)}] : [])`;
      }
      return emit(item, indent + 1, layerList);
    });
    const inline = `[${items.join(', ')}]`;
    return inline.length < 110 && !inline.includes('\n') ? inline : `[\n${items.map(i => pad + i).join(',\n')},\n${end}]`;
  }
  const entries = Object.entries(value).map(([key, v]) => `${IDENT.test(key) ? key : JSON.stringify(key)}: ${emit(v, indent + 1, key === 'children' || key === 'each')}`);
  const inline = `{ ${entries.join(', ')} }`;
  return inline.length < 110 && !inline.includes('\n') ? inline : `{\n${entries.map(e => pad + e).join(',\n')},\n${end}}`;
}

function identifiersIn(source) {
  const found = new Set();
  for (const match of source.matchAll(/\{\{([\s\S]*?)\}\}/g)) for (const id of match[1].replace(/'[^']*'|"[^"]*"/g, '').matchAll(/(?<![.\w$])([A-Za-z_$][\w$]*)/g)) found.add(id[1]);
  for (const match of source.matchAll(/"(?:if|repeat)":\s*"([^"]*)"/g)) for (const id of match[1].matchAll(/(?<![.\w$])([A-Za-z_$][\w$]*)/g)) found.add(id[1]);
  return found;
}

export function convert(block) {
  fxUsed = new Set();
  const params = block.params ?? {}, paramNames = Object.keys(params);
  const used = identifiersIn(JSON.stringify(block.layers) + JSON.stringify(block.scene ?? {}));
  const tokens = TOKENS.filter(token => used.has(token) && !paramNames.includes(token)), helpers = ['round', 'min', 'max', 'floor'].filter(name => used.has(name));
  const defaults = paramNames.map(name => {
    const p = params[name];
    return `${name} = ${JSON.stringify(p.default ?? (p.type === 'number' ? 0 : p.type === 'list' ? [] : ''))}`;
  });
  const types = paramNames.map(name => { const p = params[name]; return `${IDENT.test(name) ? name : JSON.stringify(name)}: ${p.type === 'number' ? 'number' : p.type === 'list' ? 'Record<string, any>[]' : 'string'}`; });
  const described = paramNames.filter(name => params[name].description).map(name => `//   ${name}: ${params[name].description}`);
  const meta = { id: block.id, name: block.name, category: block.category, kind: block.kind, durationFrames: block.durationFrames, description: block.description, ...(block.transition ? { transition: block.transition } : {}),
    props: Object.fromEntries(paramNames.map(name => [name, params[name].default ?? (params[name].type === 'number' ? 0 : params[name].type === 'list' ? [] : '')])) };
  const camera = block.scene?.camera;
  const items = emit(block.layers, 2, true), fxNames = [...fxUsed].sort();   // emitted first: it records which effect components the block uses
  const lines = [
    `// ${block.name}: ${block.description}`,
    `// ${/^[aeiou]/.test(block.kind) ? 'An' : 'A'} ${block.kind} block of ${block.durationFrames} frames${block.transition ? `, made to come in with a ${block.transition.type}` : ''}${block.kind === 'overlay' ? ', drawn over whatever is playing' : ''}. Put it in a <Sequence>; it is yours to edit.`,
    ...(described.length ? ['// Props:', ...described] : []),
    `import { ${['Layers', ...fxNames, ...(tokens.length ? ['useTheme'] : []), ...(used.has('canvas') ? ['useVideoConfig'] : [])].join(', ')} } from '@ove/react';`,
    '',
    `export const meta = ${emit(meta, 0)};`,
    `export type ${pascal(block.id)}Props = { ${types.join('; ')} };`,
    '',
    `export default function ${pascal(block.id)}({ ${defaults.join(', ')} }: Partial<${pascal(block.id)}Props>) {`,
    ...(used.has('canvas') ? [`  const { width: W, height: H } = useVideoConfig(), canvas = { width: W, height: H };`] : []),
    ...(helpers.length ? [`  const { ${helpers.join(', ')} } = Math;   // what the block's expressions use`] : []),
    ...(used.has('string') ? [`  const string = String;`] : []),
    ...(tokens.length ? [`  const { ${tokens.join(', ')} } = useTheme();`] : []),
    `  return <Layers${camera ? ` camera={${emit(camera, 2)}}` : ''}${block.transition ? ' transition={meta.transition}' : ''} items={${items}} />;`,
    `}`,
    '',
  ];
  return lines.join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const wanted = process.argv.slice(2);
  mkdirSync(to, { recursive: true });
  const skipped = [], made = [];
  for (const file of readdirSync(from).filter(name => name.endsWith('.json')).sort()) {
    const block = JSON.parse(readFileSync(join(from, file), 'utf8'));
    if (wanted.length && !wanted.includes(block.id)) continue;
    if (hasReactLayer(block.layers)) { skipped.push(block.id); continue; }
    writeFileSync(join(to, `${block.id}.tsx`), convert(block));
    made.push(block.id);
  }
  // The registry: every block's component and metadata, in one place (`mr add` and tests read it).
  const all = readdirSync(to).filter(name => name.endsWith('.tsx')).map(name => name.replace(/\.tsx$/, '')).sort();
  const index = [
    '// The blocks, as React components. Generated by scripts/blocks-to-react.mjs; each file is also copied into a project by `mr add <block>`.',
    ...all.map(id => `import ${pascal(id)}, { meta as ${pascal(id)}Meta } from './${id}';`),
    '',
    'export const blocks = [',
    ...all.map(id => `  { ...${pascal(id)}Meta, Component: ${pascal(id)} },`),
    '];',
    '',
    `export { ${all.map(id => pascal(id)).join(', ')} };`,
    '',
  ].join('\n');
  writeFileSync(join(to, 'index.ts'), index);
  console.log(`${made.length} blocks converted to ${to}`);
  if (skipped.length) console.log(`${skipped.length} left for hand conversion (they contain a React effect bundle): ${skipped.join(', ')}`);
}
