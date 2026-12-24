import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { request } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp, createAccounts, MemoryUserStore, type App } from '@ove/api';
import { InProcessQueue, createJobRunner } from '@ove/jobs';
import { AiSettingsStore, FsProjectStore } from '@ove/storage';
import { jobEnvFor, studioApp, studioLibrary, studioPlayer } from '../../packages/cli/src/ai-studio';
import { createProvider } from '@ove/ai';
import { makeThumbnail } from '../../packages/cli/src/thumbnail';
import type { Server } from 'node:http';

// The hosted API: nobody gets in without an account, and what one account owns is out of reach of every other account, on every route.
let root = '', port = 0, server: Server, app: App; const mails: { to: string; text: string }[] = [];
const HOST = 'studio.test', ORIGIN = 'http://studio.test';
type Reply = { status: number; headers: Record<string, string | string[] | undefined>; text: string; json: any };
class Client {
  cookie = '';
  async call(method: string, path: string, body?: unknown, extra: Record<string, string> = {}, raw?: Buffer): Promise<Reply> {
    return new Promise((ok, fail) => {
      const headers: Record<string, string> = { host: HOST };
      if (method === 'POST') { headers.origin = ORIGIN; headers['content-type'] = raw ? 'application/octet-stream' : 'application/json'; }
      Object.assign(headers, extra);
      if (this.cookie) headers.cookie = this.cookie;
      const req = request({ host: '127.0.0.1', port, method, path, headers }, res => {
        const chunks: Buffer[] = []; res.on('data', c => chunks.push(c));
        res.on('end', () => {
          const set = res.headers['set-cookie']?.[0]; if (set) this.cookie = set.startsWith('ove_session=;') ? '' : set.split(';')[0]!;
          const text = Buffer.concat(chunks).toString('utf8'); let json: any; try { json = JSON.parse(text); } catch { /* not json */ }
          ok({ status: res.statusCode!, headers: res.headers, text, json });
        });
      });
      req.on('error', fail); req.end(raw ?? (body === undefined ? undefined : JSON.stringify(body)));
    });
  }
  get = (path: string, extra?: Record<string, string>) => this.call('GET', path, undefined, extra);
  post = (path: string, body: unknown = {}) => this.call('POST', path, body);
}
const password = 'correct horse battery';

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'ove-hosted-ai-'));
  const store = new FsProjectStore(root), users = new MemoryUserStore(), provider = createProvider({ provider: 'mock' });
  const aiSettings = new AiSettingsStore(store, 'test-settings-secret');
  const runner = createJobRunner(jobEnvFor(store, () => provider, () => ({}), false));
  const queue = new InProcessQueue(runner.run);
  const auth = createAccounts({ users, publicOrigin: ORIGIN, rateLimits: { signups: 500, logins: 500 }, mailer: { send: async (to, _subject, text) => { mails.push({ to, text }); } } });
  app = createApp({ mode: 'hosted', store, queue, validate: runner.validate, auth, library: studioLibrary, player: studioPlayer, app: studioApp, makeThumbnail, providerState: () => ({ provider: null, error: null }), aiSettings, allowHosts: [HOST], publicOrigin: ORIGIN });
  ({ server, port } = await app.listen({ host: '127.0.0.1', port: 3601 }));
});
afterAll(async () => { server?.close(); server?.closeAllConnections(); if (root) await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 250 }); });

