import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { creditLine, fetchStockAsset, orientationFor } from '../../packages/cli/src/stock';

// `mr stock` finds the footage asked for on Pixabay or Pexels with the person's own key, in the shape the video needs,
// downloads it, and credits it. These run against a stand-in for both libraries' APIs: no network, no real key.
const asked: string[] = [];
const json = (body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', ...headers } });
const standIn = (async (input: string | URL | Request) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  asked.push(url.toString());
  if (url.hostname === 'api.pexels.com') {
    return json({ photos: [
      { id: 11, width: 1800, height: 1200, photographer: 'Wide Wendy', url: 'https://www.pexels.com/photo/11/', src: { large2x: 'https://images.pexels.com/photos/11/wide.jpeg', medium: 'https://images.pexels.com/photos/11/m.jpeg' } },
      { id: 12, width: 1200, height: 1800, photographer: 'Jane Doe', photographer_url: 'https://www.pexels.com/@jane', url: 'https://www.pexels.com/photo/12/', src: { large2x: 'https://images.pexels.com/photos/12/tall.jpeg', medium: 'https://images.pexels.com/photos/12/m.jpeg' } },
    ], next_page: 'x', total_results: 2 }, { 'x-ratelimit-remaining': '41' });
  }
  if (url.hostname === 'pixabay.com' && url.pathname === '/api/') {
    return json({ totalHits: 2, hits: [
      { id: 21, imageWidth: 1900, imageHeight: 1200, user: 'wide_bob', pageURL: 'https://pixabay.com/photos/wide-21/', largeImageURL: 'https://pixabay.com/get/wide.jpg', webformatURL: 'https://pixabay.com/get/w.jpg' },
      { id: 22, imageWidth: 1200, imageHeight: 1900, user: 'tall_bob', pageURL: 'https://pixabay.com/photos/tall-22/', largeImageURL: 'https://pixabay.com/get/tall.jpg', webformatURL: 'https://pixabay.com/get/t.jpg' },
    ] });
  }
  if (url.hostname === 'pixabay.com' && url.pathname === '/api/videos/') {
    return json({ totalHits: 3, hits: [
      { id: 31, duration: 12, user: 'landscape_lou', pageURL: 'https://pixabay.com/videos/l-31/', videos: { large: { url: 'https://cdn.pixabay.com/video/l.mp4', width: 1920, height: 1080, thumbnail: 'https://cdn.pixabay.com/video/l.jpg' } } },
      { id: 32, duration: 3, user: 'short_sam', pageURL: 'https://pixabay.com/videos/s-32/', videos: { large: { url: 'https://cdn.pixabay.com/video/s.mp4', width: 1080, height: 1920, thumbnail: 'https://cdn.pixabay.com/video/s.jpg' } } },
      { id: 33, duration: 9, user: 'tall_tess', pageURL: 'https://pixabay.com/videos/t-33/', videos: { large: { url: 'https://cdn.pixabay.com/video/t.mp4', width: 1080, height: 1920, thumbnail: 'https://cdn.pixabay.com/video/t.jpg' } } },
    ] });
  }
  return new Response(Buffer.from(`file from ${url.hostname}${url.pathname}`));   // a footage file
}) as unknown as typeof fetch;
const stock = { fetch: standIn };

type Options = Parameters<typeof fetchStockAsset>[0];
const find = (query: string, options: Omit<Options, 'dir'>, kind: 'photo' | 'video' = 'photo', aspect: '9:16' | '16:9' = '9:16') => fetchStockAsset({ dir, ...options }, { query, kind, orientation: orientationFor(aspect), label: 'this search' });
let dir = '';
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'mr-stock-')); asked.length = 0; vi.stubEnv('PEXELS_API_KEY', ''); vi.stubEnv('PIXABAY_API_KEY', ''); });
afterEach(() => { vi.unstubAllEnvs(); rmSync(dir, { recursive: true, force: true }); });

