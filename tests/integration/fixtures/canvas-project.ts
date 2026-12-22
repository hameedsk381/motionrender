import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// A canvas of layers with content in it: a scene drawn by a component, with theme variables. It is the shape of project an earlier studio saved (composition.json), which the store still opens.
export async function fillCanvas(dir: string, options: { name: string; width?: number; height?: number }): Promise<void> {
  const project = JSON.parse(await readFile(join(__dirname, 'canvas-project.json'), 'utf8'));
  Object.assign(project, options, { id: options.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') });
  await rm(join(dir, 'video.tsx'), { force: true });
  await rm(join(dir, 'props.json'), { force: true });
  await writeFile(join(dir, 'composition.json'), JSON.stringify(project, null, 2) + '\n');
}
