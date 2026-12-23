// The names a theme gives its colours, type, shape and motion, so a component asks for `accent` and never a hex. The values are made for each video.
/** What a component reads from a theme: colours, type, shape, texture, motion and layout. It asks for `bg` or `accent`, never a hex. */
export type ThemeTokens = {
  bg: string; surface: string; text: string; muted: string; accent: string; accent2: string;
  radius: number; headWeight: number; fontDisplay: string; fontBody: string;
  texture: string; textureColor: string; textureOpacity: number; motion: string; transition: string; layout: string; density: number;
};
/** The theme a component gets when nothing sets one. */
export const defaultTokens: ThemeTokens = { bg: '#0b1020', surface: '#151c33', text: '#f5f7fb', muted: '#9aa6c4', accent: '#22d3ee', accent2: '#a78bfa', radius: 20, headWeight: 800, fontDisplay: 'Space Grotesk', fontBody: 'Inter', texture: 'grid', textureColor: '#ffffff', textureOpacity: 0.035, motion: 'blur', transition: 'fade', layout: 'left', density: 1 };