describe('finding footage', () => {
  it('asks for portrait footage for a vertical video, landscape for a wide one', () => {
    expect([orientationFor('9:16'), orientationFor('4:5'), orientationFor('1:1'), orientationFor('16:9')]).toEqual(['portrait', 'portrait', 'square', 'landscape']);
  });

  it('uses Pexels when its key is set: portrait asked for, the tall photo chosen, and the requests left reported', async () => {
    const got = await find('city at night', { pexelsKey: 'px', pixabayKey: 'pb', stock });
    const url = new URL(asked[0]!);
    expect(asked[0]).toContain('api.pexels.com/v1/search');
    expect([url.searchParams.get('orientation'), url.searchParams.get('query')]).toEqual(['portrait', 'city at night']);
    expect(got).toMatchObject({ reused: false, limitLeft: 41, choice: { provider: 'pexels', file: 'pexels-12.jpeg', result: { author: 'Jane Doe' } } });
    expect(readFileSync(join(dir, 'assets', 'pexels-12.jpeg'), 'utf8')).toContain('images.pexels.com');
  });

  it('uses Pixabay when it is the only key, in the shape asked for, with its own licence', async () => {
    const got = await find('harbour', { pixabayKey: 'pb', stock });
    const url = new URL(asked[0]!);
    expect([url.hostname, url.searchParams.get('orientation'), url.searchParams.get('key')]).toEqual(['pixabay.com', 'vertical', 'pb']);
    expect(got.choice).toMatchObject({ file: 'pixabay-22.jpg', result: { author: 'tall_bob', license: 'Pixabay Content License', pageUrl: 'https://pixabay.com/photos/tall-22/' } });
    expect(got.limitLeft).toBeUndefined();
    await find('harbour', { pixabayKey: 'pb', stock }, 'photo', '16:9');
    expect(new URL(asked.filter(item => item.includes('/api/'))[1]!).searchParams.get('orientation')).toBe('horizontal');
  });

  it('chooses a vertical video of a usable length from a Pixabay page, since its video search has no shape to ask for', async () => {
    const got = await find('waves', { pixabayKey: 'pb', stock }, 'video');
    const url = new URL(asked[0]!);
    expect(url.pathname).toBe('/api/videos/');
    expect(url.searchParams.has('orientation')).toBe(false);
    expect(url.searchParams.get('per_page')).toBe('50');
    expect(got.choice).toMatchObject({ file: 'pixabay-33.mp4', result: { author: 'tall_tess' } });   // 33: vertical and 9 s; 32 is vertical but 3 s; 31 is wide
  });

  it('makes no request the second time, even without a key, and keeps the same footage', async () => {
    const first = await find('city at night', { pexelsKey: 'px', stock }), requests = asked.length;
    const second = await find('city at night', { stock });
    expect(asked.length).toBe(requests);
    expect(second).toMatchObject({ reused: true, choice: { file: first.choice.file } });
  });

  it('says how to get a key when there is none, and does not ask anyone anything', async () => {
    await expect(find('city', { stock })).rejects.toThrow(/PIXABAY_API_KEY[\s\S]*PEXELS_API_KEY[\s\S]*not giving out new keys/);
    expect(asked).toEqual([]);
  });

  it('refuses a download from anywhere but the libraries themselves', async () => {
    const evil = (async (input: string | URL | Request) => {
      const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
      if (url.hostname === 'api.pexels.com') return json({ photos: [{ id: 1, width: 10, height: 20, photographer: 'X', url: 'https://www.pexels.com/photo/1/', src: { large2x: 'https://evil.example.com/x.jpg' } }] });
      return new Response('nope');
    }) as unknown as typeof fetch;
    // A query no other test used: searches are cached for a while, so a repeated one would never reach this stand-in.
    await expect(find('cargo ship', { pexelsKey: 'px', stock: { fetch: evil } })).rejects.toThrow(/only come from Pexels or Pixabay/);
  });

  it('writes a credit that fits a scene, with a long name cut short', () => {
    expect(creditLine('photo', 'Jane Doe')).toBe('Photo: Jane Doe on Pexels');
    expect(creditLine('video', 'Sam', 'pixabay')).toBe('Video: Sam on Pixabay');
    const long = creditLine('photo', 'N'.repeat(200));
    expect(long.length).toBeLessThanOrEqual(80);
    expect(long.endsWith('… on Pexels')).toBe(true);
  });
});
