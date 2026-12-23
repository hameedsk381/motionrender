// A video's theme, for your components to read: colours, type, shape and motion by name, so a component asks for `accent` and never a hex, and one line
// changes the whole look. `<ThemeProvider theme={{ bg, text, accent }}>` takes the tokens this video is made of; any left out come from the theme around it.
import { createContext, createElement, useContext, type ReactNode } from 'react';
import { defaultTokens, type ThemeTokens } from '@ove/schema';

export type { ThemeTokens };
const themeContext = createContext<ThemeTokens>(defaultTokens);

/** The theme for everything inside: its tokens (any you leave out come from the theme around it, or the default). */
export function ThemeProvider({ theme, children }: { theme: Partial<ThemeTokens>; children?: ReactNode }) {
  const parent = useContext(themeContext);
  const tokens = { ...parent, ...theme };
  return createElement(themeContext.Provider, { value: tokens }, children);
}

/** The current theme's tokens: `const { bg, text, accent, fontDisplay } = useTheme()`. */
export const useTheme = (): ThemeTokens => useContext(themeContext);
