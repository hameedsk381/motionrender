// `mr make`: the whole check-and-build loop in one call, for agents and people who would otherwise run validate, still, review and render one after
// another. It builds a video.tsx, runs the design review and writes one contact sheet of the whole video, and (only when asked) renders it, as a quick draft
// or at full quality. Every problem comes back in one report with where it is, so one fix and one more call is the usual loop.
import { writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { defaultConcurrency, loadComposition, renderMedia, reviewComposition, reviewRepairTasks, type BriefLine, type BriefResult, type Composition, type ReviewIssue, type ReviewRepairTask } from '@ove/core';
import { buildVideoSource } from './build';
import { captionCues, sceneCuts, type ProgramManifest } from '@ove/program';
import { verifyVideo, type VideoCheck } from './verify-video';
import { loadMotionAssertions, motionFileFor } from './motion-file';
import { briefReport, loadBrief } from './brief-file';
import { commentsReport, loadComments, type FilmComment } from './comments-file';

export type MakeRender = 'draft' | 'final';
export type MakeOptions = {
  /** The video.tsx. */ file: string;
  /** Which platform controls the review keeps text clear of: social (default) or strict (TikTok, Reels and Shorts together). */ safeZone?: 'social' | 'strict';
  /** Render an MP4 after the checks: a quick draft (half size, fast encode) or the full-quality video. Default: no render. */ render?: MakeRender;
  /** The video file (default: draft.mp4 or out.mp4 beside the input). */ output?: string;
  /** Contact sheet path (default: review.png beside the input). */ sheet?: string;
  /** Check every Nth frame instead of the default spacing (a larger number is faster and less thorough). */ every?: number;
  log?: (message: string) => void;
};
export type MakeResult = {
  ok: boolean;
  kind: 'source';
  /** Problems that stopped the build, with their paths. Empty when the file was built. */ problems: string[];
  composition?: string;
  summary?: { scenes: number; seconds: number; width: number; height: number; fps: number };
  /** How the film stands to brief.md, when there is one. */ brief?: BriefResult;
  /** What a person asked for in the preview (mr dev) that is still to do. */ comments?: FilmComment[];
  review?: { checkpoints?: Awaited<ReturnType<typeof reviewComposition>>["checkpoints"]; sheet: string; seams?: string; sheetFrames: number[]; errors: ReviewIssue[]; warnings: ReviewIssue[]; notes: ReviewIssue[]; repairs: ReviewRepairTask[]; loudness?: { integrated: number; truePeak: number } };
  video?: { output: string; draft: boolean; seconds: number; frames: number; renderSeconds: number; /** What reading the finished file found: size, length, sound, black and frozen stretches. */ checks: VideoCheck[] };
  notes: string[];
  timings: Record<string, number>;
  next: string[];
};

const seconds = (since: number) => Math.round((Date.now() - since) / 100) / 10;

/** What the draft render changes: half the size, a fast encode, no motion blur. It is for checking how the video moves, not for sending. */
export const draftSettings = { scale: 0.5, preset: 'ultrafast' as const, crf: 32, motionBlur: false };

export async function makeVideo(options: MakeOptions): Promise<MakeResult> {
  const log = options.log ?? (() => {}), file = resolve(options.file), timings: Record<string, number> = {}, notes: string[] = [];
  let started = Date.now();
  const kind = 'source' as const;
  const fail = (problems: string[]): MakeResult => ({ ok: false, kind, problems, notes, timings, next: ['Fix the problems listed and run make again.'] });
  if (!/\.[jt]sx$/i.test(file)) { const { refusalFor } = await import('./convert'); return { ...fail([await refusalFor(file)]), next: [] }; }

  // 1. Check and build. The .tsx is what is built: there is no composition file.
  let composition: Composition, baseDir: string, brief: BriefLine[] | undefined, programManifest: ProgramManifest | undefined;
  log('Building the video…');
  try { const built = await buildVideoSource(file); baseDir = built.baseDir; programManifest = built.manifest; composition = loadComposition(built.raw); brief = await loadBrief(file, composition); }
  catch (error) { return fail([(error as Error).message]); }
  timings.build = seconds(started);
  const allowCode = true;   // running your own source is trusting it: the build already ran it
  const summary = { scenes: composition.scenes.filter(scene => scene.id !== 'overlay').length, seconds: Math.round((composition.durationFrames / composition.fps) * 10) / 10, width: composition.width, height: composition.height, fps: composition.fps };

  // 2. Review: automated checks and one contact sheet of the whole video.
  started = Date.now();
  log('Checking the design and drawing the contact sheet…');
  const motion = await loadMotionAssertions(file).catch((error: Error) => { notes.push(`Motion assertions not used: ${error.message}`); return undefined; });
  if (motion?.length) notes.push(`Checking ${motion.length} motion assertion${motion.length === 1 ? '' : 's'} from ${motionFileFor(file).split(/[\\/]/).pop()}.`);
  // A React video has one composition scene; its named scenes and <Captions> (from the manifest) are the cuts and the spoken lines review looks at.
  const reviewed = await reviewComposition(composition, { baseDir, allowCode, every: options.every, motion, brief, safeZonePreset: options.safeZone, seams: true, ...(programManifest ? { cuts: sceneCuts(programManifest), captionCues: captionCues(programManifest, composition.fps) } : {}) });
  const sheet = resolve(options.sheet ?? join(baseDir, 'review.png'));
  await writeFile(sheet, reviewed.sheet);
  let seams: string | undefined;   // a strip around every cut: the contact sheet samples evenly and can step right over a jump
  if (reviewed.seamSheet) { seams = sheet.replace(/(\.png)?$/i, '-seams.png'); await writeFile(seams, reviewed.seamSheet); }
  timings.review = seconds(started);
  const bySeverity = (severity: ReviewIssue['severity']) => reviewed.issues.filter(issue => issue.severity === severity);
  const review = { checkpoints: reviewed.checkpoints, sheet, ...(seams ? { seams } : {}), sheetFrames: reviewed.sheetFrames, errors: bySeverity('error'), warnings: bySeverity('warning'), notes: bySeverity('info'), repairs: reviewRepairTasks(composition, reviewed.issues), loudness: reviewed.loudness };
  const clean = review.errors.length === 0;

  // 3. Render, only when asked, and not over unresolved errors.
  let video: MakeResult['video'];
  if (options.render && clean) {
    started = Date.now();
    const draft = options.render === 'draft', output = resolve(options.output ?? join(baseDir, draft ? 'draft.mp4' : 'out.mp4'));
    log(draft ? 'Rendering a quick draft…' : 'Rendering the final video…');
    const rendered = await renderMedia(composition, { baseDir, output, allowCode, concurrency: defaultConcurrency(), ...(draft ? draftSettings : {}) });
    timings.render = seconds(started);
    // Read the file that was written: the review checks the plan, this checks the result.
    const exp = composition.export as { loudness?: number; audio?: unknown } | undefined;
    const checks = await verifyVideo(rendered.output, { width: composition.width, height: composition.height, seconds: composition.durationFrames / composition.fps, audio: JSON.stringify(composition).includes('"type":"audio"') || !!exp?.audio, loudness: typeof exp?.loudness === 'number' ? exp.loudness : undefined, scale: draft ? draftSettings.scale : 1, cuts: (programManifest ? sceneCuts(programManifest) : composition.scenes.map(scene => scene.startFrame).filter(frame => frame > 0)).map(frame => frame / composition.fps) }).catch((error: Error) => [{ severity: 'warning' as const, code: 'video-unchecked', message: `The finished file could not be checked: ${error.message}` }]);
    video = { output: rendered.output, draft, seconds: rendered.durationSeconds, frames: rendered.frames, renderSeconds: timings.render, checks };
  } else if (options.render) notes.push('Not rendered: the review found errors. Fix them first.');

  const comments = (await loadComments(file).catch((error: Error) => { notes.push(`Comments not read: ${error.message}`); return []; })).filter(comment => comment.status === 'open');
  const rel = (path: string) => path;
  const next: string[] = [];
  if (!clean) next.push(`Fix the errors listed above in video.tsx (each names the frame and the element), then run make again.${reviewed.brief?.missed.length ? ' brief.md is what was asked for: change the film to meet it, not the brief.' : ''}`);
  else if (!video) next.push(`Look at the contact sheet (${rel(sheet)}) to check the whole video, then run make again with render "draft" to see it move, or "final" for the finished video.`);
  else if (video.draft) next.push('If the draft moves the way you want, run make again with render "final".');
  if (comments.length) next.push(`Then deal with the ${comments.length === 1 ? 'comment' : `${comments.length} comments`} on the film listed above, and close each one with mr comments.`);
  return { ok: clean && !(video?.checks ?? []).some(check => check.severity === 'error'), kind, problems: [], composition: file, summary, ...(reviewed.brief ? { brief: reviewed.brief } : {}), ...(comments.length ? { comments } : {}), review, video, notes, timings, next };
}

/** The report as text, short enough to read in one go: what was built, what is wrong, where the files are. */
export function makeReport(result: MakeResult): string {
  const lines: string[] = [];
  if (!result.ok && result.problems.length) {
    lines.push(`Could not build the video:`, ...result.problems.map(problem => `- ${problem}`), '', ...result.next);
    return lines.join('\n');
  }
  const s = result.summary!;
  lines.push(`${result.ok ? 'Built' : 'Built, with errors'}: ${result.composition} (${s.scenes} scene${s.scenes === 1 ? '' : 's'}, ${s.seconds} s, ${s.width}x${s.height})`);
  if (result.brief) lines.push(...briefReport(result.brief));
  const r = result.review!;
  lines.push(`Review: ${r.errors.length} error${r.errors.length === 1 ? '' : 's'}, ${r.warnings.length} warning${r.warnings.length === 1 ? '' : 's'}, ${r.notes.length} note${r.notes.length === 1 ? '' : 's'}. Contact sheet of the whole video: ${r.sheet}`);
  if (r.seams) lines.push(`Seams: ${r.seams} (a row of four frames per cut: 0.2 s before, just before, just after, 0.2 s after; look for a jump, a flash or a pop of the wrong colour)`);
  const show = (issue: ReviewIssue, label: string) => `  ${label} ${issue.frame === undefined ? '' : `frame ${issue.frame}: `}${issue.message}${issue.layer ? ` [${issue.layer}]` : ''}`;
  for (const issue of r.errors) lines.push(show(issue, 'ERROR'));
  for (const issue of r.warnings.slice(0, 8)) lines.push(show(issue, 'warn '));
  if (r.warnings.length > 8) lines.push(`  …and ${r.warnings.length - 8} more warnings`);
  for (const issue of r.notes.slice(0, 5)) lines.push(show(issue, 'note '));
  if (result.comments) lines.push(...commentsReport(result.composition!, result.comments));
  for (const note of result.notes) lines.push(`Note: ${note}`);
  if (result.video) lines.push(`${result.video.draft ? 'Draft video' : 'Video'}: ${result.video.output} (${result.video.seconds.toFixed(1)} s, rendered in ${result.video.renderSeconds} s)`);
  for (const check of result.video?.checks ?? []) lines.push(`  ${check.severity === 'error' ? 'VIDEO ERROR' : check.severity === 'warning' ? 'video warn' : 'video note'} ${check.message}`);
  lines.push(`Time: ${Object.entries(result.timings).map(([step, took]) => `${step} ${took} s`).join(', ')}`);
  lines.push('', ...result.next);
  return lines.join('\n');
}
