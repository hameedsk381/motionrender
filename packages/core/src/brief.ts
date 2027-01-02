// What a job asks for, held against the film. `brief.md` beside the video lists, under "## Must have", one thing to a line:
//
//   - 1080x1920                     the size (or a shape: 9:16)
//   - 12 seconds                    the length (also 10-15 seconds, under 30 seconds)
//   - "Doors open at 7"             words that are on screen at some point; {{name}} is the prop of that name
//   - no "free"                     words that are not
//   - the lamp is off at the start  anything else cannot be checked here: it is listed for a person, never counted as met
import type { Composition } from '@ove/schema';
import type { FrameReport } from '@ove/graphics';
import { createRenderer, defaultConcurrency, type Renderer } from '@ove/renderer';

export type BriefLine = { line: string } & (
  | { kind: 'size'; width: number; height: number }
  | { kind: 'shape'; width: number; height: number }
  | { kind: 'length'; min?: number; max?: number }
  | { kind: 'words' | 'never'; words: string[]; /** What the line says besides the words, which is not checked. */ rest?: string }
  | { kind: 'other' });
export type BriefResult = { met: string[]; missed: { line: string; message: string; frame?: number }[]; /** For a person to look at. */ unchecked: string[] };

const number = String.raw`(\d+(?:\.\d+)?)`, unit = String.raw`\s*(?:s|secs?|seconds?)`;
const shapes = { size: /^(\d{2,5})\s*[x×]\s*(\d{2,5})(?:\s*(?:px|pixels))?$/i, shape: /^(\d{1,2})\s*:\s*(\d{1,2})$/, exact: new RegExp(`^${number}${unit}(?:\\s+long)?$`, 'i'),
  range: new RegExp(`^${number}(?:${unit})?\\s*(?:-|–|to)\\s*${number}${unit}(?:\\s+long)?$`, 'i'), most: new RegExp(`^(?:under|at most|up to|no more than|max(?:imum)?)\\s+${number}${unit}$`, 'i'), least: new RegExp(`^(?:over|at least|min(?:imum)?)\\s+${number}${unit}$`, 'i') };

/** The lines under "## Must have". `props` fills in {{name}}, so one brief holds every video of a batch. Undefined when the text has no such heading. */
export function parseBrief(text: string, props: Record<string, unknown> = {}): BriefLine[] | undefined {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/), start = lines.findIndex(line => /^#{1,6}\s*must[- ]haves?\s*:?\s*#*\s*$/i.test(line)); if (start < 0) return undefined;
  const found: BriefLine[] = [];
  for (const raw of lines.slice(start + 1)) {
    if (/^#{1,6}\s/.test(raw)) break;
    const item = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.+?)\s*$/.exec(raw)?.[1]; if (!item) continue;
    const line = item.replace(/\{\{\s*([\w$-]+)\s*\}\}/g, (_, name: string) => {
      const value = Object.hasOwn(props, name) ? props[name] : undefined;
      if (value === undefined || value === null || typeof value === 'object' || String(value).trim() === '') throw new Error(`brief.md asks for {{${name}}}, but the video has no text in a prop called "${name}"${Object.keys(props).length ? ` (its props: ${Object.keys(props).join(', ')})` : ''}`);
      return String(value); });
    const plain = line.replace(/\.$/, ''); let m: RegExpExecArray | null;
    if ((m = shapes.size.exec(plain))) found.push({ line, kind: 'size', width: Number(m[1]), height: Number(m[2]) });
    else if ((m = shapes.shape.exec(plain))) found.push({ line, kind: 'shape', width: Number(m[1]), height: Number(m[2]) });
    else if ((m = shapes.range.exec(plain))) found.push({ line, kind: 'length', min: Number(m[1]), max: Number(m[2]) });
    else if ((m = shapes.most.exec(plain))) found.push({ line, kind: 'length', max: Number(m[1]) });
    else if ((m = shapes.least.exec(plain))) found.push({ line, kind: 'length', min: Number(m[1]) });
    else if ((m = shapes.exact.exec(plain))) found.push({ line, kind: 'length', min: Number(m[1]) - 0.5, max: Number(m[1]) + 0.5 });
    else {
      // What is heard is not on screen, so a line about the voice is left to a person, quotes or not.
      const words = [...line.matchAll(/"([^"]+)"|“([^”]+)”/g)].map(match => (match[1] ?? match[2])!.trim()).filter(Boolean), rest = line.replace(/"[^"]*"|“[^”]*”/g, ' ').replace(/^\s*(?:no|never|not)\b/i, ' ').replace(/\b(?:and|or)\b/gi, ' ').replace(/[\s,.;:]+/g, ' ').trim();
      if (!words.length || /\b(?:says?|said|spoken|voice|heard|narrat\w*)\b/i.test(rest)) found.push({ line, kind: 'other' });
      else found.push({ line, kind: /^\s*(?:no|never|not)\b/i.test(line) ? 'never' : 'words', words, ...(rest ? { rest } : {}) });
    }
  }
  return found;
}

