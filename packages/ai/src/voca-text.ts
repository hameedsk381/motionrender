// Telugu and Hindi words to the sounds the Tiny Voca voice reads. The Telugu rules were written here from how the script is spelled and compared with the sounds
// the voice was trained on; the Hindi rules are converted from Tiny Voca's own (tiny_voca/text.py, RL10x, Apache-2.0). No GPL program is used.

/** The voice's symbols in the order of its table. */
export const vocaSymbols: readonly string[] = [
  '<pad>', '<bos>', '<eos>', '<sp>', '<unk>', ',', '.', '?', '!', ';', ':', '"', "'", '(', ')', '—', '…',
  'k', 'kʰ', 'ɡ', 'ɡʱ', 'ŋ', 'tʃ', 'tʃʰ', 'dʒ', 'dʒʱ', 'ɲ', 'ʈ', 'ʈʰ', 'ɖ', 'ɖʱ', 'ɳ', 't̪', 't̪ʰ', 'd̪', 'd̪ʱ', 'n', 'p', 'pʰ', 'b', 'bʱ', 'm', 'j', 'ɾ', 'l', 'ʋ', 'ʃ', 'ʂ', 's', 'ɦ', 'ɽ', 'ɽʱ', 'q', 'x', 'ɣ', 'z', 'f', 'ʒ', 'ə', 'aː', 'ɪ', 'iː', 'ʊ', 'uː', 'eː', 'ɛː', 'oː', 'ɔː', 'æ', 'ɔ', 'r', 'ɭ', 'ɻ', 'ɠ', 'ʄ', 'ɗ', 'ɓ', 'a', 'e', 'o', 'ʌ', 'ʉ', 'ɨ', 'ɛ',
];
export const vocaVowels: ReadonlySet<string> = new Set(['ə', 'aː', 'ɪ', 'iː', 'ʊ', 'uː', 'eː', 'ɛː', 'oː', 'ɔː', 'æ', 'ɔ', 'a', 'e', 'o', 'ʌ', 'ʉ', 'ɨ', 'ɛ']);
export type VocaSound = { sound: string; nasal: boolean };
const plain = (sound: string): VocaSound => ({ sound, nasal: false });

// ---- Telugu ----
const teConsonants: Record<string, string> = {
  క: 'k', ఖ: 'kʰ', గ: 'ɡ', ఘ: 'ɡʱ', ఙ: 'ŋ', చ: 'tʃ', ఛ: 'tʃʰ', జ: 'dʒ', ఝ: 'dʒʱ', ఞ: 'n', ట: 'ʈ', ఠ: 'ʈʰ', డ: 'ɖ', ఢ: 'ɖʱ', ణ: 'ɳ',
  త: 't̪', థ: 't̪ʰ', ద: 'd̪', ధ: 'd̪ʱ', న: 'n', ప: 'p', ఫ: 'pʰ', బ: 'b', భ: 'bʱ', మ: 'm', య: 'j', ర: 'r', ఱ: 'r', ల: 'l', ళ: 'ɭ', వ: 'ʋ', శ: 'ʃ', ష: 'ʂ', స: 's', హ: 'ɦ',
};
const teVowels: Record<string, string[]> = {
  అ: ['a'], ఆ: ['aː'], ఇ: ['ɪ'], ఈ: ['iː'], ఉ: ['ʊ'], ఊ: ['uː'], ఋ: ['r', 'ʊ'], ఎ: ['e'], ఏ: ['eː'], ఐ: ['a', 'ɪ'], ఒ: ['o'], ఓ: ['oː'], ఔ: ['a', 'ʊ'],
};
const teSigns: Record<string, string[]> = {
  'ా': ['aː'], 'ి': ['ɪ'], 'ీ': ['iː'], 'ు': ['ʊ'], 'ూ': ['uː'], 'ృ': ['r', 'ʊ'], 'ె': ['e'], 'ే': ['eː'], 'ై': ['a', 'ɪ'], 'ొ': ['o'], 'ో': ['oː'], 'ౌ': ['a', 'ʊ'],
};
export function teluguSounds(word: string): VocaSound[] {
  const out: string[] = [], chars = [...word.normalize('NFC')];
  for (let i = 0; i < chars.length; i++) {
    const char = chars[i]!, next = chars[i + 1];
    if (char === 'జ' && next === '్' && chars[i + 2] === 'ఞ') { out.push('ɡ'); i++; continue; }   // జ్ఞానం is said gnaanam
    if (teConsonants[char]) {
      out.push(teConsonants[char]!);
      if (next === '్') i++; else if (next && teSigns[next]) { out.push(...teSigns[next]!); i++; } else out.push('a');
    } else if (teVowels[char] ?? teSigns[char]) out.push(...(teVowels[char] ?? teSigns[char])!);
    else if (char === 'ం') out.push('n');   // the recordings were labelled so before every letter; the voice itself says m before p and b
    else if (char === 'ః') out.push('ɦ');
  }
  return out.map(plain);
}

