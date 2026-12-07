import { describe, expect, it } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NumberTicker } from '@ove/react';

// `<NumberTicker to={450}>` (the wrong prop name) used to draw the text "NaN" and still pass the review. It now stops with a message that names the prop.
const shared = (globalThis as any).__oveReact as { frame: any; config: any };
const config = { id: 't', width: 640, height: 360, fps: 30, durationInFrames: 90 };
const at = (frame: number, node: ReactNode) => renderToStaticMarkup(createElement(shared.config.Provider, { value: config }, createElement(shared.frame.Provider, { value: frame }, node)));

describe('NumberTicker', () => {
  it('counts up to its value', () => {
    expect(at(80, createElement(NumberTicker, { value: 450 }))).toContain('450');
  });
  it('refuses a missing or non-numeric value and says which prop it wants', () => {
    expect(() => at(10, createElement(NumberTicker, { to: 450 } as any))).toThrow(/`value`/);
    expect(() => at(10, createElement(NumberTicker, { value: Number.NaN }))).toThrow(/numeric/);
  });
});
