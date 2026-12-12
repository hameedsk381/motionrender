// `mr polish video.tsx`: render, review, look, re-edit, until clean. It is the loop an agent runs by hand (make, read the review, look at the frames, edit, make again) as one command
// that needs a model: a text model to edit the video, and one that can read images to look at it.
//
//   1. Build and review the video (`makeVideo`: the mechanical checks, every problem at once).
//   2. Errors? Ask the model to fix exactly those. Keep the edit only if it builds and has fewer errors; otherwise put the previous version back.
//   3. No errors? A model that can see looks at rendered frames and says what a person with taste would. Ready (score 8 or more, nothing that matters): stop.
//   4. Otherwise ask for those fixes, check again, and keep the edit only if it still builds and passes the review. A critique that scores lower than the last one undoes the edit that caused it.
//
// It stops after `rounds` edits whatever happens, and never leaves a version that does not build: every edit is checked and the file is restored from a snapshot when it is not better.
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { loadComposition, renderStill } from '@ove/core';
import { createProvider, critiqueFrameNumbers, critiqueVideo, polishRequest, visionProvider, type AiProvider, type Critique, type ProviderConfig } from '@ove/ai';
import { buildVideoSource } from './build';
import { makeVideo } from './make';
import { refineVideoProject, videoFileOf } from './video-project';

/** What one check of the video found. */
export type PolishState = { built: boolean; /** Each review error, or what stopped the build. */ errors: string[]; warnings: number; sheet?: string; name: string; width: number; height: number };

/** The four things the loop does, so it can be driven by real code or by a script in a test. */
export type PolishDeps = {
  check(): Promise<PolishState>;
  /** A critique from looking at rendered frames, or undefined when nothing could look. */
  look(state: PolishState): Promise<Critique | undefined>;
  /** Edit the video from an instruction; throws when the edit could not be made. */
  edit(instruction: string): Promise<void>;
  /** Take a snapshot of the video; the returned function puts it back. */
  snapshot(): Promise<() => Promise<void>>;
};

export type PolishRound = {
  round: number;
  /** 'review': the mechanical checks found errors. 'look': a model looked at frames and found problems. */ kind: 'review' | 'look';
  problems: string[];
  /** The critic's score, for a 'look' round. */ score?: number;
  /** Whether the edit was kept. */ kept: boolean;
  note?: string;
};

export type PolishResult = {
  /** The video builds and the review found no errors. */ clean: boolean;
  /** A model looked at the frames and found nothing left worth changing (undefined when nothing looked). */ approved?: boolean;
  looked: boolean;
  score?: number;
  rounds: PolishRound[];
  /** The errors still standing, when it is not clean. */ errors: string[];
  sheet?: string;
  notes: string[];
};

export type PolishOptions = { rounds?: number; /** Look at frames after the review is clean (default true). */ look?: boolean; onProgress?: (message: string) => void };

const reviewRequest = (state: PolishState) =>
  `${state.built ? 'The video builds, but the design review found these problems' : 'The video does not build or does not pass its checks'}:\n${state.errors.map(error => `- ${error}`).join('\n')}\n\nFix ONLY these problems. Keep everything that already works exactly as it is, and output the full corrected result.`;

