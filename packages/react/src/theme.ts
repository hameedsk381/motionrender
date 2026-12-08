// A video's theme, for the blocks (and your own components) to read: colours, type, shape and motion by name, so a block asks for `accent` and never a hex, and one line
// changes the whole look. `<ThemeProvider theme="swiss">` takes a look by name (the explainer's designs, `mr explainer looks`) or the tokens themselves.
import { createContext, createElement, useContext, type ReactNode } from 'react';
import { defaultTokens, explainerLooks, lookTokens, type ExplainerLook, type ThemeTokens } from '@ove/schema';

export type { ThemeTokens };
const themeContext = createContext<ThemeTokens>(defaultTokens);

/** The theme for everything inside: a look by name (`swiss`, `ink`, `paper`…), or tokens (any you leave out come from the default theme). */
export function ThemeProvider({ theme, children }: { theme: ExplainerLook | Partial<ThemeTokens>; children?: ReactNode }) {
  const parent = useContext(themeContext);
  const tokens = typeof theme === 'string' ? (explainerLooks.includes(theme) ? lookTokens(theme) : (() => { throw new Error(`No theme "${theme}". Looks: ${explainerLooks.join(', ')}`); })()) : { ...parent, ...theme };
  return createElement(themeContext.Provider, { value: tokens }, children);
}

/** The current theme's tokens: `const { bg, text, accent, fontDisplay } = useTheme()`. */
export const useTheme = (): ThemeTokens => useContext(themeContext);
