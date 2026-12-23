import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { defaultTokens } from '@ove/schema';
import { ThemeProvider, useTheme } from '@ove/react';

const Show = () => { const t = useTheme(); return createElement('i', null, `${t.bg} ${t.accent} ${t.fontDisplay}`); };

describe('a theme', () => {
  it('is the tokens this video gives, the rest coming from the theme around it', () => {
    expect(renderToStaticMarkup(createElement(Show))).toContain(defaultTokens.bg);
    const inner = createElement(ThemeProvider, { theme: { accent: '#ff0000' } }, createElement(Show));
    expect(renderToStaticMarkup(createElement(ThemeProvider, { theme: { bg: '#ffffff', fontDisplay: 'Fraunces' } }, inner))).toContain('#ffffff #ff0000 Fraunces');
  });
});