const even = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"').replace(/[‐‑‒–—−]/g, '-').replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
/** Whether the words are in a text, whatever their case, their spaces (a title may be drawn letter by letter) and their kind of dash or quote. A number is whole: "₹49" is not in "₹499" or "₹49,000". */
export function showsWords(shown: string, words: string): boolean {
  const wanted = [...even(words).replace(/ /g, '')]; if (!wanted.length) return false;
  const first = wanted[0]!, last = wanted.at(-1)!, before = /\d/.test(first) ? '(?<!\\d|\\d[.,])' : /[a-z]/.test(first) ? '(?<![a-z])' : '', after = /\d/.test(last) ? '(?!\\d|[.,]\\d)' : /[a-z]/.test(last) ? '(?![a-z])' : '';
  return new RegExp(before + wanted.map(char => char.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&')).join('\\s*') + after, 'u').test(even(shown));
}

/** The words that can be read on a frame, in the order they stand in the page. */
const readable = (report: FrameReport, width: number, height: number) => report.texts.filter(t => (t.kind === 'text' || t.kind === 'captions') && t.alpha >= 0.6 && !t.occluded && !t.clipped && t.x1 > 0 && t.y1 > 0 && t.x0 < width && t.y0 < height)
  .reduce((line, t, i, all) => { const before = all[i - 1], text = t.full ?? t.text; if (!before) return text;
    // A number drawn digit by digit is one number ("₹", "4", "9" is ₹49, so it does not show ₹4): single characters that touch are not parted.
    const touching = Math.abs(t.x0 - before.x1) < 0.15 * t.size && Math.min(t.y1, before.y1) > Math.max(t.y0, before.y0), single = [...text].length === 1 || [...before.text].length === 1;
    return line + (touching && single && /[\d.,]$/.test(before.text) && /^[\d.,]/.test(text) ? '' : ' ') + text; }, '');

/** Holds a film to its brief. `reports` are the frames that were looked at, `frames` their numbers. */
export function checkBrief(lines: BriefLine[], film: { width: number; height: number; fps: number; durationFrames: number }, reports: FrameReport[], frames: number[]): BriefResult {
  const met: string[] = [], missed: BriefResult['missed'] = [], unchecked: string[] = [], seconds = film.durationFrames / film.fps, shown = reports.map(report => readable(report, film.width, film.height));
  const judge = (line: string, good: boolean, message: string, frame?: number) => { if (good) met.push(line); else missed.push({ line, message, ...(frame === undefined ? {} : { frame }) }); };
  for (const item of lines) {
    if (item.kind === 'other') unchecked.push(item.line);
    else if (item.kind === 'size') judge(item.line, item.width === film.width && item.height === film.height, `the brief asks for ${item.width}x${item.height}, and the video is ${film.width}x${film.height}`);
    else if (item.kind === 'shape') judge(item.line, Math.abs(film.width / film.height - item.width / item.height) < 0.01, `the brief asks for ${item.width}:${item.height}, and the video is ${film.width}x${film.height}`);
    else if (item.kind === 'length') judge(item.line, seconds >= (item.min ?? 0) - 0.001 && seconds <= (item.max ?? Infinity) + 0.001, `the brief asks for ${item.line}, and the video is ${Math.round(seconds * 100) / 100} seconds`);
    else if (item.kind === 'never') { const at = shown.findIndex(text => item.words.some(words => showsWords(text, words))); judge(item.line, at < 0, `the brief asks for ${item.line}, and it is on screen`, frames[at]); if (item.rest) unchecked.push(item.line); }
    else { const absent = item.words.filter(words => !shown.some(text => showsWords(text, words)));
      judge(item.line, !absent.length, `${absent.map(words => `"${words}"`).join(' and ')} ${absent.length === 1 ? 'is' : 'are'} in the brief, and not readable on any of the ${frames.length} frames checked (words inside a picture or a video cannot be read here)`); if (item.rest && !absent.length) unchecked.push(item.line); }
  }
  return { met, missed, unchecked };
}

/** checkBrief, looking again at more frames (about five a second) before it says that words are missing: a review samples every half second, and a quick title can fall between. */
export async function holdToBrief(lines: BriefLine[], composition: Composition, renderer: Pick<Renderer, 'inspectFrame'>, frames: number[], reports: FrameReport[]): Promise<BriefResult> {
  const first = checkBrief(lines, composition, reports, frames);
  if (!lines.some(item => item.kind === 'words' && first.missed.some(miss => miss.line === item.line))) return first;
  const step = Math.max(1, Math.round(Math.max(composition.fps / 5, composition.durationFrames / 400))), more: number[] = [];
  for (let frame = 0; frame < composition.durationFrames; frame += step) if (!frames.includes(frame)) more.push(frame);
  return checkBrief(lines, composition, [...reports, ...await Promise.all(more.map(frame => renderer.inspectFrame(frame)))], [...frames, ...more]);
}

/** The brief alone, without the design review: what a batch checks before it renders each video. The browser is only started when there are words to look for. */
export async function reviewBrief(composition: Composition, lines: BriefLine[], options: { baseDir?: string; allowCode?: boolean } = {}): Promise<BriefResult> {
  if (!lines.some(item => item.kind === 'words' || item.kind === 'never')) return checkBrief(lines, composition, [], []);
  const frames: number[] = [], every = Math.max(1, Math.round(Math.max(composition.fps / 2, composition.durationFrames / 400)));
  for (let frame = 0; frame < composition.durationFrames; frame += every) frames.push(frame); if (frames.at(-1) !== composition.durationFrames - 1) frames.push(composition.durationFrames - 1);
  const renderer = await createRenderer(composition, { ...options, concurrency: defaultConcurrency(), scale: Math.min(1, 1280 / Math.max(composition.width, composition.height)) });
  try { return await holdToBrief(lines, composition, renderer, frames, await Promise.all(frames.map(frame => renderer.inspectFrame(frame)))); } finally { await renderer.close(); }
}
