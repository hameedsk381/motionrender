import { afterAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addReactBlock, listReactBlocks } from '../../packages/cli/src/blocks';

// `mr add <block>` copies a block's React source into the project: the project's own file, importing from motionrender/react, with how to use it.
const dirs: string[] = [];
const project = () => { const dir = mkdtempSync(join(tmpdir(), 'mr-add-')); dirs.push(dir); return dir; };
afterAll(() => { for (const dir of dirs) rmSync(dir, { recursive: true, force: true }); });

describe('mr add (React blocks)', () => {
  it('lists the blocks there are', async () => {
    const ids = await listReactBlocks();
    expect(ids.length).toBeGreaterThanOrEqual(56);
    expect(ids).toEqual(expect.arrayContaining(['big-stat', 'badge', 'steps']));
  });

  it('copies the source into blocks/, pointed at motionrender/react, and says how to use it', async () => {
    const dir = project(), added = await addReactBlock('big-stat', dir);
    expect(added.file).toBe(join(dir, 'blocks', 'big-stat.tsx'));
    const text = readFileSync(added.file, 'utf8');
    expect(text).toContain("from 'motionrender/react'");
    expect(text).not.toContain("'@ove/react'");
    const said = added.lines.join('\n');
    expect(said).toContain("import BigStat from './blocks/big-stat';");
    expect(said).toContain('<Sequence from={0} durationInFrames={90}>');
    expect(said).toContain('Props: value, label, variant');
    expect(said).toContain('ThemeProvider');
  });

  it('says an overlay goes over what is playing', async () => {
    const added = await addReactBlock('badge', project());
    expect(added.lines.join('\n')).toContain('over whatever is playing');
  });

  it('will not overwrite a file you may have edited, unless told to', async () => {
    const dir = project();
    await addReactBlock('steps', dir);
    await expect(addReactBlock('steps', dir)).rejects.toThrow(/already there.*--force/);
    await expect(addReactBlock('steps', dir, { force: true })).resolves.toBeTruthy();
  });

  it('names the blocks there are when asked for one that does not exist', async () => {
    const dir = project();
    await expect(addReactBlock('no-such-block', dir)).rejects.toThrow(/no block "no-such-block".*big-stat/s);
    expect(existsSync(join(dir, 'blocks'))).toBe(false);
  });
});
