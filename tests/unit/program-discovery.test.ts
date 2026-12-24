import { describe, expect, it } from 'vitest';
import { createElement as h, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AbsoluteFill, Audio, Captions, EngineLayer, Loop, Model, Sequence, Series, Video, useCurrentFrame } from '@ove/react';
import { buildManifest, captionCues, clipsToLayers, sceneCuts, scanMedia, type Discovered, type MediaClip } from '@ove/program';

// A video's sound, footage, captions and scenes are found by ONE render that shows every Sequence's children, and that answer is checked against ordinary renders;
// where the two disagree the build looks at every frame instead. These build small trees and compare the two ways of finding the same thing.
const shared = (globalThis as any).__oveReact as { frame: any; config: any; discover?: Discovered };
const TOTAL = 120, defaults = { width: 640, height: 360 };
const config = { id: 't', width: 640, height: 360, fps: 30, durationInFrames: TOTAL };
const at = (frame: number, node: ReactNode) => renderToStaticMarkup(h(shared.config.Provider, { value: config }, h(shared.frame.Provider, { value: frame }, node)));
const source = (node: ReactNode) => ({
  render: (frame: number) => at(frame, node),
  discover: () => { const found: Discovered = { clips: [], captions: [], markers: [] }; shared.discover = found; try { at(0, node); } finally { shared.discover = undefined; } return found; },
});
/** A clip as a comparable value: every field, in a fixed order. */
const plain = (clips: MediaClip[]) => clips.map(c => JSON.stringify(c, Object.keys(c).sort())).sort();
const scanned = (node: ReactNode) => scanMedia(f => at(f, node), TOTAL, defaults).clips;

describe('discovery finds what scanning every frame finds', () => {
  const trees: [string, ReactNode][] = [
    ['sound in a timed Sequence, and one at the top', h('div', null, h(Audio, { src: 'bed.wav', volume: 0.4 }), h(Sequence, { from: 30, durationInFrames: 60 }, h(Audio, { src: 'hit.wav', startFrom: 5 })))],
    ['a Series of named scenes, each with its own sound', h(Series, null, h(Series.Sequence, { durationInFrames: 40, name: 'Intro' }, h(Audio, { src: 'a.wav' })), h(Series.Sequence, { durationInFrames: 50, name: 'Body' }, h(Audio, { src: 'b.wav', playbackRate: 1.5 })))],
    ['a Loop: each pass its own clip', h(Loop, { durationInFrames: 30 }, h(Audio, { src: 'tick.wav' }))],
    ['a Loop with a number of times, inside a Sequence', h(Sequence, { from: 10 }, h(Loop, { durationInFrames: 25, times: 3 }, h(Audio, { src: 'tick.wav' })))],
    ['a timed AbsoluteFill', h(AbsoluteFill, { from: 15, durationInFrames: 20 }, h(Audio, { src: 'x.wav' }))],
    ['a Sequence inside a Sequence: the windows meet', h(Sequence, { from: 20, durationInFrames: 50 }, h(Sequence, { from: 30, durationInFrames: 80 }, h(Audio, { src: 'n.wav' })))],
    ['footage with a fixed box, front and back', h(Sequence, { from: 0, durationInFrames: 80 }, h(Video, { src: 'clip.mp4', left: 40, top: 20, width: 300, height: 200, radius: 12 }), h(Video, { src: 'clip.mp4', layer: 'front', muted: true, name: 'front' }))],
    ['two unnamed sounds with the same source in one Sequence', h(Sequence, { from: 10, durationInFrames: 30 }, h(Audio, { src: 'same.wav' }), h(Audio, { src: 'same.wav' }))],
    ['a 3D model, turning, in a box, and one in front', h(Sequence, { from: 10, durationInFrames: 50 }, h(Model, { src: 'part.glb', spin: 45, pitch: -20, zoom: 1.2 }), h(Model, { src: 'logo.glb', left: 20, top: 20, width: 100, height: 100, layer: 'front', name: 'logo' }))],
    ['a shader whose code has quotes, angle brackets and ampersands', h(Sequence, { from: 5, durationInFrames: 40 }, h(EngineLayer, { type: 'shader', fragment: "void main() { float a = 1.0 < 2.0 && 3.0 > 2.0 ? 1.0 : 0.0; gl_FragColor = vec4(a, 0.0, 0.0, 1.0); } // it's \"x\" & y", width: 100, height: 100 }))],
    ['footage with a matte (a cut-out, inverted, from a picture)', h(Sequence, { from: 5, durationInFrames: 60 }, h(Video, { src: 'clip.mp4', matte: { src: 'cutout.mp4', mode: 'luma' } }), h(Video, { src: 'b.mp4', left: 10, top: 10, width: 100, height: 100, matte: { src: 'm.png', mode: 'alpha', invert: true, type: 'image' } }))],
  ];
  for (const [name, node] of trees) {
    it(name, () => {
      const result = buildManifest(source(node), TOTAL, defaults);
      expect(result.mode, result.note).toBe('discovery');
      expect(plain(result.manifest.media)).toEqual(plain(scanned(node)));
      expect(JSON.stringify(clipsToLayers(result.manifest.media))).toBe(JSON.stringify(clipsToLayers(scanned(node))));
    });
  }
});

