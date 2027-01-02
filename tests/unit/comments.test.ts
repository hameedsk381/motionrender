import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addComment, commentsFileFor, commentsReport, loadComments, removeComment, setCommentStatus, whatIsAt } from '../../packages/cli/src/comments-file';

let dir = '', film = '';
beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'ove-comments-')); film = join(dir, 'video.tsx'); });
afterAll(async () => { await rm(dir, { recursive: true, force: true }); });
const at = { frame: 48, seconds: 1.6, x: 540, y: 900 };

describe('comments beside a film', () => {
  it('keeps, closes, reopens and removes them', async () => {
    expect(commentsFileFor(film)).toBe(join(dir, 'video.comments.json')); expect(await loadComments(film)).toEqual([]);
    // Saved at the same time, as two quick clicks are: neither is lost and each has its own number.
    await Promise.all([addComment(film, { ...at, text: '  Bigger, please ', on: '"Doors open at 7"', scene: 'Opening' }), addComment(film, { ...at, frame: 90, seconds: 3, text: 'Too fast' })]);
    expect((await loadComments(film)).map(c => [c.id, c.text, c.status])).toEqual([[1, 'Bigger, please', 'open'], [2, 'Too fast', 'open']]);
    expect((await setCommentStatus(film, 1, 'done', 'Now 120px')).note).toBe('Now 120px');
    expect(commentsReport(film, await loadComments(film)).join('\n')).toMatch(/1 to do\n {2}2\. 3\.00 s \(frame 90\), at 540,900: Too fast/);
    expect(commentsReport(film, await loadComments(film), true).join('\n')).toContain('scene Opening, at 540,900 on "Doors open at 7": Bigger, please [done: Now 120px]');
    expect((await setCommentStatus(film, 1, 'open')).note).toBeUndefined();
    await removeComment(film, 1); expect((await loadComments(film)).map(c => c.id)).toEqual([2]);
    expect((await addComment(film, { ...at, text: 'Third' })).id).toBe(3);
  });
  it('refuses what it cannot keep, and never writes over a file it cannot read', async () => {
    await expect(addComment(film, { ...at, text: '   ' })).rejects.toThrow('empty'); await expect(setCommentStatus(film, 9, 'done')).rejects.toThrow('There is no comment 9; there are 2, 3');
    const other = join(dir, 'other.tsx'); await writeFile(commentsFileFor(other), '{ "comments": [ oops');
    await expect(addComment(other, { ...at, text: 'x' })).rejects.toThrow('not valid JSON'); expect(await readFile(commentsFileFor(other), 'utf8')).toBe('{ "comments": [ oops');
  });
  it('names the smallest thing under the click', () => {
    const spots = [{ x0: 0, y0: 0, x1: 1000, y1: 1000, kind: 'image', text: 'assets/shop.jpg' }, { x0: 100, y0: 100, x1: 400, y1: 200, kind: 'text', text: 'Doors open', full: 'Doors open at 7' }, { x0: 100, y0: 100, x1: 110, y1: 110, kind: 'text', text: 'gone', alpha: 0 }];
    expect(whatIsAt(spots, 105, 105)).toBe('"Doors open at 7"'); expect(whatIsAt(spots, 900, 900)).toBe('picture assets/shop.jpg'); expect(whatIsAt(spots, 2000, 5)).toBeUndefined();
  });
});
