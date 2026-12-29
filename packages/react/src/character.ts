// A drawn character that acts. A few whole drawings of one figure ("poses") are shown one at a time, and the mouth and the eyelids are drawn over them from the
// frame, so four drawings and a voice line are a talking shot. Nothing slides or fades between poses: as in hand-drawn animation, a pose is held, then changes at once.
// `mr character` cuts the drawings out and finds the face; `mr voice` gives the times of the words.
// The method (held poses, wind-up, overshoot, drawings on twos) follows claude-2D-animation by sanskarprajapati (MIT); the mouths and the code are our own.
import { createElement as h, useId, type CSSProperties, type ReactElement } from 'react';

export type MouthShape = 'rest' | 'flat' | 'smile' | 'uh' | 'eh' | 'ah' | 'oo' | 'oh' | 'ee' | 'fv' | 'l';
type Box = { x: number; y: number; w: number; h: number };
export type CharacterPose = { src: string; /** The same drawing without its mouth, for speaking. */ bare?: string; eyes?: Box[]; mouth?: Box; skin?: string; ink?: string };
/** What `mr character` writes: the size of the drawings and, for each pose, its picture and where its eyes and mouth are. */
export type CharacterSheet = { name: string; width: number; height: number; poses: Record<string, CharacterPose> };
export type SpokenWord = { text: string; start: number; end: number };

/** The pictures of a character for `config.assets`: `assets: [...characterAssets(theo)]`. */
export const characterAssets = (sheet: CharacterSheet) => Object.entries(sheet.poses).flatMap(([pose, { src, bare }]) => [
  { id: `${sheet.name}-${pose}`, type: 'image' as const, src }, ...(bare ? [{ id: `${sheet.name}-${pose}-bare`, type: 'image' as const, src: bare }] : [])]);

const sounds: [string, MouthShape][] = [
  ['th', 'l'], ['sh', 'oo'], ['ch', 'oo'], ['ph', 'fv'], ['oo', 'oo'], ['ou', 'oh'], ['ow', 'oh'], ['ee', 'ee'], ['ea', 'ee'], ['ai', 'eh'], ['ay', 'eh'], ['igh', 'ah'],
  ['m', 'flat'], ['b', 'flat'], ['p', 'flat'], ['f', 'fv'], ['v', 'fv'], ['w', 'oo'], ['q', 'oo'], ['j', 'oo'], ['l', 'l'], ['a', 'ah'], ['e', 'eh'], ['i', 'eh'], ['o', 'oh'], ['u', 'uh'],
  ['y', 'ee'], ['s', 'ee'], ['z', 'ee'], ['x', 'ee'], ['t', 'eh'], ['d', 'eh'], ['r', 'uh'], ['n', 'uh'], ['g', 'uh'], ['k', 'uh'], ['c', 'uh']];

/** The mouth shapes of one written word, in order. A word in another script opens and closes once a letter group: it moves with the voice, without knowing the sounds. */
export function mouthShapes(word: string): MouthShape[] {
  let left = word.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]/gu, '');
  if (!/[a-z]/.test(left)) return Array.from({ length: Math.max(1, Math.ceil([...left].length / 2)) }, (_, i) => (['ah', 'uh', 'oh', 'eh'] as const)[i % 4]!);
  left = left.replace(/[^a-z]/g, '');
  if (/[aeiouy][^aeiouy]+e$/.test(left)) left = left.slice(0, -1);   // the e of "one" and "come" is not said
  const shapes: MouthShape[] = [];
  while (left) {
    const [letters, shape] = sounds.find(([letters]) => left.startsWith(letters)) ?? [left[0]!, undefined];
    if (shape && shapes[shapes.length - 1] !== shape) shapes.push(shape);
    left = left.slice(letters.length);
  }
  return shapes.length ? shapes : ['uh'];
}

