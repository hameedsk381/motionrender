import { describe, expect, it } from 'vitest';
import { createElement as h, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Layers, ThemeProvider } from '@ove/react';
import { lookTokens } from '@ove/schema';
import { blocks } from '@ove/blocks';
import { buildManifest, type Discovered } from '@ove/program';

// The blocks are React components now: each is drawn from the video's size, the theme and its own props. These render every one at several frames (so a name an expression needs
// but the component does not have fails here, not in a video), check the theme reaches them, and check that a sound in a block is found like any <Audio>.
const shared = (globalThis as any).__oveReact as { frame: any; config: any; discover?: Discovered };
const config = { id: 't', width: 1080, height: 1920, fps: 30, durationInFrames: 200 };
const at = (frame: number, node: ReactNode, size = config) => renderToStaticMarkup(h(shared.config.Provider, { value: size }, h(shared.frame.Provider, { value: frame }, node)));

describe('the converted blocks', () => {
  it('are all there, each with the facts `mr add` lists', () => {
    expect(blocks.length).toBeGreaterThanOrEqual(63);
    for (const block of blocks) expect(block, block.id).toMatchObject({ id: expect.any(String), name: expect.any(String), kind: expect.stringMatching(/^(scene|overlay)$/), durationFrames: expect.any(Number) });
    expect(new Set(blocks.map(b => b.id)).size).toBe(blocks.length);
  });

  for (const block of blocks) {
    it(`${block.id} draws at the start, in the middle and near the end, in a vertical and a wide video`, () => {
      for (const size of [config, { ...config, width: 1920, height: 1080 }]) {
        for (const frame of [0, Math.floor(block.durationFrames / 2), block.durationFrames - 1]) {
          const html = at(frame, h(block.Component as any, {}), size);
          expect(html.length, `${block.id} at ${frame}`).toBeGreaterThan(0);
        }
      }
    });
  }
});

describe('themes reach the blocks', () => {
  const stat = blocks.find(b => b.id === 'big-stat')!.Component as any;
  it('a look by name changes the colours a block draws with', () => {
    const swiss = lookTokens('swiss'), plain = at(40, h(stat, {})), themed = at(40, h(ThemeProvider, { theme: 'swiss' }, h(stat, {})));
    expect(plain).not.toContain(swiss.accent);
    expect(themed.toLowerCase()).toContain(swiss.accent.toLowerCase());
    expect(themed.toLowerCase()).toContain(swiss.bg.toLowerCase());
  });
  it('tokens given by hand change only what they name', () => {
    const themed = at(40, h(ThemeProvider, { theme: { accent: '#ff00aa' } }, h(stat, {})));
    expect(themed.toLowerCase()).toContain('#ff00aa');
  });
  it('an unknown look says which there are', () => {
    expect(() => at(0, h(ThemeProvider, { theme: 'nope' as any }, h(stat, {})))).toThrow(/Looks: .*swiss/);
  });
});

describe('Layers', () => {
  const source = (node: ReactNode) => ({
    render: (frame: number) => at(frame, node),
    discover: () => { const found: Discovered = { clips: [], captions: [], markers: [] }; shared.discover = found; try { at(0, node); } finally { shared.discover = undefined; } return found; },
  });
  it('turns sounds and footage in the list into clips, found by discovery with the frames they play', () => {
    const node = h(Layers, { items: [{ id: 'bg', type: 'rect', x: 0, y: 0, width: 100, height: 100, fill: '#123456' }, { id: 'hit', type: 'audio', src: 'sfx:pop', startFrame: 20, endFrame: 60, volume: 0.5 }, { id: 'clip', type: 'video', src: 'a.mp4', startFrame: 10, x: 5, y: 6, width: 50, height: 40 }] });
    const { manifest, mode } = buildManifest(source(node), 200, { width: 1080, height: 1920 });
    expect(mode).toBe('discovery');
    expect(manifest.media.map(c => [c.kind, c.src, c.from, c.to])).toEqual([['video', 'a.mp4', 10, 200], ['audio', 'sfx:pop', 20, 60]]);
    expect(manifest.media.find(c => c.kind === 'audio')).toMatchObject({ volume: 0.5 });
  });
  it("sets a full-frame plain rectangle as the container's own background, which is what review reads as the ground", () => {
    const html = at(10, h(Layers, { items: [{ id: 'bg', type: 'rect', x: 0, y: 0, width: 1080, height: 1920, fill: '#f4f3f0' }, { id: 'card', type: 'rect', x: 10, y: 10, width: 100, height: 100, fill: '#123456' }] }));
    expect(html).toContain('background:#f4f3f0');
    expect(html.match(/background:#/g)).toHaveLength(1);   // only the ground, not the card
  });
  it('shows a layer only while its frames last', () => {
    const node = h(Layers, { items: [{ id: 'dot', type: 'rect', x: 0, y: 0, width: 10, height: 10, fill: '#abcdef', startFrame: 30, endFrame: 50 }] });
    expect(at(10, node)).not.toContain('abcdef');
    expect(at(40, node)).toContain('abcdef');
    expect(at(60, node)).not.toContain('abcdef');
  });
});
