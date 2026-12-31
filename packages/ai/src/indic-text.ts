// Written text in an Indian language to the characters a character-based voice reads: numbers and English words in the language's own script, and punctuation the
// voice knows. Every character remembers which written word it came from, so timings can be given for the words as they were written.
import { indicNumbers, type IndicNumbers } from './indic-numbers';

const digitBlocks = [0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66];
const asciiDigits = (text: string) => text.replace(/\p{Nd}/gu, char => { const code = char.codePointAt(0)!, zero = digitBlocks.find(start => code >= start && code < start + 10); return zero === undefined ? char : String(code - zero); });

function scaled(rules: IndicNumbers, units: string[], value: number, scale: 'thousand' | 'lakh' | 'crore', last: boolean): string {
  const form = last ? 0 : 1;
  if (scale === 'thousand' && rules.fused) return rules.fused.special[value]?.[form] ?? units[value]!.slice(0, -rules.fused.strip.length) + rules.fused.suffix[form];
  if (value === 1 && rules.single) return rules.single[scale]!;
  return `${value === 1 && rules.one ? rules.one : units[value]} ${rules.scales[scale]![form]}`;
}

/** The words for the digits of a whole number, as they are said in that language. */
export function indicNumber(digits: string, language: string, grouped = false): string {
  const rules = indicNumbers[language]!, units = rules.units.split(' | ');
  if ((digits.length > 1 && digits.startsWith('0')) || digits.length > 9) return [...digits].map(digit => units[Number(digit)]).join(' ');
  const n = Number(digits);
  if (n < 100) return units[n]!;
  if (!grouped && rules.year && n >= 1100 && n <= 1999) return units[Math.floor(n / 100)] + rules.year + (n % 100 ? ` ${units[n % 100]}` : '');
  const parts = [Math.floor(n / 1e7), Math.floor(n / 1e5) % 100, Math.floor(n / 1000) % 100, Math.floor(n / 100) % 10, n % 100];
  return parts.flatMap((value, i) => {
    if (!value) return [];
    const last = parts.slice(i + 1).every(rest => !rest);
    return [i === 4 ? units[value]! : i === 3 ? rules.hundreds[value - 1]![last ? 0 : 1] : scaled(rules, units, value, (['crore', 'lakh', 'thousand'] as const)[i]!, last)];
  }).join(' ');
}

const amount = /([₹]\s?)?(\d+(?:,\d+)*(?:\.\d+)?)(\s?%)?/g;
function readNumbers(text: string, language: string): string {
  const rules = indicNumbers[language]!;
  return text.replace(amount, (_, rupee: string | undefined, body: string, percent: string | undefined) => {
    const [whole, fraction] = body.split('.') as [string, string | undefined], grouping = /^\d{1,3}(,\d{3})+$|^\d{1,2}(,\d{2})+,\d{3}$/.test(whole);
    let words = grouping ? indicNumber(whole.replace(/,/g, ''), language, true) : whole.split(',').map(part => indicNumber(part, language, fraction !== undefined)).join(', ');
    if (fraction !== undefined) words += ` ${rules.point} ${[...fraction].map(digit => indicNumber(digit, language)).join(' ')}`;
    if (percent) words = rules.percentFirst ? `${rules.percent} ${words}` : `${words} ${rules.percent}`;
    if (rupee) words = rules.rupeesFirst ? `${rules.rupees} ${words}` : `${words} ${rules.rupees}`;
    return ` ${words} `;
  });
}

