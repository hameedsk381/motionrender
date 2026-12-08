// The looks an explainer can wear. A look is a whole design, not a palette: the board's colours, a type pairing, how headlines arrive, how scenes
// change, the texture behind them, how round the cards are and how heavy the headlines are. A script picks one (`look`) and can change any
// part of it (`design`, `colors`), so two videos about different things need not look alike.
export const explainerLooks = ['navy', 'ink', 'paper', 'forest', 'sunset', 'ocean', 'terminal', 'blueprint', 'candy', 'sage', 'newsprint', 'neon', 'slate', 'swiss', 'sand'] as const;
export type ExplainerLook = typeof explainerLooks[number];

/** Fonts the engine carries, so they always render: headline fonts, and the readable subset for body text. */
export const explainerDisplayFonts = ['Archivo', 'Inter', 'Space Grotesk', 'Fraunces', 'Playfair Display', 'Syne', 'Manrope', 'DM Sans', 'Source Sans 3', 'JetBrains Mono', 'Bebas Neue', 'Instrument Serif'] as const;
export const explainerBodyFonts = ['Inter', 'DM Sans', 'Source Sans 3', 'Manrope', 'Space Grotesk', 'JetBrains Mono'] as const;
/** The heaviest weight each font has; a heavier request is lowered to it, so no face is ever faked. */
export const explainerFontMaxWeight: Record<string, number> = { 'Space Grotesk': 700, Syne: 800, Manrope: 800, 'Bebas Neue': 400, 'Instrument Serif': 400, 'JetBrains Mono': 800 };

export const explainerMotions = ['rise', 'drop', 'blur', 'fade'] as const;
export const explainerTransitions = ['fade', 'zoom', 'wipe', 'push'] as const;
export const explainerTextures = ['none', 'grid', 'dots', 'scanlines', 'paper'] as const;
export const explainerCorners = ['sharp', 'soft', 'round'] as const;
export const explainerWeights = ['medium', 'bold', 'black'] as const;
/** card: centred, in boxed cards. editorial: flush left, no boxes, hairline rules and large numerals. */
export const explainerLayouts = ['card', 'editorial'] as const;
/** The frame around every scene. header: strip (series · topic · handle), rule (topic over a hairline), stamp (topic on a filled tag) or minimal (topic only). progress: segments, line, dots or count. captions: center, left or box (on a panel). */
export const explainerHeaders = ['strip', 'rule', 'stamp', 'minimal'] as const;
export const explainerProgress = ['segments', 'line', 'dots', 'count'] as const;
export const explainerCaptionStyles = ['center', 'left', 'box'] as const;
/** How much each corner style scales the corner radii of the cards, and what weight each headline weight means. */
export const explainerCornerScale: Record<typeof explainerCorners[number], number> = { sharp: 0.2, soft: 1, round: 1.7 };
export const explainerWeightValue: Record<typeof explainerWeights[number], number> = { medium: 600, bold: 800, black: 900 };

export type ExplainerDesign = {
  fontDisplay: typeof explainerDisplayFonts[number]; fontBody: typeof explainerBodyFonts[number];
  motion: typeof explainerMotions[number]; transition: typeof explainerTransitions[number]; texture: typeof explainerTextures[number];
  corners: typeof explainerCorners[number]; weight: typeof explainerWeights[number]; layout: typeof explainerLayouts[number];
  header: typeof explainerHeaders[number]; progress: typeof explainerProgress[number]; captions: typeof explainerCaptionStyles[number];
  /** The drawing this look prefers for a scene kind when the script leaves `variant` on auto (title: bleed puts the headline on a full-width band of
   *  the accent; stat: hero makes the number the picture). This is what gives each look its own composition, not only its own colours. */
  variants?: Partial<Record<string, string>>;
  /** How headlines are set: `scale` multiplies the big sizes (title, number, closing line), `caps` sets display type in capitals. */
  headline?: { scale?: number; caps?: boolean };
};
export type ExplainerLookDef = {
  /** What it suits, in a line: shown to the model that chooses and in the docs. */
  note: string;
  colors: { bg: string; surface: string; text: string; muted: string; accent: string; accent2: string; textureColor: string; textureOpacity: number };
  design: ExplainerDesign;
};


