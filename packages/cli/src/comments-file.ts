// What a person said about a moment of the film, beside the video: video.tsx -> video.comments.json. `mr dev` writes them (click the picture, type),
// `mr make`, `mr comments` and the MCP tools show the open ones to whoever edits the film, and `mr comments --done` closes one.
import { existsSync } from 'node:fs';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { basename, extname, resolve } from 'node:path';

export type FilmComment = {
  id: number; frame: number; seconds: number;
  /** Where on the picture, in the video's own pixels. */ x: number; y: number;
  /** The words or the picture that was there. */ on?: string; /** The named scene playing then. */ scene?: string;
  text: string; status: 'open' | 'done'; /** What was changed for it. */ note?: string;
};
type Spot = { x0: number; y0: number; x1: number; y1: number; kind: string; text: string; full?: string; alpha?: number };

export const maxCommentLength = 2000;
export const commentsFileFor = (source: string): string => { const path = resolve(source), ext = extname(path); return `${ext ? path.slice(0, -ext.length) : path}.comments.json`; };

/** Every comment, oldest first; none when there is no file. A file that cannot be read says what is wrong with it. */
export async function loadComments(source: string): Promise<FilmComment[]> {
  const file = commentsFileFor(source); if (!existsSync(file)) return [];
  let raw: unknown;
  try { raw = JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, '')); } catch (error) { throw new Error(`${file} is not valid JSON: ${(error as Error).message}`); }
  const list = (raw as { comments?: unknown } | null)?.comments;
  const good = (c: any) => c && Number.isInteger(c.id) && [c.frame, c.seconds, c.x, c.y].every(Number.isFinite) && typeof c.text === 'string' && (c.status === 'open' || c.status === 'done');
  if (!Array.isArray(list) || !list.every(good)) throw new Error(`${file} should hold { "comments": [{ id, frame, seconds, x, y, text, status }] }`);
  return list as FilmComment[];
}

// One change at a time in this process, and the file is replaced whole, so a reader never sees half of one.
let queue: Promise<unknown> = Promise.resolve();
function change<T>(source: string, edit: (comments: FilmComment[]) => T): Promise<T> {
  const run = queue.then(async () => { const comments = await loadComments(source), result = edit(comments), file = commentsFileFor(source), temp = `${file}.${process.pid}.tmp`;
    await writeFile(temp, `${JSON.stringify({ comments }, null, 2)}\n`); await rename(temp, file); return result; });
  queue = run.catch(() => {}); return run;
}
const find = (comments: FilmComment[], id: number) => { const comment = comments.find(c => c.id === id); if (!comment) throw new Error(`There is no comment ${id}${comments.length ? `; there are ${comments.map(c => c.id).join(', ')}` : ''}`); return comment; };

export const addComment = (source: string, comment: Omit<FilmComment, 'id' | 'status' | 'note'>): Promise<FilmComment> => change(source, comments => {
  const text = comment.text.trim(); if (!text) throw new Error('The comment is empty'); if (text.length > maxCommentLength) throw new Error(`A comment can be up to ${maxCommentLength} characters`);
  const added: FilmComment = { id: Math.max(0, ...comments.map(c => c.id)) + 1, ...comment, text, status: 'open' }; comments.push(added); return added; });
export const setCommentStatus = (source: string, id: number, status: FilmComment['status'], note?: string): Promise<FilmComment> => change(source, comments => {
  const comment = find(comments, id); comment.status = status; if (status === 'open') delete comment.note; else if (note?.trim()) comment.note = note.trim(); return comment; });
export const removeComment = (source: string, id: number): Promise<FilmComment> => change(source, comments => { const comment = find(comments, id); comments.splice(comments.indexOf(comment), 1); return comment; });

/** What is at a point of a frame: the smallest text or picture whose box holds it. */
export function whatIsAt(spots: Spot[], x: number, y: number): string | undefined {
  const area = (s: Spot) => (s.x1 - s.x0) * (s.y1 - s.y0);
  const hit = spots.filter(s => s.kind !== 'finding' && s.text.trim() && (s.alpha ?? 1) > 0.05 && x >= s.x0 && x <= s.x1 && y >= s.y0 && y <= s.y1).sort((a, b) => area(a) - area(b))[0];
  if (!hit) return undefined; const text = (hit.full ?? hit.text).replace(/\s+/g, ' ').trim().slice(0, 120);
  return hit.kind === 'image' ? `picture ${text.startsWith('data:') ? '(drawn in the code)' : text}` : `"${text}"`;
}

const line = (c: FilmComment) => `  ${c.id}. ${c.seconds.toFixed(2)} s (frame ${c.frame})${c.scene ? `, scene ${c.scene}` : ''}, at ${Math.round(c.x)},${Math.round(c.y)}${c.on ? ` on ${c.on}` : ''}: ${c.text.replace(/\s*\n\s*/g, ' / ')}${c.status === 'done' ? ` [done${c.note ? `: ${c.note}` : ''}]` : ''}`;
/** The comments as an editor of the film reads them: nothing when none are left to do, unless `all`. */
export function commentsReport(source: string, comments: FilmComment[], all = false): string[] {
  const open = comments.filter(c => c.status === 'open'), shown = all ? comments : open; if (!shown.length) return [];
  return [`Comments on the film: ${open.length} to do${all ? `, ${comments.length - open.length} done` : ''}`, ...shown.map(line),
    ...(open.length ? [`  Look at the moment with mr still ${basename(source)} --frame ${open[0]!.frame}, make the change, then mr comments ${basename(source)} --done ${open[0]!.id} --note "what you changed".`] : [])];
}
