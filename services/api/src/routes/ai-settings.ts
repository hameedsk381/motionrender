import { createProvider, errorText, listModels, visionProvider } from '@ove/ai';
import { optionalText } from '@ove/jobs';
import type { AiSettings } from '@ove/storage';
import { assertPublicHttpUrl } from '../url-guard';
import type { Ctx, Route } from '../types';

/**
 * Providers a person can connect. `custom` is any OpenAI-compatible service and needs its address. `model` is the one suggested first and `films`
 * the ones that write a whole film well; the full list comes from the provider itself, with the person's key. Names checked against the providers'
 * own pages and lists on 2026-12-24.
 */
export const AI_PROVIDERS = [
  { id: 'anthropic', label: 'Anthropic (Claude)', model: 'claude-opus-5-6', films: ['claude-opus-5-6', 'claude-sonnet-5-6'], keyUrl: 'https://platform.claude.com/settings/keys' },
  { id: 'openai', label: 'OpenAI', model: 'gpt-6.3-astra', films: ['gpt-6.3-astra', 'gpt-6.2-sol'], keyUrl: 'https://platform.openai.com/api-keys' },
  { id: 'google', label: 'Google Gemini', model: 'gemini-4-carbon', films: ['gemini-4-carbon', 'gemini-3.8-flash'], keyUrl: 'https://aistudio.google.com/apikey' },
  { id: 'openrouter', label: 'OpenRouter', model: 'anthropic/claude-opus-5.6', films: ['anthropic/claude-opus-5.6', 'anthropic/claude-sonnet-5.6', 'openai/gpt-6.3-astra', 'google/gemini-4-carbon'], keyUrl: 'https://openrouter.ai/settings/keys' },
  { id: 'groq', label: 'Groq', model: 'openai/gpt-oss-120b', films: [], keyUrl: 'https://console.groq.com/keys', note: 'Groq\u2019s free plan is too small for a whole film: it allows 8,000 tokens a minute, and writing and improving one film needs more. Use a paid plan, or another provider.' },
  { id: 'nvidia', label: 'NVIDIA NIM', model: 'nvidia/nemotron-3-ultra-550b-a55b', films: [], keyUrl: 'https://build.nvidia.com/settings/api-keys' },
  { id: 'custom', label: 'Other (OpenAI-compatible)', model: '', films: [] },
] as const;

/** Room to write one film in a single answer. */
const FILM_TOKENS = 12_000;
/** A 48 x 48 square of pure red, to see whether the model can look at a picture. */
const RED_SQUARE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAIAAADYYG7QAAAACXBIWXMAAAABAAAAAQBPJcTWAAAAZUlEQVR4nM3OQQkAMAzAwAzi33Fh/xpoTsG9oUViJEZiJEZiJEZiJEZiJEZiJEZiJEZiJEZiJEZiJEZiJEZiJEZiJEZiJEZiJEZiJEZiJEZiJEZiJEZiJEZiJEZiJEZiJMbrwPYBEZ4Bu4ey9K0AAAAASUVORK5CYII=';

/** Reads a settings request; a blank key keeps the one already saved when the provider has not changed. */
async function readSettings(body: Record<string, unknown>, saved: AiSettings | undefined, needsModel = true): Promise<AiSettings> {
  const provider = optionalText(body.provider)?.toLowerCase() ?? '';
  if (!AI_PROVIDERS.some(item => item.id === provider)) throw new Error(`Choose a provider: ${AI_PROVIDERS.map(item => item.label).join(', ')}`);
  const model = optionalText(body.model) ?? '';
  if ((needsModel && !model) || model.length > 200) throw new Error('Enter the model name to use');
  const baseUrl = optionalText(body.baseUrl);
  if (provider === 'custom' && !baseUrl) throw new Error('Enter the address of your service');
  // The server (and its workers) will call this address, so it must be a public one.
  if (baseUrl) await assertPublicHttpUrl(baseUrl);
  // A saved key goes only to the address it was saved with: a new address needs the key typed again.
  const apiKey = optionalText(body.apiKey) ?? (saved && saved.provider === provider && (saved.baseUrl ?? '') === (baseUrl ?? '') ? saved.apiKey : '');
  if (!apiKey) throw new Error('Enter your API key');
  if (apiKey.length > 500) throw new Error('That API key is too long');
  return { provider, model, apiKey, ...(baseUrl ? { baseUrl } : {}) };
}

export function aiSettingsRoutes(): Route[] {
  const store = (c: Ctx) => { if (!c.deps.aiSettings) throw new Error('This server does not keep AI settings'); return c.deps.aiSettings; };
  return [
    { method: 'GET', path: '/api/ai-settings', handle: async c => c.json(200, { settings: store(c).view(c.who) ?? null, providers: AI_PROVIDERS }) },
    { method: 'POST', path: '/api/ai-settings', handle: async c => {
      const settings = await readSettings(await c.body(), store(c).get(c.who));
      store(c).set(c.who, settings);
      c.json(200, { settings: store(c).view(c.who) });
    } },
    { method: 'POST', path: '/api/ai-settings/clear', handle: async c => { store(c).clear(c.who); c.json(200, { ok: true }); } },
    { method: 'POST', path: '/api/ai-settings/models', handle: async c => {
      const settings = await readSettings(await c.body(), store(c).get(c.who), false);
      try { c.json(200, { models: await listModels(settings) }); }
      catch (error) { c.json(200, { models: [], error: errorText(error).split(settings.apiKey).join('••••').slice(0, 300) }); }
    } },
    // Two small requests with the person's own key, so a wrong key, a plan too small for a film or a model that cannot see shows up here and not minutes into a video.
    // The first asks for the room a film takes, since a plan that is too small says so, in a refusal or in the reply; the answer itself is one word.
    { method: 'POST', path: '/api/ai-settings/test', handle: async c => {
      const settings = await readSettings(await c.body(), store(c).get(c.who));
      try {
        const provider = createProvider({ provider: settings.provider, model: settings.model, baseUrl: settings.baseUrl, apiKey: settings.apiKey });
        let limit: number | undefined;
        await provider.chat([{ role: 'user', content: 'Reply with the single word OK.' }], { maxTokens: FILM_TOKENS, maxRetries: 0, signal: AbortSignal.timeout(45_000), onLimit: tokens => { if (tokens < FILM_TOKENS) limit = tokens; } });
        // Groq's text models hand pictures to its own model that sees, as a film's review does.
        const eyes = visionProvider(provider);
        const sees = eyes ? await eyes.chat([{ role: 'user', content: [{ type: 'text', text: 'What colour is this square? Reply with one word.' }, { type: 'image_url', image_url: { url: RED_SQUARE } }] }], { maxTokens: 2000, maxRetries: 0, signal: AbortSignal.timeout(45_000) }).then(text => /\bred\b/i.test(text), () => false) : false;
        c.json(200, { ok: true, sees, ...(limit ? { limit } : {}) });
      } catch (error) {
        const message = errorText(error).split(settings.apiKey).join('••••').slice(0, 300);
        c.json(200, { ok: false, error: message });
      }
    } },
  ];
}

export const AI_JOB_KINDS = new Set(['compose', 'refine', 'narrate', 'transcribe', 'image', 'batch']);