// Each look is one design direction, set in OKLCH and checked for contrast (text 7:1 or more on the ground and on cards, muted text and the accent
// 4.5:1, the second colour 3:1): a tinted ground (never pure black or white), inks warmed or cooled to match it, ONE colour that shouts and a
// second that supports it from the same world, and a type pairing, texture, corners, motion and frame of its own.
export const explainerLookDefs: Record<ExplainerLook, ExplainerLookDef> = {
  navy: { note: 'ink-blue ground, one amber signal, cards on a fine grid: finance, data, infrastructure (the safe default)', colors: { bg: '#041638', surface: '#0c2348', text: '#f2eee6', muted: '#9cacc1', accent: '#f9b13e', accent2: '#98bdd8', textureColor: '#a9c0de', textureOpacity: 0.04 },
    design: { fontDisplay: 'Manrope', fontBody: 'Inter', motion: 'rise', transition: 'push', texture: 'grid', corners: 'soft', weight: 'bold', layout: 'card', header: 'strip', progress: 'segments', captions: 'center', variants: { title: 'poster', stat: 'hero', steps: 'ladder', compare: 'split', quote: 'pull' }, headline: { scale: 1.15 } } },
  ink: { note: 'warm black, one vermilion, tall condensed headlines: launches, sport, cinema', colors: { bg: '#0f0d0b', surface: '#1c1916', text: '#f2eee7', muted: '#a6a09a', accent: '#f75a2e', accent2: '#ddcfbc', textureColor: '#e2ddd7', textureOpacity: 0 },
    design: { fontDisplay: 'Bebas Neue', fontBody: 'Inter', motion: 'blur', transition: 'zoom', texture: 'none', corners: 'sharp', weight: 'medium', layout: 'editorial', header: 'stamp', progress: 'line', captions: 'left', variants: { title: 'bleed', stat: 'bleed', steps: 'list', compare: 'versus', quote: 'bleed', closing: 'poster' }, headline: { scale: 1.35, caps: true } } },
  paper: { note: 'warm paper, brown-black ink, one rust accent and a serif: essays, editorial, human topics', colors: { bg: '#f4f0e6', surface: '#fdfaf4', text: '#261d16', muted: '#685f54', accent: '#bc461e', accent2: '#256060', textureColor: '#362c24', textureOpacity: 0.05 },
    design: { fontDisplay: 'Fraunces', fontBody: 'Inter', motion: 'rise', transition: 'fade', texture: 'paper', corners: 'soft', weight: 'bold', layout: 'editorial', header: 'rule', progress: 'dots', captions: 'left', variants: { title: 'poster', stat: 'stacked', steps: 'list', compare: 'halves', quote: 'pull' }, headline: { scale: 1.2 } } },
  forest: { note: 'deep moss with brass and sage, a soft serif: nature, wellbeing, sustainability', colors: { bg: '#032414', surface: '#0b311e', text: '#edeee3', muted: '#9bad9e', accent: '#eab26b', accent2: '#a3c9aa', textureColor: '#c0d5bc', textureOpacity: 0.035 },
    design: { fontDisplay: 'Fraunces', fontBody: 'DM Sans', motion: 'rise', transition: 'fade', texture: 'dots', corners: 'round', weight: 'bold', layout: 'card', header: 'minimal', progress: 'line', captions: 'center', variants: { title: 'centred', stat: 'hero', steps: 'cards', compare: 'stacked', quote: 'card' }, headline: { scale: 1.1 } } },
  sunset: { note: 'plum-wine ground with apricot and rose, wide display type: culture, music, lifestyle', colors: { bg: '#330521', surface: '#42102e', text: '#f7ece6', muted: '#c0a5b6', accent: '#f8aa6d', accent2: '#e08795', textureColor: '#edc1c0', textureOpacity: 0 },
    design: { fontDisplay: 'Syne', fontBody: 'DM Sans', motion: 'blur', transition: 'push', texture: 'none', corners: 'round', weight: 'medium', layout: 'card', header: 'stamp', progress: 'dots', captions: 'box', variants: { title: 'bleed', stat: 'bleed', steps: 'bento', compare: 'halves', quote: 'bleed' }, headline: { scale: 1.15 } } },
  ocean: { note: 'deep-sea teal with aqua and sand, rounded and calm: health, water, gentle technology', colors: { bg: '#00242d', surface: '#00313d', text: '#e9f4f4', muted: '#98b8bc', accent: '#65e7d1', accent2: '#e9ca89', textureColor: '#a0dbda', textureOpacity: 0.045 },
    design: { fontDisplay: 'DM Sans', fontBody: 'Inter', motion: 'drop', transition: 'zoom', texture: 'dots', corners: 'round', weight: 'bold', layout: 'card', header: 'rule', progress: 'dots', captions: 'box', variants: { title: 'centred', stat: 'hero', steps: 'cards', compare: 'stacked', quote: 'card' }, headline: { scale: 1.05 } } },
  terminal: { note: 'near-black with phosphor green and mono type, sharp: developers, security, systems', colors: { bg: '#080d09', surface: '#101911', text: '#d5ecd9', muted: '#86a58b', accent: '#6df589', accent2: '#f5c761', textureColor: '#86d391', textureOpacity: 0.045 },
    design: { fontDisplay: 'JetBrains Mono', fontBody: 'JetBrains Mono', motion: 'fade', transition: 'wipe', texture: 'scanlines', corners: 'sharp', weight: 'bold', layout: 'editorial', header: 'strip', progress: 'count', captions: 'left', variants: { title: 'poster', stat: 'stacked', steps: 'list', compare: 'split', quote: 'typed' }, headline: { scale: 1 } } },
  blueprint: { note: 'Prussian blue drawing sheet, chalk lines, one yellow mark: how things are built, engineering, maths', colors: { bg: '#0d317a', surface: '#183f8c', text: '#eff6fd', muted: '#aac7eb', accent: '#fcd948', accent2: '#d1edfb', textureColor: '#f0f6fc', textureOpacity: 0.1 },
    design: { fontDisplay: 'Space Grotesk', fontBody: 'JetBrains Mono', motion: 'rise', transition: 'wipe', texture: 'grid', corners: 'sharp', weight: 'bold', layout: 'card', header: 'rule', progress: 'segments', captions: 'left', variants: { title: 'poster', stat: 'hero', steps: 'ladder', compare: 'versus', quote: 'card' }, headline: { scale: 1.1 } } },
  candy: { note: 'risograph print: cream stock, federal-blue ink, fluorescent pink: friendly, consumer, young audiences', colors: { bg: '#f9f3e6', surface: '#fefbf6', text: '#1a2c77', muted: '#576892', accent: '#d1106a', accent2: '#008283', textureColor: '#e0407d', textureOpacity: 0.07 },
    design: { fontDisplay: 'Syne', fontBody: 'DM Sans', motion: 'drop', transition: 'push', texture: 'dots', corners: 'round', weight: 'medium', layout: 'card', header: 'stamp', progress: 'dots', captions: 'box', variants: { title: 'bleed', stat: 'hero', steps: 'bento', compare: 'versus', quote: 'bleed' }, headline: { scale: 1.25 } } },
  sage: { note: 'pale sage paper, a fine serif, forest green and ochre: books, slow topics, craft', colors: { bg: '#eaefe1', surface: '#f7faf2', text: '#1f2a1c', muted: '#5c6756', accent: '#37683a', accent2: '#9f5b27', textureColor: '#3c4d39', textureOpacity: 0.05 },
    design: { fontDisplay: 'Instrument Serif', fontBody: 'DM Sans', motion: 'rise', transition: 'fade', texture: 'paper', corners: 'soft', weight: 'medium', layout: 'editorial', header: 'rule', progress: 'line', captions: 'left', variants: { title: 'poster', stat: 'stacked', steps: 'list', compare: 'halves', quote: 'pull' }, headline: { scale: 1.1 } } },
  newsprint: { note: 'newsprint, black ink, one news red and a heavy serif, sharp: news, history, politics, long reads', colors: { bg: '#eeebe2', surface: '#f9f7f1', text: '#181612', muted: '#615d57', accent: '#b7191c', accent2: '#273e5c', textureColor: '#24211c', textureOpacity: 0.06 },
    design: { fontDisplay: 'Playfair Display', fontBody: 'Source Sans 3', motion: 'drop', transition: 'fade', texture: 'paper', corners: 'sharp', weight: 'black', layout: 'editorial', header: 'rule', progress: 'count', captions: 'center', variants: { title: 'poster', stat: 'hero', steps: 'list', compare: 'halves', quote: 'pull' }, headline: { scale: 1.25 } } },
  neon: { note: 'night violet with one acid-lime signal: games, nightlife, energy', colors: { bg: '#12092e', surface: '#1d133f', text: '#f1f0fc', muted: '#acaacd', accent: '#b7f652', accent2: '#b58bf9', textureColor: '#a58bec', textureOpacity: 0.06 },
    design: { fontDisplay: 'Space Grotesk', fontBody: 'Inter', motion: 'blur', transition: 'push', texture: 'grid', corners: 'soft', weight: 'bold', layout: 'card', header: 'strip', progress: 'line', captions: 'box', variants: { title: 'bleed', stat: 'bleed', steps: 'bento', compare: 'versus', quote: 'bleed' }, headline: { scale: 1.2 } } },
  slate: { note: 'cool graphite with one clear blue, flat and quiet: software, business, product', colors: { bg: '#12171b', surface: '#1d2228', text: '#ebeff2', muted: '#a1a9b1', accent: '#60a7ff', accent2: '#91d4c6', textureColor: '#d9dfe5', textureOpacity: 0 },
    design: { fontDisplay: 'DM Sans', fontBody: 'DM Sans', motion: 'fade', transition: 'zoom', texture: 'none', corners: 'soft', weight: 'bold', layout: 'editorial', header: 'minimal', progress: 'dots', captions: 'left', variants: { title: 'poster', stat: 'stacked', steps: 'ladder', compare: 'split', quote: 'pull' }, headline: { scale: 1.05 } } },
  swiss: { note: 'off-white, near-black grotesk and one signal red on a grid: design, architecture, a clear argument', colors: { bg: '#f4f3f0', surface: '#fcfcf9', text: '#12110f', muted: '#595855', accent: '#d40f0c', accent2: '#393835', textureColor: '#171613', textureOpacity: 0.045 },
    design: { fontDisplay: 'Archivo', fontBody: 'Inter', motion: 'rise', transition: 'wipe', texture: 'grid', corners: 'sharp', weight: 'black', layout: 'editorial', header: 'rule', progress: 'segments', captions: 'left', variants: { title: 'poster', stat: 'hero', steps: 'list', compare: 'halves', quote: 'pull', closing: 'poster' }, headline: { scale: 1.4 } } },
  sand: { note: 'warm sand, terracotta and olive, a soft serif: travel, food, craft, people', colors: { bg: '#eddfcd', surface: '#f7ede0', text: '#2f2016', muted: '#6a5647', accent: '#a63c0c', accent2: '#5b6730', textureColor: '#4a3625', textureOpacity: 0.06 },
    design: { fontDisplay: 'Fraunces', fontBody: 'Manrope', motion: 'drop', transition: 'fade', texture: 'paper', corners: 'round', weight: 'medium', layout: 'card', header: 'minimal', progress: 'dots', captions: 'center', variants: { title: 'centred', stat: 'hero', steps: 'cards', compare: 'stacked', quote: 'card' }, headline: { scale: 1.15 } } },
};