/** The loop itself: no files, no models, only the four dependencies above. */
export async function polishLoop(deps: PolishDeps, options: PolishOptions = {}): Promise<PolishResult> {
  const say = (message: string) => options.onProgress?.(message);
  const maxRounds = Math.max(1, Math.floor(options.rounds ?? 3)), wantLook = options.look !== false;
  const rounds: PolishRound[] = [], notes: string[] = [];
  let state = await deps.check(), looked = false, approved: boolean | undefined, score: number | undefined, undoLast: (() => Promise<void>) | undefined, failedInARow = 0, edits = 0;

  const result = (): PolishResult => ({ clean: state.built && state.errors.length === 0, ...(approved !== undefined ? { approved } : {}), looked, ...(score !== undefined ? { score } : {}), rounds, errors: state.built ? state.errors : state.errors, ...(state.sheet ? { sheet: state.sheet } : {}), notes });

  while (edits < maxRounds) {
    const round = rounds.length + 1;
    if (!state.built || state.errors.length) {
      say(`Round ${round}: ${state.errors.length} problem${state.errors.length === 1 ? '' : 's'} in the review; asking for a fix…`);
      const restore = await deps.snapshot();
      edits++;
      let next: PolishState | undefined;
      try { await deps.edit(reviewRequest(state)); next = await deps.check(); }
      catch (error) { await restore(); rounds.push({ round, kind: 'review', problems: state.errors, kept: false, note: `the edit could not be made: ${String((error as Error).message ?? error).split('\n')[0]}` }); failedInARow++; if (failedInARow >= 2) break; continue; }
      const better = next.built && (!state.built || next.errors.length < state.errors.length);
      if (!better) { await restore(); rounds.push({ round, kind: 'review', problems: state.errors, kept: false, note: next.built ? `it left ${next.errors.length} problem${next.errors.length === 1 ? '' : 's'} (was ${state.errors.length}); put back` : 'it did not build; put back' }); failedInARow++; if (failedInARow >= 2) break; continue; }
      failedInARow = 0;
      rounds.push({ round, kind: 'review', problems: state.errors, kept: true });
      state = next; undoLast = restore;
      continue;
    }
    // The review is clean. Looking at frames is the last word.
    if (!wantLook) break;
    say(`Round ${round}: the review is clean; looking at the frames…`);
    const critique = await deps.look(state);
    if (!critique) { notes.push('No model that can read images was available, so nobody looked at the frames: only the mechanical review ran.'); break; }
    looked = true;
    // A critique that scores lower than the one before says the last edit made it worse.
    if (score !== undefined && critique.score < score && undoLast) {
      await undoLast(); undoLast = undefined; state = await deps.check();
      rounds.push({ round, kind: 'look', problems: critique.problems, score: critique.score, kept: false, note: `it scored ${critique.score}, below the ${score} before this edit; put the earlier version back` });
      notes.push('The last edit scored lower than the version before it, so that version was restored.');
      approved = false;
      break;
    }
    score = critique.score;
    if (critique.ready) { approved = true; rounds.push({ round, kind: 'look', problems: [], score: critique.score, kept: true }); break; }
    approved = false;
    if (edits >= maxRounds) { rounds.push({ round, kind: 'look', problems: critique.problems, score: critique.score, kept: false, note: 'no edits left to make' }); break; }
    const restore = await deps.snapshot();
    edits++;
    let next: PolishState | undefined;
    try { await deps.edit(polishRequest(critique)); next = await deps.check(); }
    catch (error) { await restore(); rounds.push({ round, kind: 'look', problems: critique.problems, score: critique.score, kept: false, note: `the edit could not be made: ${String((error as Error).message ?? error).split('\n')[0]}` }); break; }
    if (!next.built || next.errors.length) { await restore(); rounds.push({ round, kind: 'look', problems: critique.problems, score: critique.score, kept: false, note: next.built ? `it brought ${next.errors.length} review error${next.errors.length === 1 ? '' : 's'}; put back` : 'it did not build; put back' }); break; }
    rounds.push({ round, kind: 'look', problems: critique.problems, score: critique.score, kept: true });
    state = next; undoLast = restore;
  }
  if (edits >= maxRounds && (!state.built || state.errors.length)) notes.push(`Stopped after ${maxRounds} edit${maxRounds === 1 ? '' : 's'}; the review still reports problems.`);
  return result();
}

