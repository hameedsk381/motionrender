import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Captions, KenBurns } from '@ove/react';
import { builtinFontFaces } from '@ove/graphics';
import { initReel, planReel } from '../../packages/cli/src/reel-command';

// A faceless short: pictures under a narration, with word-timed pop captions. These cover the pieces that need no network: the timing plan, the starter, the
// caption and picture components, and the Telugu font.
const shared = (globalThis as any).__oveReact as { frame: any; config: any };
const config = { id: 't', width: 1080, height: 1920, fps: 30, durationInFrames: 150 };
const at = (frame: number, node: ReactNode) => renderToStaticMarkup(createElement(shared.config.Provider, { value: config }, createElement(shared.frame.Provider, { value: frame }, node)));
const words = [{ text: 'పానీ', start: 0.1, end: 0.5 }, { text: 'పూరీ', start: 0.5, end: 0.9 }, { text: 'లాభం', start: 0.9, end: 1.4 }];
const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });

describe('planReel', () => {
  it('cuts the lines end to end with a gap, and keeps a tail on the last one', () => {
    const plan = planReel([{ audio: 'a.wav', seconds: 3, words: [] }, { audio: 'b.wav', seconds: 2, words: [] }], 30, 6, 12);
    expect(plan.lines.map(line => [line.start, line.frames])).toEqual([[0, 96], [96, 72]]);
    expect(plan.totalFrames).toBe(168);
  });
});

describe('initReel', () => {
  it('starts a Telugu sample for a Telugu voice and an English one otherwise', async () => {
    const telugu = mkdtempSync(join(tmpdir(), 'reel-te-')), english = mkdtempSync(join(tmpdir(), 'reel-en-')); dirs.push(telugu, english);
    await initReel(telugu, { voice: 'te-IN-ShrutiNeural' }); await initReel(english, { voice: 'en-US-AriaNeural', format: 'landscape' });
    const te = JSON.parse(readFileSync(join(telugu, 'reel.json'), 'utf8')), en = JSON.parse(readFileSync(join(english, 'reel.json'), 'utf8'));
    expect(te.voice).toBe('te-IN-ShrutiNeural'); expect(te.lines[0].say).toMatch(/[ఀ-౿]/);
    expect(en.voice).toBe('en-US-AriaNeural'); expect(en.lines[0].say).toMatch(/street food/i); expect(en.format).toBe('landscape');
    expect(readFileSync(join(telugu, 'video.tsx'), 'utf8')).toContain('KenBurns');
  });
});

describe('initReel 3d', () => {
  it('starts the 3D explainer: a scene, a camera for every line, and unknown templates refused', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'reel-3d-')); dirs.push(dir);
    await initReel(dir, { template: '3d' });
    const reel = JSON.parse(readFileSync(join(dir, 'reel.json'), 'utf8'));
    expect(readFileSync(join(dir, 'scene.tsx'), 'utf8')).toContain('motionrender/three');
    expect(reel.lines.length).toBeGreaterThanOrEqual(4);
    for (const line of reel.lines) { expect(line.camera.from.pos).toHaveLength(3); expect(line.camera.from.look).toHaveLength(3); }
    await expect(initReel(join(dir, 'x'), { template: 'hologram' })).rejects.toThrow(/Unknown --template/);
  });
});

describe('Captions pop', () => {
  it('scales only the word being said and keeps the others at full size', () => {
    const html = at(18, createElement(Captions, { words, variant: 'pop', outline: '#000', size: 70 }));   // 0.6 s: the second word has just started
    const spans = [...html.matchAll(/<span style="([^"]*)">/g)].map(match => match[1]!);
    expect(spans).toHaveLength(3);
    expect(spans[0]).not.toMatch(/scale/);
    expect(spans[1]).toMatch(/scale\(1\.\d+\)/);
    expect(html).toContain('-webkit-text-stroke');
  });
  it('is unchanged for the plain variant', () => { expect(at(18, createElement(Captions, { words }))).not.toMatch(/scale\(/); });
});

describe('KenBurns', () => {
  it('pushes in over its frames and holds at the end', () => {
    const scale = (frame: number) => Number(/scale\(([\d.]+)\)/.exec(at(frame, createElement(KenBurns, { src: 'shot0', frames: 100, from: 1, to: 1.2, ease: false })))![1]);
    expect(scale(0)).toBeCloseTo(1, 3); expect(scale(50)).toBeCloseTo(1.1, 3); expect(scale(100)).toBeCloseTo(1.2, 3); expect(scale(140)).toBeCloseTo(1.2, 3);
  });
});

describe('Telugu text', () => {
  it('has a bundled font, reachable from the families a video usually sets', () => {
    const telugu = builtinFontFaces.filter(face => face.file.includes('noto-sans-telugu-telugu'));
    for (const family of ['Noto Sans Telugu', 'Inter', 'Space Grotesk', 'Manrope']) expect(telugu.map(face => face.family), family).toContain(family);
    expect(telugu.every(face => /U\+0C00-0C7F/.test(face.unicodeRange))).toBe(true);
  });
});
