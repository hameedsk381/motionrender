import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { blinkAt, Character, characterAssets, mouthAt, mouthShapes, settle, type CharacterSheet } from '@ove/react';
import { clearPage, findFace, groundOf, keyOut, withoutMouth, type Picture } from '../../packages/cli/src/cut-out';

const sheet: CharacterSheet = { name: 'theo', width: 200, height: 100, poses: {
  talk: { src: 'assets/theo/talk.png', bare: 'assets/theo/talk-bare.png', eyes: [{ x: 80, y: 40, w: 4, h: 10 }, { x: 110, y: 40, w: 4, h: 10 }], mouth: { x: 95, y: 60, w: 20, h: 6 }, skin: '#ffe0c0', ink: '#101010' },
  dip: { src: 'assets/theo/dip.png' } } };
const draw = (props: object) => renderToStaticMarkup(createElement(Character, { sheet, pose: 'talk', ...props } as any));

describe('the mouth follows the words', () => {
  it('reads shapes from spelling, and moves for a word it cannot read', () => {
    expect(mouthShapes('my')).toEqual(['flat', 'ee']);
    expect(mouthShapes('Boom!')).toEqual(['flat', 'oo', 'flat']);
    expect(mouthShapes('one')).toEqual(['oh', 'uh']);
    expect(mouthShapes('నమస్కారం').length).toBeGreaterThan(1);
    expect(mouthShapes('…')).toHaveLength(1);
  });
  it('rests before, after and in a real pause, and not in the tiny gaps between words', () => {
    const words = [{ text: 'All', start: 0.5, end: 0.8 }, { text: 'my', start: 0.85, end: 1.1 }, { text: 'food', start: 2, end: 2.4 }];
    for (const at of [-1, 0, 0.3, 1.5, 2.6]) expect(mouthAt(words, at), String(at)).toBe('rest');
    for (const at of [0.5, 0.82, 1, 2.1]) expect(mouthAt(words, at), String(at)).not.toBe('rest');
    expect(mouthAt([], 1)).toBe('rest');
  });
  it('changes at most every second frame at 24 fps', () => {
    const words = [{ text: 'extraordinarily', start: 0, end: 0.6 }], seen = Array.from({ length: 14 }, (_, f) => mouthAt(words, f / 24));
    for (let f = 0; f < 14; f += 2) expect(seen[f + 1]).toBe(seen[f]);
    expect(new Set(seen).size).toBeGreaterThan(2);
  });
});

it('blinks in a quarter of a second, and swings to rest after a landing', () => {
  expect(Array.from({ length: 8 }, (_, f) => blinkAt(1 + (f - 1) / 24, [1]))).toEqual([0, 1, 1, 2, 2, 1, 1, 0]);
  expect(settle(-0.1)).toBe(0); expect(settle(0)).toBe(1); expect(settle(0.1)).toBeLessThan(0); expect(settle(1)).toBe(0);
});

describe('Character', () => {
  it('shows the drawing as it is at rest, and without its mouth when it speaks', () => {
    expect(draw({})).toContain('src="theo-talk"');
    const speaking = draw({ mouth: 'ah', blink: 2 });
    expect(speaking).toContain('src="theo-talk-bare"');
    expect(speaking).toContain('clipPath');
    expect(speaking).toContain('fill="#ffe0c0"');   // the eyelids are the colour of the skin
    expect(draw({ pose: 'dip', mouth: 'ah', blink: 2 })).toContain('src="theo-dip"');
  });
  it('declares its pictures, and names the poses it has when asked for another', () => {
    expect(characterAssets(sheet).map(asset => asset.id)).toEqual(['theo-talk', 'theo-talk-bare', 'theo-dip']);
    expect(() => draw({ pose: 'run' })).toThrow(/talk, dip/);
  });
});

// A round face with two oval eyes, a line for a mouth and a ring-shaped arm, drawn on a flat ground.
const W = 240, H = 240;
function figure(ground: [number, number, number]): Picture {
  const data = new Uint8Array(W * H * 4), put = (x: number, y: number, c: number[]) => data.set([...c, 255], (y * W + x) * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const r = Math.hypot(x - 100, y - 110), arm = Math.hypot(x - 195, y - 110), eye = (cx: number) => ((x - cx) / 5) ** 2 + ((y - 95) / 11) ** 2 < 1;
    put(x, y, r < 70 ? (r > 65 || eye(80) || eye(120) || (Math.abs(x - 100) < 18 && Math.abs(y - 135) < 3) ? [10, 8, 9] : [250, 251, 250]) : arm < 30 ? (arm > 25 || arm < 14 && arm > 9 ? [10, 8, 9] : arm > 13 ? [250, 251, 250] : ground) : ground);
  }
  return { data, width: W, height: H };
}
const alpha = ({ data }: Picture, x: number, y: number) => data[(y * W + x) * 4 + 3];

describe('cutting a drawing out', () => {
  it('takes a flat colour away everywhere, gaps included', () => {
    const picture = figure([0, 255, 0]); const ground = groundOf(picture);
    expect(ground).toEqual([0, 255, 0]);
    keyOut(picture, ground as [number, number, number]);
    expect([alpha(picture, 3, 3), alpha(picture, 195, 110), alpha(picture, 100, 70)]).toEqual([0, 0, 255]);
  });
  it('takes a white page away from outside only, and from the gaps it is told of', () => {
    const picture = figure([255, 255, 255]); expect(groundOf(picture)).toBe('white'); clearPage(picture);
    expect([alpha(picture, 3, 3), alpha(picture, 195, 110), alpha(picture, 100, 70)]).toEqual([0, 255, 255]);
    const told = figure([255, 255, 255]); clearPage(told, [[195, 110]]); expect(alpha(told, 195, 110)).toBe(0);
  });
  it('finds the eyes and the mouth, and paints the mouth over', () => {
    const picture = figure([0, 255, 0]); keyOut(picture, [0, 255, 0]);
    const found = findFace(picture)!;
    expect(found.face.eyes.map(eye => Math.round(eye.x))).toEqual([80, 120]);
    expect(found.face.mouth!.x).toBeCloseTo(100, 0); expect(found.face.mouth!.y).toBeCloseTo(135, 0);
    const bare = withoutMouth(picture, found.face, found.mouthCells);
    expect(bare.data[(135 * W + 100) * 4]).toBeGreaterThan(240);
    expect(picture.data[(135 * W + 100) * 4]).toBeLessThan(20);   // the drawing itself is not changed
    // A nose between the eyes, in another colour, is not taken for the skin.
    const nosed = figure([0, 255, 0]); keyOut(nosed, [0, 255, 0]);
    for (let y = 85; y < 110; y++) for (let x = 97; x < 104; x++) nosed.data.set([160, 96, 58], (y * W + x) * 4);
    expect(findFace(nosed)!.face.skin).toBe('#fafbfa');
    expect(findFace({ data: new Uint8Array(W * H * 4).fill(255), width: W, height: H })).toBeUndefined();
  });
});