describe('a matte on footage reaches the video layer', () => {
  it('becomes a matte on the layer, which the composition turns into a masking group', () => {
    const node = h(Video, { src: 'clip.mp4', matte: { src: 'cutout.mp4', mode: 'luma', invert: true } });
    const { manifest } = buildManifest(source(node), TOTAL, defaults);
    expect(manifest.media[0]!.matte).toEqual({ src: 'cutout.mp4', mode: 'luma', invert: true });
    expect(clipsToLayers(manifest.media).video[0]).toMatchObject({ type: 'video', src: 'clip.mp4', matte: { src: 'cutout.mp4', mode: 'luma', invert: true } });
  });
});

describe('discovery that cannot be trusted falls back to every frame, and says so', () => {
  it('sound shown only after some frame', () => {
    const Late = () => (useCurrentFrame() > 40 ? h(Audio, { src: 'late.wav' }) : null);
    const result = buildManifest(source(h(Late)), TOTAL, defaults);
    expect(result.mode).toBe('scan');
    expect(result.note).toMatch(/depends on the frame/);
    expect(result.manifest.media).toHaveLength(1);
    expect(result.manifest.media[0]).toMatchObject({ src: 'late.wav', from: 41, to: TOTAL });
  });
  it('footage whose box moves', () => {
    const Moving = () => h(Video, { src: 'clip.mp4', left: useCurrentFrame() * 2, top: 10, width: 200, height: 100 });
    const result = buildManifest(source(h(Moving)), TOTAL, defaults);
    expect(result.mode).toBe('scan');
    expect(result.manifest.media[0]!.motion?.map(m => m.property)).toEqual(['x']);
  });
  it('a loop with too many passes to list', () => {
    const long = { ...config, durationInFrames: 6000 }, node = h(Loop, { durationInFrames: 1 }, h(Audio, { src: 'tick.wav' }));
    const at6000 = (frame: number) => renderToStaticMarkup(h(shared.config.Provider, { value: long }, h(shared.frame.Provider, { value: frame }, node)));
    const discover = () => { const found: Discovered = { clips: [], captions: [], markers: [] }; shared.discover = found; try { at6000(0); } finally { shared.discover = undefined; } return found; };
    const result = buildManifest({ render: at6000, discover }, 6000, defaults);
    expect(result.mode).toBe('scan');
    expect(result.note).toMatch(/Loop/);
  });
});