const chillu: [string, string][] = [['ന്\u200dറ', 'ന്റ'], ['ണ്\u200d', 'ൺ'], ['ന്\u200d', 'ൻ'], ['ര്\u200d', 'ർ'], ['ല്\u200d', 'ൽ'], ['ള്\u200d', 'ൾ'], ['ക്\u200d', 'ൿ']];
/** One spelling for what can be typed in several ways. */
function spelling(text: string, language: string): string {
  let out = text.normalize('NFC');
  if (language === 'ml') for (const [old, now] of chillu) out = out.replaceAll(old, now);
  if (language === 'bn' || language === 'as') out = out.replaceAll('ত্\u200d', 'ৎ');
  out = out.replace(/[\u200b-\u200d\ufeff\u2060\u00ad]/g, '');
  if (language === 'as') out = out.replaceAll('র', 'ৰ');
  if (language === 'bn') out = out.replaceAll('ৰ', 'র').replaceAll('ৱ', 'ব');
  if (language === 'ml') out = out.replace(/\u0d46*\u0d4c|\u0d46+\u0d57/g, '\u0d57');
  return out.normalize('NFC');
}

export type IndicVoiceText = { words: string[]; /** Sentences: the characters to read, and the index of the written word each belongs to (-1: between words). */ sentences: { chars: string[]; from: number[] }[] };
const longest = 250;

/**
 * Prepares a text. `known` says which characters the voice reads; `english` gives an English word in the language's script. Words that cannot be read are an error that
 * names them, rather than being left out of the recording in silence.
 */
export function indicVoiceText(text: string, language: string, known: (char: string) => boolean, english: (word: string) => string | undefined): IndicVoiceText {
  const letters = indicNumbers[language]!.letters.split(' | '), words = text.normalize('NFC').split(/\s+/).filter(Boolean), unread = new Set<string>();
  const spellOut = (word: string) => [...word.toUpperCase()].map(letter => letters[letter.charCodeAt(0) - 65]).join(' ');
  const chars: string[] = [], from: number[] = [];
  const add = (char: string, word: number) => { if (char === ' ' && (!chars.length || chars.at(-1) === ' ')) return; chars.push(char); from.push(char === ' ' ? -1 : word); };
  words.forEach((written, index) => {
    const read = readNumbers(asciiDigits(spelling(written, language)), language)
      .replace(/[A-Za-z]+/g, word => { const capital = word === word.toUpperCase(); return ` ${capital && word.length < 4 && word !== 'I' ? spellOut(word) : english(word.toLowerCase()) ?? (capital ? spellOut(word) : (unread.add(word), ''))} `; })
      .replace(/ +(?=[,.?!।;:])/g, '');
    for (const char of read.normalize('NFC')) {
      if (char === ' ' || known(char)) add(char, index);
      else if (/[“”„«»]/.test(char)) add(known('"') ? '"' : ' ', index);
      else if (/[‘’]/.test(char)) add(known("'") ? "'" : ' ', index);
      else if (char === '…' || char === '॥' || char === '।') add('.', index);
      else if (/[;:–—-]/.test(char)) add(',', index);
      else if (/[\p{L}\p{N}]|[$€£%₹]/u.test(char)) unread.add(written);
      else if (!/\p{M}/u.test(char)) add(' ', index);
    }
    add(' ', index);
  });
  if (unread.size) throw new Error(`This voice cannot read ${[...unread].map(word => `"${word}"`).join(', ')}. Write it in the language's own letters, the way it is said.`);
  const sentences: IndicVoiceText['sentences'] = [];
  const keep = (start: number, end: number) => {
    while (start < end && chars[start] === ' ') start++;
    while (end > start && chars[end - 1] === ' ') end--;
    if (chars.slice(start, end).some(char => /\p{L}/u.test(char))) sentences.push({ chars: chars.slice(start, end), from: from.slice(start, end) });
  };
  for (let start = 0; start < chars.length;) {
    let end = start;
    while (end < chars.length && !(/[।?!.]/.test(chars[end]!) && chars[end + 1] === ' ')) end++;
    end = Math.min(chars.length, end + 1);
    while (end - start > longest) {
      const part = chars.slice(start, start + longest), cut = part.lastIndexOf(',') > 0 ? part.lastIndexOf(',') + 1 : part.lastIndexOf(' ') > 0 ? part.lastIndexOf(' ') : longest;
      keep(start, start + cut); start += cut;
    }
    keep(start, end); start = end;
  }
  if (!sentences.length) throw new Error('There is nothing to say in that text');
  return { words, sentences };
}