const STEP = 1 / 12;   // a new mouth at most 12 times a second: faster than that flickers
const TINY_GAP = 0.12;
/** The mouth for a moment of a spoken line, from the word times `mr voice` writes. `seconds` counts from where the audio starts. */
export function mouthAt(words: SpokenWord[], seconds: number): MouthShape {
  const at = Math.floor(seconds / STEP + 1e-6) * STEP;
  // The first mouth is there on the first sound, so a word may begin up to one step after `at`.
  let word: SpokenWord | undefined, next: SpokenWord | undefined;
  for (const candidate of words) { if (candidate.start < at + STEP / 2) word = candidate; else { next = candidate; break; } }
  if (!word || seconds < 0) return 'rest';
  const end = next && next.start - word.end < TINY_GAP ? next.start : word.end;
  if (at >= end) return 'rest';
  const all = mouthShapes(word.text), room = Math.max(1, Math.round((end - word.start) / STEP));
  const shapes = all.length <= room ? all : Array.from({ length: room }, (_, i) => all[Math.floor(i * all.length / room)]!);   // more sounds than there is time for: keep them evenly
  return shapes[Math.min(shapes.length - 1, Math.max(0, Math.floor((at - word.start + STEP / 2) / (end - word.start) * shapes.length)))]!;
}

/** How closed the eyes are at a moment: 0 open, 1 half, 2 closed. A blink takes a quarter of a second from each time given (seconds). */
export function blinkAt(seconds: number, blinks: number[]): 0 | 1 | 2 {
  const since = blinks.map(start => seconds - start + 1e-6).find(t => t >= 0 && t < 0.25);
  return since === undefined ? 0 : since < 1 / 12 || since >= 2 / 12 ? 1 : 2;
}

/** The swing after a pose lands, `seconds` after it: 1, back past 0, less, 0 within 0.75 s. Use it to tip and stretch the figure a little. */
export function settle(seconds: number): number {
  const drawing = Math.floor(seconds / STEP + 1e-6);
  return drawing < 0 || drawing > 8 ? 0 : 0.72 ** drawing * Math.cos(drawing * Math.PI * 0.84);
}

type MouthArt = { d: string; /** Where the teeth end (y), if they show. */ teeth?: number; tongue?: [number, number, number, number]; white?: boolean };
// Each mouth in a box 80 wide around its middle: a closed line, or an opening with teeth above and the tongue below.
const closed: Partial<Record<MouthShape, string>> = { flat: 'M-36,2 Q0,-5 36,-3', smile: 'M-36,-7 Q4,24 38,-14' };
const open: Partial<Record<MouthShape, MouthArt>> = {
  uh: { d: 'M-22,11 Q-23,-12 -2,-14 Q19,-13 25,10 Q2,15 -22,11 Z', teeth: -7, tongue: [8, 13, 15, 8] },
  eh: { d: 'M-36,11 Q-35,-13 2,-16 Q34,-15 39,8 Q4,17 -36,11 Z', teeth: -7, tongue: [8, 15, 24, 9] },
  ah: { d: 'M-34,20 Q-32,-24 0,-27 Q32,-25 36,17 Q2,30 -34,20 Z', teeth: -16, tongue: [6, 25, 25, 15] },
  oo: { d: 'M-13,0 A13,14 0 1 1 13,0 A13,14 0 1 1 -13,0 Z' },
  oh: { d: 'M-22,1 A22,24 0 1 1 22,1 A22,24 0 1 1 -22,1 Z', teeth: -15, tongue: [3, 22, 16, 10] },
  ee: { d: 'M-38,-9 Q0,-4 39,-15 Q36,16 4,19 Q-30,19 -38,-9 Z', white: true },
  fv: { d: 'M-32,2 Q0,-9 34,-3 Q20,10 -28,9 Z', white: true },
  l: { d: 'M-22,14 Q-23,-14 -1,-17 Q19,-16 25,12 Q2,19 -22,14 Z', teeth: -11, tongue: [4, 0, 11, 9] },
};

export type CharacterProps = {
  sheet: CharacterSheet;
  /** The drawing to show. Change it at once, on a word or a beat. */ pose: string;
  mouth?: MouthShape; /** 0 open, 1 half closed, 2 closed: `blinkAt(seconds, [1.2, 3.4])`. */ blink?: 0 | 1 | 2;
  /** Height in pixels (default: the drawing's own). */ height?: number;
  /** Turns the figure to face the other way. */ flip?: boolean;
  /** Tips the mouth with the head, in degrees. */ mouthTilt?: number; /** Size of the drawn-on mouth against the one in the drawing (default 1.15). */ mouthScale?: number;
  /** The mouth's inside, teeth and tongue. */ mouthColors?: { inside?: string; teeth?: string; tongue?: string };
  style?: CSSProperties;
};

