import { afterAll, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { projectEsbuildPath } from '../../packages/cli/src/build.js';

// A global `mr` has no esbuild beside it: the build has to find the one in the project the video lives in.
const root = realpathSync(mkdtempSync(join(tmpdir(), 'mr-esbuild-')));
afterAll(() => rmSync(root, { recursive: true, force: true }));

it('finds the esbuild inside the project folder, and none where there is not one', () => {
  const project = join(root, 'with'), bare = join(root, 'without');
  mkdirSync(join(project, 'node_modules', 'esbuild'), { recursive: true });
  mkdirSync(bare, { recursive: true });
  writeFileSync(join(project, 'node_modules', 'esbuild', 'package.json'), JSON.stringify({ name: 'esbuild', version: '0.0.0', main: 'main.js' }));
  writeFileSync(join(project, 'node_modules', 'esbuild', 'main.js'), 'module.exports = {};');
  expect(projectEsbuildPath(project)).toBe(join(project, 'node_modules', 'esbuild', 'main.js'));
  expect(projectEsbuildPath(bare)).toBeUndefined();
});
