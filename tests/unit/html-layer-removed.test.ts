import { describe, expect, it } from 'vitest';
import { loadComposition, parseComposition } from '@ove/schema';

// The html layer is gone. A file that still has one says what to do about it, rather than listing the layer types that were expected.
describe('an html layer in an older file', () => {
  const withLayer = (layer: unknown) => ({ version: '1.0', id: 'old', name: 'Old', width: 100, height: 100, fps: 30, durationFrames: 30, scenes: [{ id: 's', name: 'S', startFrame: 0, durationFrames: 30, layers: [layer] }] });
  const html = { id: 'card', type: 'html', width: 100, height: 50, html: '<b>x</b>', css: '' };

  it('says what to do about it, instead of listing the layer types it expected', () => {
    for (const load of [() => parseComposition(withLayer(html)), () => loadComposition(withLayer(html))]) {
      expect(load).toThrow(/html layers \("card"\), which are no longer supported/);
      expect(load).toThrow(/react layer \(ove build video\.tsx\)/);
    }
  });

  it('finds it inside a group and inside a block that an older version put into the file', () => {
    expect(() => loadComposition(withLayer({ id: 'g', type: 'group', children: [html] }))).toThrow(/"card"/);
    const old = { ...withLayer({ id: 'text', type: 'text', content: 'x' }), components: { fx_counter_hero: { params: {}, layers: [{ ...html, id: 'count' }] } } };
    expect(() => loadComposition(old)).toThrow(/"count".*add the block again/);
  });

  it('names the first three and counts the rest', () => {
    const many = withLayer({ id: 'g', type: 'group', children: ['a', 'b', 'c', 'd', 'e'].map(id => ({ ...html, id })) });
    expect(() => loadComposition(many)).toThrow(/"a", "b", "c", and 2 more/);
  });

  it('does not mistake other things called html for a layer', () => {
    expect(() => loadComposition(withLayer({ id: 'm', type: 'text', content: 'type html here' }))).not.toThrow();
  });
});