/** One drawing of a character with the mouth and eyelids of this frame. Place it with `style` (position, left, top, transform). */
export function Character({ sheet, pose, mouth = 'rest', blink = 0, height, flip = false, mouthTilt = 0, mouthScale = 1.15, mouthColors, style }: CharacterProps): ReactElement {
  const clip = `mouth${useId().replace(/[^\w-]/g, '')}`, drawing = sheet.poses[pose];
  if (!drawing) throw new Error(`${sheet.name} has no pose "${pose}": it has ${Object.keys(sheet.poses).join(', ')}`);
  const tall = height ?? sheet.height, wide = tall * sheet.width / sheet.height, ink = drawing.ink ?? '#141011', skin = drawing.skin ?? '#ffffff';
  const says = drawing.bare && drawing.mouth && mouth !== 'rest' ? mouth : undefined, art = says ? open[says] : undefined, line = says ? closed[says] : undefined;
  const inside = mouthColors?.inside ?? ink, teeth = mouthColors?.teeth ?? '#ffffff', tongue = mouthColors?.tongue ?? '#d9685f';
  const width = drawing.mouth ? Math.max(drawing.mouth.w, (drawing.eyes?.length === 2 ? Math.abs(drawing.eyes[0]!.x - drawing.eyes[1]!.x) * 0.68 : 0)) : 0, unit = width / 72 * mouthScale;
  return h('div', { 'data-character': sheet.name, style: { position: 'relative', width: wide, height: tall, ...style } },
    h('div', { style: { position: 'absolute', inset: 0, ...(flip ? { transform: 'scaleX(-1)' } : {}) } },
      h('img', { src: `${sheet.name}-${pose}${says ? '-bare' : ''}`, style: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' } }),
      h('svg', { width: wide, height: tall, viewBox: `0 0 ${sheet.width} ${sheet.height}`, style: { position: 'absolute', left: 0, top: 0, overflow: 'visible' } },
        blink > 0 && drawing.eyes?.map((eye, i) => h('g', { key: i },
          h('ellipse', { cx: eye.x, cy: eye.y, rx: eye.w / 2 + eye.w * 0.3, ry: eye.h / 2 + eye.h * 0.1, fill: skin }),
          blink === 1 ? h('ellipse', { cx: eye.x, cy: eye.y + eye.h * 0.17, rx: eye.w / 2, ry: eye.h * 0.25, fill: ink })
            : h('path', { d: `M${eye.x - eye.w * 0.95} ${eye.y + eye.h * 0.17} Q${eye.x} ${eye.y + eye.h * 0.45} ${eye.x + eye.w * 0.95} ${eye.y + eye.h * 0.17}`, fill: 'none', stroke: ink, strokeWidth: eye.w * 0.4, strokeLinecap: 'round' }))),
        says && h('g', { transform: `translate(${drawing.mouth!.x} ${drawing.mouth!.y}) rotate(${mouthTilt}) scale(${unit})` },
          line && h('path', { d: line, fill: 'none', stroke: ink, strokeWidth: 6, strokeLinecap: 'round' }),
          art && h('clipPath', { id: clip }, h('path', { d: art.d })),
          art && h('path', { d: art.d, fill: art.white ? teeth : inside }),
          art && h('g', { clipPath: `url(#${clip})` },
            art.teeth !== undefined && h('rect', { x: -50, y: -40, width: 100, height: art.teeth + 40, fill: teeth }),
            art.tongue && h('ellipse', { cx: art.tongue[0], cy: art.tongue[1], rx: art.tongue[2], ry: art.tongue[3], fill: tongue })),
          art && h('path', { d: art.d, fill: 'none', stroke: ink, strokeWidth: 5, strokeLinejoin: 'round' })))));
}
