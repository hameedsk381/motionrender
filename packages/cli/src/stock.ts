// Real photos and clips from Pexels or Pixabay, for `mr stock`. The search runs with the person's own free key (PEXELS_API_KEY or PIXABAY_API_KEY; Pexels is used
// when both are set), asks for the shape the video needs and downloads the file into assets/. The choice is kept in a small file next to the footage, so asking
// again makes no request and picks the same file.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { defaultStockOptions, downloadStock, searchStock, STOCK_LABELS, STOCK_LICENSES, type StockOptions, type StockOrientation, type StockResult } from '@ove/api';

type Provider = 'pexels' | 'pixabay';
/** What was chosen for one scene: kept as assets/stock-<hash>.json beside the file. */
type Choice = { provider: Provider; query: string; kind: 'photo' | 'video'; orientation: StockOrientation; file: string; result: Omit<StockResult, 'file'> & { license: string } };

/** The shape of footage a video wants: portrait for a vertical or 4:5 video, square for 1:1, landscape for 16:9. */
export const orientationFor = (aspect: '9:16' | '1:1' | '4:5' | '16:9' | '3:4'): StockOrientation => (aspect === '16:9' ? 'landscape' : aspect === '1:1' ? 'square' : 'portrait');

/** "Photo: Jane Doe on Pexels", short enough for a scene's credit line (80 characters). */
export const creditLine = (kind: 'photo' | 'video', author: string, provider: Provider = 'pexels'): string => {
  const head = kind === 'video' ? 'Video: ' : 'Photo: ', tail = ` on ${STOCK_LABELS[provider]}`, room = 80 - head.length - tail.length;
  return `${head}${author.length > room ? `${author.slice(0, room - 1)}…` : author}${tail}`;
};

/** The best of a page of results: the shape asked for, and for video one long enough to hold a scene. */
export function pick(results: StockResult[], kind: 'photo' | 'video', orientation: StockOrientation): StockResult | undefined {
  const shaped = results.filter(item => (orientation === 'portrait' ? item.height >= item.width : orientation === 'landscape' ? item.width >= item.height : Math.abs(item.width - item.height) / Math.max(1, item.width, item.height) < 0.1));
  const pool = shaped.length ? shaped : results;
  return (kind === 'video' ? pool.find(item => (item.duration ?? 0) >= 5) : undefined) ?? pool[0];
}

export type StockStepOptions = {
  /** The video's folder: footage goes to <dir>/assets. */ dir: string;
  /** Pexels key (default: PEXELS_API_KEY). Pexels is not giving out new keys at present, so this is for people who already have one. */ pexelsKey?: string;
  /** Pixabay key (default: PIXABAY_API_KEY): a free sign-up at https://pixabay.com/api/docs/. */ pixabayKey?: string;
  /** Where the libraries live and how to fetch from them; tests point these at a stand-in. */ stock?: Partial<StockOptions>;
  onProgress?: (message: string) => void;
};

/** Which library to ask: Pexels when its key is set, else Pixabay; no key at all is an error that says how to get one. */
function chooseProvider(options: StockStepOptions, scene: number | string, query: string): { provider: Provider; apiKey: string } {
  const pexels = (options.pexelsKey ?? process.env.PEXELS_API_KEY ?? '').trim(), pixabay = (options.pixabayKey ?? process.env.PIXABAY_API_KEY ?? '').trim();
  if (pexels) return { provider: 'pexels', apiKey: pexels };
  if (pixabay) return { provider: 'pixabay', apiKey: pixabay };
  throw new Error(`${typeof scene === 'number' ? `Scene ${scene}` : scene} asks for stock footage ("${query}"), which needs a free key: set PIXABAY_API_KEY (sign up at https://pixabay.com/api/docs/) or PEXELS_API_KEY (Pexels is not giving out new keys at the moment). Or give the scene a file (src).`);
}

/**
 * One piece of footage for a search: from the choice remembered beside the files when there is one (no request, the same file as last time), else
 * found on the library, downloaded into assets/ and remembered.
 */
export async function fetchStockAsset(options: StockStepOptions, request: { query: string; kind: 'photo' | 'video'; orientation: StockOrientation; label: string; scene?: number }): Promise<{ choice: Choice; reused: boolean; limitLeft?: number }> {
  const use: StockOptions = { ...defaultStockOptions, ...options.stock }, assets = join(options.dir, 'assets'), { query, kind, orientation } = request;
  await mkdir(assets, { recursive: true });
  // The choice is remembered per library, so adding a key for another library later does not swap footage that is already chosen.
  const sidecars = (['pexels', 'pixabay'] as const).map(provider => join(assets, `stock-${createHash('sha1').update(`${provider}|${kind}|${orientation}|${query.toLowerCase()}`).digest('hex').slice(0, 10)}.json`));
  for (const sidecar of sidecars) {
    if (!existsSync(sidecar)) continue;
    try { const saved = JSON.parse(await readFile(sidecar, 'utf8')) as Choice; if (existsSync(join(assets, saved.file))) return { choice: saved, reused: true }; } catch { /* unreadable: look again */ }
  }
  const { provider, apiKey } = chooseProvider(options, request.scene ?? 'This search', query);
  options.onProgress?.(`Looking for ${kind === 'video' ? 'footage' : 'a photo'} of "${query}" on ${STOCK_LABELS[provider]} for ${request.label}…`);
  // Pixabay's video search has no shape to ask for, so a long page is asked for and the shape is chosen here.
  const page = await searchStock(provider, apiKey, { q: query, kind, page: 1, perPage: provider === 'pixabay' && kind === 'video' ? 50 : 20, orientation }, use);
  const best = pick(page.results, kind, orientation);
  if (!best) throw new Error(`${STOCK_LABELS[provider]} has no ${kind === 'video' ? 'video' : 'photo'} for "${query}" (${request.label}). Try other words, or give it a file (src).`);
  const bytes = await downloadStock(best.file, use), file = `${provider}-${best.id}${best.ext}`;
  await writeFile(join(assets, file), bytes);
  const { file: _link, ...rest } = best;
  const choice: Choice = { provider, query, kind, orientation, file, result: { ...rest, license: STOCK_LICENSES[provider] } };
  await writeFile(sidecars[provider === 'pexels' ? 0 : 1]!, JSON.stringify(choice, null, 2) + '\n');
  return { choice, reused: false, ...(provider === 'pexels' && page.limitLeft !== undefined ? { limitLeft: page.limitLeft } : {}) };
}
