// Copied into an agent's folder by the judge and run there, so it uses the motionrender the agent used: prints every piece of text drawn on screen
// (every tenth frame, React layers included) as one JSON string, or null when there is no built composition to read.
import { readFile } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const m = await import('motionrender');
const dirs = ['.', ...readdirSync('.', { withFileTypes: true }).filter(e => e.isDirectory() && !/^(node_modules|\.)/.test(e.name)).map(e => e.name)];
const file = dirs.flatMap(d => [join(d, '.motionrender', 'composition.json'), join(d, 'composition.json')]).find(f => existsSync(f));
if (!file) { console.log('null'); process.exit(0); }
const composition = m.loadComposition(JSON.parse(await readFile(file, 'utf8')));
const renderer = await m.createRenderer(composition, { baseDir: dirname(file), allowCode: true, concurrency: 2, scale: 0.5 });
const seen = new Set();
try {
  for (let frame = 0; frame < composition.durationFrames; frame += 10) {
    for (const text of (await renderer.inspectFrame(frame)).texts) if ((text.alpha ?? 1) > 0.2 && text.text) seen.add(String(text.text));
  }
} finally { await renderer.close(); }
console.log(JSON.stringify([...seen].join(' ')));
