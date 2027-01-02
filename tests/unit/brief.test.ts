import { describe, expect, it } from 'vitest';
import { checkBrief, parseBrief, showsWords } from '../../packages/core/src/brief';

const film = { width: 1080, height: 1920, fps: 30, durationFrames: 360 };
const text = (value: string, more: Record<string, unknown> = {}) => ({ id: value, kind: 'text', text: value, alpha: 1, x0: 10, y0: 10, x1: 100, y1: 50, ...more });
const frame = (...texts: (string | ReturnType<typeof text>)[]) => ({ texts: texts.map(t => (typeof t === 'string' ? text(t) : t)) }) as any;
const hold = (brief: string, ...reports: any[]) => checkBrief(parseBrief(`## Must have\n${brief}`)!, film, reports, reports.map((_, i) => i * 15));

describe('the brief beside a video', () => {
  it('reads only the lines under "Must have"', () => {
    expect(parseBrief('# Cafe\n- "not this"\n\n## Must have\n- 1080x1920\n* 12 seconds\n1. "Open at 7"\n- [ ] no "free"\n- the lamp is off\n\n## Notes\n- 1920x1080')!.map(line => line.kind)).toEqual(['size', 'length', 'words', 'never', 'other']);
    expect(parseBrief('# Cafe\nA short film.')).toBeUndefined();
  });
  it('fills in the props, and says which one is missing', () => {
    expect(parseBrief('## Must have\n- "{{name}}, from {{price}}"', { name: 'Asha', price: '$29' })![0]).toMatchObject({ words: ['Asha, from $29'] });
    expect(() => parseBrief('## Must have\n- "{{nmae}}"', { name: 'Asha' })).toThrow(/"nmae".*its props: name/);
    expect(() => parseBrief('## Must have\n- "{{name}}"', { name: '' })).toThrow(/no text/);
  });
  it('holds the film to its size, shape and length', () => {
    expect(hold('- 1080x1920\n- 9:16\n- 12 seconds\n- 10-15 s\n- under 20 seconds\n- at least 12 seconds', frame()).missed).toEqual([]);
    expect(hold('- 1920 × 1080\n- 16:9\n- 15 seconds\n- 20 to 30 seconds\n- at most 10 seconds', frame()).missed).toHaveLength(5);
    expect(hold('- 15 seconds', frame()).missed[0]!.message).toBe('the brief asks for 15 seconds, and the video is 12 seconds');
  });
  it('finds words however they are drawn, when they are together on one frame', () => {
    for (const shown of [['Doors open at 7'], ['DOORS OPEN', 'at 7'], ['D', 'oors', 'open', 'a', 't', '7'], ['Doors\u00a0open  at 7 pm']]) expect(hold('- "Doors open at 7"', frame(), frame(...shown)).missed, shown.join('|')).toEqual([]);
    expect(hold('- "Doors open at 7"', frame('Doors open'), frame('at 7')).missed).toHaveLength(1);
    expect(hold('- “రవి టీ స్టాల్”', frame('రవి టీ స్టాల్‌కి రండి')).missed).toEqual([]);
  });
  it('does not take part of a number or a word for the whole', () => {
    expect(['₹499', '₹49,000', '₹49.50', '₹149'].map(shown => showsWords(shown, '₹49'))).toEqual([false, false, false, false]);
    expect(showsWords('Only ₹49.', '₹49')).toBe(true); expect(showsWords('1,249', '249')).toBe(false); expect(showsWords('Start now', 'art')).toBe(false); expect(showsWords('a.b (c)', 'a.b (c)')).toBe(true); expect(showsWords('axb', 'a.b')).toBe(false);
  });
  it('reads a number drawn digit by digit as one number', () => {
    const digits = (value: string, gap = 0) => frame(...[...value].map((c, i) => text(c, { x0: i * (10 + gap), x1: i * (10 + gap) + 10, size: 20 })));
    expect(hold('- "₹49"', digits('₹49')).missed).toEqual([]); expect(hold('- "₹4"', digits('₹49')).missed).toHaveLength(1); expect(hold('- "₹49"', digits('₹49,000')).missed).toHaveLength(1);
    expect(hold('- "4"', digits('49', 30)).missed).toEqual([]);   // two numbers side by side
  });
  it('does not count words nobody can read', () => {
    for (const hidden of [{ alpha: 0.2 }, { occluded: true }, { clipped: true }, { x0: 1200, x1: 1400 }, { kind: 'image' }]) expect(hold('- "Sale"', frame(text('Sale', hidden))).missed, JSON.stringify(hidden)).toHaveLength(1);
    expect(hold('- "the end of a long line"', frame(text('a long line that was cut for the report', { full: 'a long line that was cut for the report, and the end of a long line' }))).missed).toEqual([]);
  });
  it('reports forbidden words with their frame', () => { expect(hold('- no "free"', frame('Hi'), frame('Free today')).missed).toMatchObject([{ frame: 15 }]); expect(hold('- never "free"', frame('Freedom')).met).toEqual(['never "free"']); });
  it('never counts what it cannot check as met', () => {
    const result = hold('- the lamp is off until she touches it\n- the voice says "hello"\n- "Sale" in red', frame('hello', 'Sale'));
    expect(result.unchecked).toEqual(['the lamp is off until she touches it', 'the voice says "hello"', '"Sale" in red']); expect(result.met).toEqual(['"Sale" in red']);
  });
});
