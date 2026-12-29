import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { createRenderer, loadComposition } from '@ove/core';
import { ensureFfmpeg, ffmpegPath } from '@ove/ffmpeg';
import { buildVideoSource } from '../../packages/cli/src/build';
import { makeCharacter } from '../../packages/cli/src/character-command';

// The example film: its character sheet is what `mr character` makes of its drawings, and its poses, mouths and blinks are drawn.
const film = join(process.cwd(), 'showcase/talking-character');

it('makes the sheet of the example from its drawings', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ove-character-'));
  try {
    const { sheet, notes } = await makeCharacter(join(film, 'drawings'), { dir, name: 'theo' }), kept = JSON.parse(await readFile(join(film, 'theo.json'), 'utf8'));
    // Another FFmpeg build may decode a JPEG a shade differently, so places are compared to a couple of pixels and colours are left out.
    expect([sheet.name, sheet.width, sheet.height, Object.keys(sheet.poses)]).toEqual([kept.name, kept.width, kept.height, Object.keys(kept.poses)]);
    for (const [name, pose] of Object.entries(sheet.poses)) {
      expect([pose.src, pose.bare, pose.eyes?.length], name).toEqual([kept.poses[name].src, kept.poses[name].bare, kept.poses[name].eyes?.length]);
      const spots = [...(pose.eyes ?? []), ...(pose.mouth ? [pose.mouth] : [])], before = [...(kept.poses[name].eyes ?? []), ...(kept.poses[name].mouth ? [kept.poses[name].mouth] : [])];
      spots.forEach((spot, i) => { for (const key of ['x', 'y', 'w', 'h'] as const) expect(Math.abs(spot[key] - before[i][key]), `${name} ${key}`).toBeLessThanOrEqual(3); });
    }
    expect(notes.some(note => note.startsWith('dip: no open eyes'))).toBe(true);
    await ensureFfmpeg(); await mkdir(join(dir, 'mixed'));
    for (const [name, size] of [['a', '64x64'], ['b', '80x64']]) execFileSync(ffmpegPath(), ['-v', 'error', '-f', 'lavfi', '-i', `color=white:s=${size}`, '-frames:v', '1', join(dir, 'mixed', `${name}.png`)]);
    await expect(makeCharacter(join(dir, 'mixed'), { dir })).rejects.toThrow(/same size/);
  } finally { await rm(dir, { recursive: true, force: true }); }
}, 120_000);

it('draws another picture for a mouth, a blink and a pose', async () => {
  const quiet = console.log; console.log = () => {};
  const built = await buildVideoSource(join(film, 'video.tsx')).finally(() => { console.log = quiet; }), renderer = await createRenderer(loadComposition(built.raw), { baseDir: built.baseDir, allowCode: true });
  try { const seen = new Set<string>(); for (const frame of [8, 12, 24, 40, 72]) seen.add(createHash('sha256').update(await renderer.renderFrame(frame)).digest('hex')); expect(seen.size).toBe(5); } finally { await renderer.close(); }
}, 180_000);
