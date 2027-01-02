// `mr comments <video.tsx>`: what a person said about the film in `mr dev`, for whoever edits it, and closing a comment once it is dealt with.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { commentsReport, loadComments, setCommentStatus } from './comments-file';

const option = (argv: string[], name: string) => { const index = argv.indexOf(name); return index < 0 ? undefined : argv[index + 1]; };
const idOf = (argv: string[], name: string) => { const value = option(argv, name); if (value === undefined) return undefined; const id = Number(value); if (!(Number.isInteger(id) && id > 0)) throw new Error(`${name} takes the number of a comment`); return id; };

export async function runComments(argv: string[]): Promise<void> {
  const file = argv[1];
  if (!file || file.startsWith('--')) throw new Error('Usage: mr comments <video.tsx> [--all] [--done <number> --note "what was changed"] [--reopen <number>] [--json]');
  if (!existsSync(resolve(file))) throw new Error(`${file} does not exist`);
  const done = idOf(argv, '--done'), reopen = idOf(argv, '--reopen'), note = option(argv, '--note'), json = argv.includes('--json');
  if (done !== undefined && reopen !== undefined) throw new Error('Choose --done or --reopen, not both');
  if (note !== undefined && done === undefined) throw new Error('--note goes with --done');
  if (done !== undefined) await setCommentStatus(file, done, 'done', note);
  if (reopen !== undefined) await setCommentStatus(file, reopen, 'open');
  const comments = await loadComments(file), all = argv.includes('--all');
  if (json) { console.log(JSON.stringify(all ? comments : comments.filter(c => c.status === 'open'), null, 2)); return; }
  if (done !== undefined) console.log(`Comment ${done} is done.`); if (reopen !== undefined) console.log(`Comment ${reopen} is open again.`);
  const report = commentsReport(file, comments, all);
  console.log(report.length ? report.join('\n') : comments.length ? `Nothing left to do: ${comments.length === 1 ? 'the one comment is' : `all ${comments.length} comments are`} done.` : 'No comments yet. Open the film with mr dev, press Comment and click the picture.');
}