// ---- Hindi ----
const hiConsonants: Record<string, string> = {
  क: 'k', ख: 'kʰ', ग: 'ɡ', घ: 'ɡʱ', ङ: 'ŋ', च: 'tʃ', छ: 'tʃʰ', ज: 'dʒ', झ: 'dʒʱ', ञ: 'ɲ', ट: 'ʈ', ठ: 'ʈʰ', ड: 'ɖ', ढ: 'ɖʱ', ण: 'ɳ', त: 't̪', थ: 't̪ʰ', द: 'd̪', ध: 'd̪ʱ', न: 'n',
  प: 'p', फ: 'pʰ', ब: 'b', भ: 'bʱ', म: 'm', य: 'j', र: 'ɾ', ल: 'l', व: 'ʋ', श: 'ʃ', ष: 'ʂ', स: 's', ह: 'ɦ', ळ: 'l', ऱ: 'ɾ', ऴ: 'l', ॻ: 'ɠ', ॼ: 'ʄ', ॾ: 'ɗ', ॿ: 'ɓ',
};
const hiDotted: Record<string, string> = { क: 'q', ख: 'x', ग: 'ɣ', ज: 'z', फ: 'f', ड: 'ɽ', ढ: 'ɽʱ', झ: 'ʒ', न: 'n', र: 'ɾ', य: 'j', ल: 'l' };
const hiVowels: Record<string, string[]> = {
  अ: ['ə'], आ: ['aː'], इ: ['ɪ'], ई: ['iː'], उ: ['ʊ'], ऊ: ['uː'], ऋ: ['ɾ', 'ɪ'], ॠ: ['ɾ', 'iː'], ए: ['eː'], ऐ: ['ɛː'], ओ: ['oː'], औ: ['ɔː'], ऍ: ['æ'], ऑ: ['ɔ'], ऎ: ['eː'], ऒ: ['oː'], ऌ: ['l', 'ɪ'],
};
const hiSigns: Record<string, string[]> = {
  'ा': ['aː'], 'ि': ['ɪ'], 'ी': ['iː'], 'ु': ['ʊ'], 'ू': ['uː'], 'ृ': ['ɾ', 'ɪ'], 'ॄ': ['ɾ', 'iː'], 'े': ['eː'], 'ै': ['ɛː'], 'ो': ['oː'], 'ौ': ['ɔː'], 'ॅ': ['æ'], 'ॉ': ['ɔ'], 'ॆ': ['eː'], 'ॊ': ['oː'], 'ॢ': ['l', 'ɪ'],
};
const short = new Set(['ə', 'ɪ', 'ʊ', 'æ', 'ɔ']), vowels = new Set(['ə', 'aː', 'ɪ', 'iː', 'ʊ', 'uː', 'eː', 'ɛː', 'oː', 'ɔː', 'æ', 'ɔ']);
/** The nasal a dot (anusvara) stands for before each kind of stop. */
const nasalBefore = new Map([['ŋ', 'k kʰ ɡ ɡʱ q x ɣ'], ['ɲ', 'tʃ tʃʰ dʒ dʒʱ'], ['ɳ', 'ʈ ʈʰ ɖ ɖʱ'], ['n', 't̪ t̪ʰ d̪ d̪ʱ'], ['m', 'p pʰ b bʱ']].flatMap(([nasal, stops]) => stops!.split(' ').map(stop => [stop, nasal!] as const)));
/** One written unit: a consonant with what follows it, or a vowel. `nasal`: 1 for a dot, 2 for a moon-dot. */
type Unit = { consonant?: string; vowel?: string[]; nasal: number; silent?: boolean };