/** A look for a topic when the writer did not choose one: the same topic always gets the same look, and different topics are spread across all of them. */
export function lookForTopic(topic: string): ExplainerLook {
  let hash = 2166136261;
  for (const ch of topic.trim().toLowerCase()) { hash ^= ch.codePointAt(0)!; hash = Math.imul(hash, 16777619); }
  return explainerLooks[(hash >>> 0) % explainerLooks.length]!;
}

/** What blocks read from a theme: colours, type, shape, texture, motion and layout. A block asks for `bg` or `accent`, never a hex. */
export type ThemeTokens = {
  bg: string; surface: string; text: string; muted: string; accent: string; accent2: string;
  radius: number; headWeight: number; fontDisplay: string; fontBody: string;
  texture: string; textureColor: string; textureOpacity: number; motion: string; transition: string; layout: string; density: number;
};
/** The theme a block gets when nothing sets one (the midnight theme). */
export const defaultTokens: ThemeTokens = { bg: '#0b1020', surface: '#151c33', text: '#f5f7fb', muted: '#9aa6c4', accent: '#22d3ee', accent2: '#a78bfa', radius: 20, headWeight: 800, fontDisplay: 'Space Grotesk', fontBody: 'Inter', texture: 'grid', textureColor: '#ffffff', textureOpacity: 0.035, motion: 'blur', transition: 'fade', layout: 'left', density: 1 };
const cornerRadius = { sharp: 4, soft: 18, round: 30 } as const;
/** A look as theme tokens: the same design the explainer wears, for a block-built video. */
export function lookTokens(id: ExplainerLook): ThemeTokens {
  const { colors: c, design: d } = explainerLookDefs[id];
  return { bg: c.bg, surface: c.surface, text: c.text, muted: c.muted, accent: c.accent, accent2: c.accent2, radius: cornerRadius[d.corners], headWeight: Math.min(explainerWeightValue[d.weight], explainerFontMaxWeight[d.fontDisplay] ?? 900),
    fontDisplay: d.fontDisplay, fontBody: d.fontBody, texture: d.texture, textureColor: c.textureColor, textureOpacity: c.textureOpacity, motion: d.motion === 'drop' ? 'rise' : d.motion, transition: d.transition, layout: d.layout === 'card' ? 'center' : 'editorial', density: 1 };
}