/** `polishLoop` on a real video.tsx: `mr make` for the check, a vision model for the look, `refineVideoProject` for the edits. */
export async function polishVideo(provider: AiProvider, file: string, options: PolishOptions & { brief?: string; critiqueProvider?: AiProvider; every?: number } = {}): Promise<PolishResult> {
  const path = videoFileOf(file) ?? resolve(file), dir = dirname(path);
  if (!existsSync(path)) throw new Error(`${file} does not exist`);
  const quiet = () => {};
  const reviewer = options.look === false ? undefined : (options.critiqueProvider ?? visionProvider(provider));
  const check = async (): Promise<PolishState> => {
    const made = await makeVideo({ file: path, allowCode: true, every: options.every, log: quiet });
    const errors = made.ok ? [] : [...made.problems, ...(made.review?.errors ?? []).map(issue => `${issue.code}: ${issue.message}`)];
    return { built: !!made.composition && made.problems.length === 0, errors, warnings: made.review?.warnings.length ?? 0, ...(made.review?.sheet ? { sheet: made.review.sheet } : {}), name: made.summary ? basename(dir) : basename(path), width: made.summary?.width ?? 0, height: made.summary?.height ?? 0 };
  };
  const look = async (state: PolishState): Promise<Critique | undefined> => {
    if (!reviewer) { options.onProgress?.(`The art director needs a model that can read images; ${provider.id} (${provider.model}) cannot, and no vision gateway is set (FREELLMAPI_API_KEY).`); return undefined; }
    const built = await buildVideoSource(path), composition = loadComposition(built.raw);
    const frames = [];
    for (const { frame, label } of critiqueFrameNumbers(composition)) frames.push({ label, png: await renderStill(composition, { frame, baseDir: built.baseDir, allowCode: true }) });
    return critiqueVideo(reviewer, { brief: options.brief ?? state.name, width: composition.width, height: composition.height, frames, onProgress: options.onProgress });
  };
  const edit = async (instruction: string) => { await refineVideoProject(provider, path, instruction, { maxAttempts: 2, onProgress: options.onProgress }); };
  const snapshot = async () => {
    const files = ['video.tsx', 'props.json'].map(name => resolve(dir, name)), basePath = resolve(dir, basename(path));
    const before = new Map<string, string | undefined>();
    for (const name of new Set([basePath, ...files])) before.set(name, existsSync(name) ? await readFile(name, 'utf8') : undefined);
    return async () => { for (const [name, text] of before) if (text !== undefined && existsSync(name) && (await readFile(name, 'utf8')) !== text) await writeFile(name, text, 'utf8'); };
  };
  return polishLoop({ check, look, edit, snapshot }, options);
}

const option = (argv: string[], name: string): string | undefined => { const at = argv.indexOf(name); return at < 0 ? undefined : argv[at + 1]; };

/** `mr polish <video.tsx> [--rounds 3] [--brief "..."] [--no-look] [--provider p] [--model m] [--base-url u] [--every n] [--json]` */
export async function runPolish(argv: string[]): Promise<number> {
  const file = argv[1];
  if (!file || file.startsWith('--')) throw new Error('Usage: mr polish <video.tsx> [--rounds 3] [--brief "what the video is for"] [--no-look] [--provider name] [--model id] [--every n] [--json]');
  const rounds = option(argv, '--rounds') === undefined ? 3 : Number(option(argv, '--rounds'));
  if (!Number.isInteger(rounds) || rounds < 1 || rounds > 10) throw new Error('--rounds must be a whole number from 1 to 10');
  const config: ProviderConfig = { provider: option(argv, '--provider'), model: option(argv, '--model'), baseUrl: option(argv, '--base-url') };
  const provider = createProvider(config), json = argv.includes('--json');
  if (provider.id === 'mock') throw new Error('polish needs a real model to edit and to look (--provider groq|anthropic|openai|google|freellmapi, with its key); the offline mock provider cannot.');
  const result = await polishVideo(provider, file, { rounds, look: !argv.includes('--no-look'), brief: option(argv, '--brief'), every: option(argv, '--every') === undefined ? undefined : Number(option(argv, '--every')), onProgress: message => { if (!json) console.log(message); } });
  if (json) { console.log(JSON.stringify(result, null, 2)); return result.clean ? 0 : 1; }
  console.log('');
  for (const round of result.rounds) console.log(`Round ${round.round} (${round.kind === 'look' ? 'looked at the frames' : 'review'}${round.score !== undefined ? `, score ${round.score}/10` : ''}): ${round.problems.length ? `${round.problems.length} problem${round.problems.length === 1 ? '' : 's'}` : 'nothing to fix'} -> ${round.kept ? 'edit kept' : 'no change'}${round.note ? ` (${round.note})` : ''}`);
  console.log(result.clean ? `Clean: it builds and the review found no errors.${result.approved === true ? ` A model looked at the frames and approved it (${result.score}/10).` : result.looked ? ` The art director still has notes (${result.score}/10).` : ' Nobody looked at the frames.'}` : `Not clean: ${result.errors.length} review problem${result.errors.length === 1 ? '' : 's'} left:\n${result.errors.map(error => `  - ${error}`).join('\n')}`);
  for (const note of result.notes) console.log(`  note: ${note}`);
  if (result.sheet) console.log(`Contact sheet: ${result.sheet}`);
  return result.clean ? 0 : 1;
}