describe('what discovery finds beside sound and footage', () => {
  it('lists captions with the clock their words count from, and named scenes with their frames', () => {
    const words = [{ text: 'Hello', start: 0, end: 0.4 }, { text: 'there', start: 0.4, end: 0.9 }];
    const node = h(Series, null, h(Series.Sequence, { durationInFrames: 50, name: 'Hook' }, h(Captions, { words })), h(Series.Sequence, { durationInFrames: 70, name: 'Close' }, null));
    const { manifest, mode } = buildManifest(source(node), TOTAL, defaults);
    expect(mode).toBe('discovery');
    expect(manifest.markers).toEqual([{ kind: 'scene', label: 'Hook', from: 0, to: 50 }, { kind: 'scene', label: 'Close', from: 50, to: 120 }]);
    expect(manifest.captions).toEqual([{ id: 'captions-1', from: 0, to: 50, clockStart: 0, maxWords: 5, words }]);
  });
  it('does nothing outside discovery: components draw as before', () => {
    expect(shared.discover).toBeUndefined();
    expect(at(10, h(Sequence, { from: 30 }, h('b', null, 'late')))).toBe('');
    expect(at(40, h(Sequence, { from: 30 }, h('b', null, 'late')))).toContain('late');
  });

  it('turns captions into lines in the whole video (for a subtitle file and review) and scenes into cuts', () => {
    const words = [{ text: 'Short', start: 0, end: 0.4 }, { text: 'links.', start: 0.4, end: 0.9 }, { text: 'Next', start: 1.0, end: 1.4 }, { text: 'one', start: 1.4, end: 2.5 }];
    const node = h(Series, null, h(Series.Sequence, { durationInFrames: 30, name: 'A' }, null), h(Series.Sequence, { durationInFrames: 60, name: 'B' }, h(Captions, { words, maxWords: 2 })));
    const { manifest } = buildManifest(source(node), TOTAL, defaults);
    expect(sceneCuts(manifest)).toEqual([30]);
    // The words' clock starts with their Sequence (second 1); the last line is cut where the Sequence ends (frame 90 = 3 s), and none starts after it.
    expect(captionCues(manifest, 30)).toEqual([{ text: 'Short links.', start: 1, end: 1.9 }, { text: 'Next one', start: 2, end: 3 }]);
  });
});

describe('an engine layer drawn with values from the frame', () => {
  const Turning = () => { const f = useCurrentFrame(); return h(Model, { src: 'pot.glb', yaw: 20 + (f * 6) % 360, pitch: f < 60 ? 0 : 30, zoom: f < 60 ? 2 : 1, light: 1, left: f }); };
  const clip = () => scanned(h(Turning))[0]!, of = (property: string) => clip().motion!.find(m => m.property === property);
  const value = (property: string, frame: number) => { const keys = of(property)!.keyframes, after = keys.find(k => k.frame >= frame)!, before = [...keys].reverse().find(k => k.frame <= frame)!; return before === after ? after.value : before.value + (after.value - before.value) * (frame - before.frame) / (after.frame - before.frame); };

  it('records a model\'s angles as an addition to where it starts, and its zoom as a multiple', () => {
    expect(clip().engine).toMatchObject({ type: 'model', yaw: 20, zoom: 2 });
    expect(value('--yaw', 30)).toBeCloseTo(180); expect(value('--pitch', 59)).toBe(0); expect(value('--pitch', 60)).toBe(30);
    expect(value('--zoom', 0)).toBe(1); expect(value('--zoom', 60)).toBe(0.5);
    expect(of('--light')).toBeUndefined(); expect(value('x', 40)).toBe(40);
  });

  it('keeps turning the same way when the angle starts again from 0', () => { expect(value('--yaw', 61)).toBeCloseTo(366); expect(value('--yaw', 119)).toBeCloseTo(714); });

  it('hands the changes to the layer, beside keyframes the layer already has', () => {
    const [layer] = clipsToLayers([{ ...clip(), engine: { type: 'model', animations: [{ property: 'opacity', keyframes: [{ frame: 0, value: 0 }, { frame: 9, value: 1 }] }] } }]).video as any[];
    expect(layer.animations.map((a: any) => a.property)).toEqual(['opacity', 'x', '--yaw', '--pitch', '--zoom']);
  });

  it('follows a shader\'s own numbers, and leaves a still model without keyframes', () => {
    const Shade = () => h(EngineLayer, { type: 'shader', fragment: 'void main(){}', vars: { '--heat': useCurrentFrame() / 10, '--tint': '#ff0000' } });
    expect(scanned(h(Shade))[0]!.motion!.map(m => m.property)).toEqual(['--heat']);
    expect(scanned(h(Model, { src: 'pot.glb', yaw: 30, spin: 10 }))[0]!.motion).toBeUndefined();
  });

  it('is found by the build, which cannot see it in one render', () => {
    const found = buildManifest(source(h(Turning)), TOTAL, defaults);
    expect(found.mode).toBe('scan'); expect(found.manifest.media[0]!.motion!.length).toBeGreaterThan(3);
  });
});
