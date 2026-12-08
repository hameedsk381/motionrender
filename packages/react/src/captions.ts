// Spoken-word captions for a code-first video: a few words at a time, the word being said picked out. Give it the word timings `mr voice` writes beside a recording
// (an array of { text, start, end } in seconds) and place it where the video wants it; put it in the same <Sequence> as the <Audio> so the clock starts together.
import { createElement as h, type CSSProperties, type ReactElement } from 'react';
import { useCurrentFrame, useDiscovery, useVideoConfig } from './index';

export type CaptionWordTiming = { text: string; start: number; end: number };
export type CaptionsProps = {
  words: CaptionWordTiming[];
  /** Longest line, in words (default 5). */ maxWords?: number;
  /** Colour of the words not yet said (default the text colour at half strength). */ upcoming?: string;
  /** Colour of the word being said and the ones before it. */ color?: string;
  /** Colour of the word being said (default the same as `color`, bolder). */ highlight?: string;
  /** Font size in pixels (default 54). */ size?: number;
  /** `plain` (default) colours the word being said; `pop` also makes it jump in: scaled up with a small overshoot, the way short-form videos do. */ variant?: 'plain' | 'pop';
  /** An outline colour that keeps the words readable over pictures (a stroke and a soft shadow in this colour). */ outline?: string;
  style?: CSSProperties;
};

/** Words grouped into short lines that break at the end of a sentence, a pause, or `maxWords`. */
export function captionLines(words: CaptionWordTiming[], maxWords = 5): { start: number; end: number; words: CaptionWordTiming[] }[] {
  const lines: { start: number; end: number; words: CaptionWordTiming[] }[] = [];
  let line: CaptionWordTiming[] = [];
  const flush = () => { if (line.length) lines.push({ start: line[0]!.start, end: line[line.length - 1]!.end, words: line }); line = []; };
  words.forEach((word, i) => {
    line.push(word);
    const next = words[i + 1];
    if (!next || /[.!?]["')\]]?$/.test(word.text) || (/[,;:]["')\]]?$/.test(word.text) && line.length >= 3) || next.start - word.end > 0.35 || line.length >= maxWords) flush();
  });
  return lines;
}

/** The line being said (or just said, for 0.3 s), each word coloured by whether it is to come, being said or said. Pure in the frame like the rest of the kit. */
export function Captions({ words, maxWords = 5, upcoming = 'rgba(127,127,127,0.65)', color = '#111111', highlight, size = 54, variant = 'plain', outline, style }: CaptionsProps): ReactElement | null {
  const frame = useCurrentFrame(), { fps } = useVideoConfig(), t = frame / fps, where = useDiscovery();
  // The words and where their clock starts are part of what the video contains (review reads them as caption cues).
  where.registry?.captions.push({ words, maxWords, window: where.window, start: where.start });
  const lines = captionLines(words, maxWords);
  const line = lines.find(l => t >= l.start && t < l.end) ?? [...lines].reverse().find(l => l.end <= t && t - l.end < 0.3);
  if (!line) return null;
  const said = line.words.reduce((at, word, i) => (word.start <= t ? i : at), -1);
  const edge: CSSProperties = outline ? { WebkitTextStroke: `${Math.max(2, Math.round(size / 14))}px ${outline}`, paintOrder: 'stroke fill', textShadow: `0 ${Math.round(size / 14)}px ${Math.round(size / 5)}px ${outline}` } : {};
  return h('div', { style: { fontSize: size, fontWeight: 700, lineHeight: 1.25, textAlign: 'center', ...edge, ...style } },
    line.words.map((word, i) => {
      const active = i === said;
      // pop: over its first 8 frames the word being said rises to about 1.18 and settles at 1.08, a curve computed from the frame.
      const progress = Math.min(1, Math.max(0, ((t - word.start) * fps) / 8)), grow = variant === 'pop' && active ? 1 + 0.08 * progress + 0.14 * Math.sin(Math.PI * progress) : 1;
      return h('span', { key: i, style: { display: variant === 'pop' ? 'inline-block' : 'inline', margin: variant === 'pop' ? '0 0.2em' : undefined, transform: grow !== 1 ? `scale(${grow})` : undefined, color: i < said ? color : active ? (highlight ?? color) : upcoming, fontWeight: active ? 800 : 700 } }, variant === 'pop' ? word.text : (i ? ' ' : '') + word.text);
    }));
}
