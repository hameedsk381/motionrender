// A look chosen from the content. When a script leaves `look` on "auto", the subject picks the design family (a news subject reads as newsprint, a
// security subject as terminal) and the video wears that look as it was designed: its colours, type pairing, texture, motion and frame belong
// together, so none of them is re-rolled per video. Hue turns and random fonts made every auto video a new, unplanned combination. The one thing
// read from the script is density: wordy scenes take the editorial layout, sparse ones the card layout. Deterministic: same script, same look.
import { explainerLookDefs, explainerLooks, type Explainer, type ExplainerLook, type ExplainerLookDef } from '@ove/schema';

const hash = (text: string) => { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

/** Words that mark a subject, per family. A word counts when a word in the script starts with it. */
const MOOD: Record<ExplainerLook, string[]> = {
  navy: ['money', 'bank', 'financ', 'invest', 'econom', 'market', 'tax', 'payment', 'loan', 'interest', 'insur', 'budget', 'profit', 'revenue', 'cloud', 'server', 'api', 'network', 'cache', 'database', 'latency', 'load balanc', 'queue', 'scal'],
  ink: ['launch', 'product', 'cinema', 'film', 'release', 'startup', 'advert', 'campaign', 'premium', 'luxury', 'car', 'watch'],
  paper: ['learn', 'school', 'teach', 'educat', 'famil', 'communit', 'essay', 'human', 'people', 'habit', 'parent', 'child'],
  forest: ['nature', 'climate', 'sustain', 'green', 'tree', 'forest', 'carbon', 'environment', 'solar', 'wind', 'recycl', 'wildlife', 'farm', 'soil'],
  sunset: ['music', 'art', 'cultur', 'lifestyle', 'fashion', 'festival', 'dance', 'story', 'theatre', 'poet'],
  ocean: ['health', 'water', 'sea', 'ocean', 'medic', 'hospital', 'sleep', 'doctor', 'vaccin', 'immune', 'body', 'heart', 'calm'],
  terminal: ['security', 'hack', 'code', 'developer', 'linux', 'command', 'terminal', 'cyber', 'encrypt', 'password', 'compil', 'kernel', 'shell', 'malware', 'protocol'],
  blueprint: ['engineer', 'build', 'bridge', 'math', 'physic', 'circuit', 'structure', 'algorithm', 'geometr', 'machine', 'engine'],
  candy: ['kid', 'game', 'fun', 'snack', 'friend', 'young', 'social', 'playful', 'toy', 'party', 'sweet'],
  sage: ['book', 'read', 'writ', 'craft', 'garden', 'slow', 'poem', 'mindful', 'tea', 'journal', 'meditat'],
  newsprint: ['news', 'histor', 'politic', 'law', 'government', 'election', 'war', 'court', 'congress', 'bill', 'senate', 'vote', 'rights', 'constitution', 'treaty'],
  neon: ['gaming', 'nightlife', 'future', 'esport', 'synth', 'cyberpunk', 'ai ', 'artificial', 'robot', 'metaverse', 'streaming'],
  slate: ['business', 'office', 'productiv', 'saas', 'workflow', 'team', 'meeting', 'manage', 'crm', 'analytics', 'dashboard'],
  swiss: ['design', 'architect', 'typograph', 'brand', 'graphic', 'poster', 'urban', 'city', 'strategy', 'principle', 'minimal'],
  sand: ['travel', 'food', 'cook', 'recipe', 'coffee', 'restaurant', 'hotel', 'village', 'touris', 'spice', 'bread', 'wine'],
};

/** Every string the script says or shows, lower-cased: the subject as the viewer will meet it. */
function corpus(spec: Explainer): string {
  const parts: string[] = [spec.topic, spec.series];
  const walk = (value: unknown) => {
    if (typeof value === 'string') parts.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object') Object.entries(value).forEach(([key, inner]) => { if (key !== 'kind' && key !== 'variant') walk(inner); });
  };
  spec.scenes.forEach(walk);
  return ` ${parts.join(' ').toLowerCase()} `;
}

/** The family of design the subject points to: the one whose words appear most; a tie, or no match at all, is settled by the seed. */
export function moodOf(spec: Explainer): { look: ExplainerLook; score: number } {
  return moodOfText(corpus(spec), spec.topic);
}
/** The same, from plain text (a brief) before there is a script. */
export function moodOfText(corpus: string, seedText: string): { look: ExplainerLook; score: number } {
  const text = ` ${corpus.toLowerCase()} `, seed = hash(seedText);
  const scored = explainerLooks.map(look => ({ look, score: MOOD[look].reduce((n, word) => n + (text.split(` ${word}`).length - 1), 0) }));
  const top = Math.max(...scored.map(item => item.score));
  const pool = top > 0 ? scored.filter(item => item.score === top) : scored;
  return { look: pool[seed % pool.length]!.look, score: top };
}

const luminance = (hex: string) => { const [r, g, b] = [1, 3, 5].map(i => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrastRatio = (a: string, b: string) => { const la = luminance(a), lb = luminance(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };

export function autoLook(spec: Explainer): { name: ExplainerLook; def: ExplainerLookDef } {
  const { look } = moodOf(spec), base = explainerLookDefs[look];
  const words = corpus(spec).split(/\s+/).length / Math.max(1, spec.scenes.length);
  const layout = words > 24 ? 'editorial' : words < 14 ? 'card' : base.design.layout;
  return { name: look, def: { note: `${look}, chosen from the subject`, colors: base.colors, design: { ...base.design, layout } } };
}