describe('each person connects their own AI', () => {
  it('has no AI until one is saved, and says so before queueing work', async () => {
    const c = new Client();
    expect((await c.get('/api/ai-settings')).status).toBe(401);                                  // not signed in
    await c.post('/api/auth/signup', { email: 'ann@example.com', password });
    expect((await c.get('/api/ai-settings')).json).toMatchObject({ settings: null });
    expect((await c.get('/api/status')).json.provider).toBeNull();
    const refused = await c.post('/api/compose', { brief: 'A launch video', kind: 'reel' });
    expect(refused.status).toBe(400); expect(refused.json.error).toMatch(/Add your AI model in Settings/);
  });

  it('checks what is saved, never sends the key back, and keeps each account apart', async () => {
    const ann = new Client(), bob = new Client();
    await ann.post('/api/auth/signup', { email: 'ann2@example.com', password });
    await bob.post('/api/auth/signup', { email: 'bob@example.com', password });
    expect((await ann.post('/api/ai-settings', { provider: 'nope', model: 'x', apiKey: 'k' })).json.error).toMatch(/Choose a provider/);
    expect((await ann.post('/api/ai-settings', { provider: 'groq', model: '', apiKey: 'k' })).json.error).toMatch(/model/);
    expect((await ann.post('/api/ai-settings', { provider: 'groq', model: 'm' })).json.error).toMatch(/API key/);
    expect((await ann.post('/api/ai-settings', { provider: 'custom', model: 'm', apiKey: 'k' })).json.error).toMatch(/address/);
    expect((await ann.post('/api/ai-settings', { provider: 'custom', model: 'm', apiKey: 'k', baseUrl: 'http://127.0.0.1:9/v1' })).status).toBe(400);   // an internal address
    const saved = await ann.post('/api/ai-settings', { provider: 'groq', model: 'openai/gpt-oss-120b', apiKey: 'gsk_live_wxyz9876' });
    expect(saved.status).toBe(200); expect(saved.text).not.toContain('gsk_live'); expect(saved.json.settings).toMatchObject({ provider: 'groq', keyHint: '••••9876' });
    expect((await ann.get('/api/status')).json.provider).toMatchObject({ id: 'groq', model: 'openai/gpt-oss-120b' });
    expect((await bob.get('/api/ai-settings')).json.settings).toBeNull();
    // A blank key keeps the saved one while the provider is unchanged.
    expect((await ann.post('/api/ai-settings', { provider: 'groq', model: 'openai/gpt-oss-20b' })).json.settings).toMatchObject({ model: 'openai/gpt-oss-20b', keyHint: '••••9876' });
    // A request cannot pick the AI itself: the person's saved connection decides.
    expect((await ann.post('/api/compose', { brief: 'A launch video', kind: 'reel', provider: 'openai', apiKey: 'x', baseUrl: 'http://10.0.0.1' })).status).toBe(202);
    await ann.post('/api/ai-settings/clear');
    expect((await ann.get('/api/ai-settings')).json.settings).toBeNull();
  });

  it('says whether a connection is good enough for films, and lists its models, without ever showing the key', async () => {
    const eve = new Client(); await eve.post('/api/auth/signup', { email: 'eve@example.com', password });
    const providers = (await eve.get('/api/ai-settings')).json.providers;
    for (const provider of providers) if (provider.films.length) expect(provider.films, provider.id).toContain(provider.model);
    let headers: Record<string, string> = {};
    const key = 'gsk_live_secret1234', reply = (content: string) => new Response(JSON.stringify({ id: 'x', object: 'chat.completion', created: 1, model: 'm', choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }), { headers: { 'content-type': 'application/json', ...headers } });
    let small = true, colour = 'Red';
    vi.stubGlobal('fetch', async (url: any, init: any) => {
      if (String(url).endsWith('/models')) return new Response(JSON.stringify({ data: [{ id: 'openai/gpt-oss-120b' }, { id: 'whisper-large-v3' }] }));
      const body = JSON.parse(init.body); if (JSON.stringify(body.messages).includes('image_url')) return reply(colour);
      return small && (body.max_tokens ?? body.max_completion_tokens) > 8000 ? new Response(JSON.stringify({ error: { message: 'Request too large: Limit 8000, Requested 12010' } }), { status: 413, headers: { 'content-type': 'application/json' } }) : reply('OK');
    });
    try {
      const body = { provider: 'groq', model: 'openai/gpt-oss-120b', apiKey: key };
      expect((await eve.post('/api/ai-settings/test', body)).json).toEqual({ ok: true, sees: true, limit: 8000 });
      small = false; headers = { 'x-ratelimit-limit-tokens': '8000' };                     // Groq answers, and only its headers say how small the plan is
      expect((await eve.post('/api/ai-settings/test', body)).json).toEqual({ ok: true, sees: true, limit: 8000 });
      headers = { 'x-ratelimit-limit-tokens': '300000' }; colour = 'I cannot see pictures';
      expect((await eve.post('/api/ai-settings/test', body)).json).toEqual({ ok: true, sees: false });
      expect((await eve.post('/api/ai-settings/models', { provider: 'groq', apiKey: key })).json).toEqual({ models: ['openai/gpt-oss-120b'] });
      vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: { message: `Bad key ${key}` } }), { status: 401, headers: { 'content-type': 'application/json' } }));
      const refused = await eve.post('/api/ai-settings/test', body); expect(refused.json.ok).toBe(false); expect(refused.text).not.toContain('secret1234');
    } finally { vi.unstubAllGlobals(); }
    // A saved key is not sent to an address it was not saved with.
    await eve.post('/api/ai-settings', { provider: 'groq', model: 'openai/gpt-oss-120b', apiKey: key });
    expect((await eve.post('/api/ai-settings/models', { provider: 'groq', baseUrl: 'https://example.com/v1' })).json.error).toMatch(/Enter your API key/);
  });
});