function hindiUnits(word: string): Unit[] {
  const units: Unit[] = [], chars = [...word];
  const marks = (at: number, unit: Unit): number => {
    let i = at, now = unit;
    for (; 'ंँः'.includes(chars[i] ?? ' '); i++) {
      if (chars[i] === 'ः') { units.push(now); now = { consonant: 'ɦ', nasal: 0, silent: true }; } else now.nasal = Math.max(now.nasal, chars[i] === 'ँ' ? 2 : 1);
    }
    units.push(now); return i;
  };
  for (let i = 0; i < chars.length;) {
    const char = chars[i]!;
    if (hiConsonants[char]) {
      const unit: Unit = { consonant: hiConsonants[char]!, nasal: 0 }; i++;
      if (chars[i] === '़') { unit.consonant = hiDotted[char] ?? unit.consonant!; i++; }
      if (chars[i] === '्') { unit.silent = true; i++; } else if (hiSigns[chars[i] ?? '']) { unit.vowel = hiSigns[chars[i]!]!; i++; }
      i = marks(i, unit);
    } else if (hiVowels[char]) i = marks(i + 1, { vowel: hiVowels[char]!, nasal: 0 });
    else {
      if (hiSigns[char]) units.push({ vowel: hiSigns[char]!, nasal: 0 }); else if ('ंँ'.includes(char) && units.length) units.at(-1)!.nasal = char === 'ँ' ? 2 : 1;
      i++;
    }
  }
  return units;
}

export function hindiSounds(word: string): VocaSound[] {
  const units = hindiUnits(word.normalize('NFC').replaceAll('ॲ', 'ऍ').replaceAll('ऩ', 'न')), inherent = units.map(unit => Boolean(unit.consonant) && !unit.vowel && !unit.silent), keep = [...inherent];
  const voiced = (k: number) => Boolean(units[k]?.vowel) || Boolean(keep[k]), last = units.length - 1;
  // The unwritten vowel is not said at the end of a word, nor between a vowel and a consonant that has one, unless three consonants would meet.
  if (units[last]?.consonant && inherent[last] && !units[last]!.nasal && units.filter((_, k) => voiced(k)).length > 1) keep[last] = false;
  for (let k = last - 1; k > 0; k--) {
    if (!keep[k] || units[k]!.nasal || !voiced(k - 1) || !units[k + 1]!.consonant || !voiced(k + 1)) continue;
    keep[k] = false; let run = 0;
    if (units.some((_, m) => (run = voiced(m) ? 0 : run + 1) >= 3)) keep[k] = true;
  }
  const said: { sound: string; mark: number }[] = [];
  units.forEach((unit, k) => {
    if (unit.consonant) said.push({ sound: unit.consonant, mark: 0 });
    for (const sound of unit.vowel ?? (keep[k] ? ['ə'] : [])) said.push({ sound, mark: 0 });
    if (unit.nasal && said.length) said.at(-1)!.mark = unit.nasal;
  });
  const out: VocaSound[] = [];
  said.forEach(({ sound, mark }, k) => {
    const nasal = nasalBefore.get(said[k + 1]?.sound ?? '');
    if (mark && vowels.has(sound)) { if (mark === 1 && short.has(sound) && nasal) out.push(plain(sound), plain(nasal)); else out.push({ sound, nasal: true }); }
    else { out.push(plain(sound)); if (mark && nasal) out.push(plain(nasal)); }
  });
  // ज्ञ is said gy
  return out.map(({ sound, nasal }, k) => (sound === 'dʒ' && out[k + 1]?.sound === 'ɲ' ? plain('ɡ') : sound === 'ɲ' && out[k - 1]?.sound === 'dʒ' ? plain('j') : { sound, nasal }));
}
