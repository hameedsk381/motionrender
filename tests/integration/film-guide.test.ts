import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { createRenderer, loadComposition } from '@ove/core';
import { buildVideoSource } from '../../packages/cli/src/build';
import { readGuides } from '../../packages/cli/src/guide-command';

// Agents copy the example in `mr guide film`, so it has to build and draw as it is printed.
it('the example in the film guide builds, and each part of it draws something else', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ove-film-guide-'));
  try {
    const text = (await readGuides()).find(guide => guide.name === 'film')!.text, file = join(dir, 'video.tsx');
    await writeFile(file, /```tsx\r?\n([\s\S]*?)```/.exec(text)![1]!);
    const built = await buildVideoSource(file), renderer = await createRenderer(loadComposition(built.raw), { baseDir: built.baseDir, allowCode: true });
    try { const seen = new Set<string>(); for (const frame of [30, 62, 100]) seen.add(createHash('sha256').update(await renderer.renderFrame(frame)).digest('hex')); expect(seen.size).toBe(3); } finally { await renderer.close(); }
  } finally { await rm(dir, { recursive: true, force: true }); }
}, 120_000);
