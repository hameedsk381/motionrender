// A launch film for a product: collect what is true about it (a screenshot, the brand colour, the site's own words, a voice line), then have the film written for it.
// There are no ready-made styles. With a model the agent directs and writes the film around this material; without one, the material and a brief are left for whoever writes it.
import { copyFile, mkdir, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { launchBrowser } from '@ove/core';
import { normalizeUrl, scrapeWebsiteBrand, type ScrapedWebsite } from './brand-scraper';
import { synthesizeEdgeSpeech } from './edge-tts';
import { runVideoAgent, type AgentOptions, type AgentResult } from './agent';
import type { AiProvider } from './providers';

export type LaunchReelAspect = '9:16' | '16:9' | '1:1';

export type LaunchPackOptions = {
  urlOrImage: string;
  name?: string;
  brandColor?: string;
  aspect?: LaunchReelAspect;
  durationSeconds?: number;
  voice?: boolean | string;
  tagline?: string;
  ctaText?: string;
  screenshot?: string;
  outputDir?: string;
  onProgress?: (message: string) => void;
};

/** What was found out about the product, kept as launch.json in the project. Only what the site or the person said: nothing here is invented. */
export type LaunchPack = {
  projectDir: string;
  name: string;
  brandColor?: string;
  tagline?: string;
  cta?: string;
  url?: string;
  /** Headings and sentences taken from the page. */
  excerpts: string[];
  /** The picture of the product, relative to the project; absent when the page could not be captured and none was given. */
  screenshot?: string;
  voice?: { src: string; seconds: number; says: string };
  width: number;
  height: number;
  durationSeconds: number;
};

const sizes: Record<LaunchReelAspect, { width: number; height: number }> = {
  '9:16': { width: 1080, height: 1920 },
  '16:9': { width: 1920, height: 1080 },
  '1:1': { width: 1080, height: 1080 },
};

export function launchReelTagline(description: string | undefined): string {
  const text = description?.replace(/\s+/g, ' ').trim() ?? '';
  if (text.length <= 90) return text;
  const first = [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)][0]?.segment.trim();
  return first && first.length <= 90 ? first : '';
}

/** Short headings and first sentences of the page, without its navigation. */
function pageExcerpts(
  scraped: ScrapedWebsite,
): string[] {
  const candidates: string[] = [];

  if (scraped.headings && Array.isArray(scraped.headings)) {
    for (const h of scraped.headings) {
      const clean = h.replace(/\s+/g, ' ').trim();
      if (
        clean.length >= 10 &&
        clean.length <= 45 &&
        !clean.toLowerCase().includes('cookie') &&
        !clean.toLowerCase().includes('sign in') &&
        !clean.toLowerCase().includes('log in') &&
        !clean.toLowerCase().includes('subscribe') &&
        !clean.toLowerCase().includes('navigation') &&
        !clean.toLowerCase().includes('menu') &&
        !candidates.includes(clean)
      ) {
        candidates.push(clean);
      }
    }
  }

  if (scraped.paragraphs && Array.isArray(scraped.paragraphs)) {
    const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });
    for (const p of scraped.paragraphs) {
      const clean = p.replace(/\s+/g, ' ').trim();
      const sentence = sentences.segment(clean).containing(0)?.segment.trim() ?? '';
      if (sentence.length >= 14 && sentence.length <= 42 && !candidates.includes(sentence)) {
        candidates.push(sentence);
      }
    }
  }

  return candidates.slice(0, 6);
}

/**
 * Captures a high-resolution screenshot of a website using Chromium.
 */
async function captureWebsiteScreenshot(url: string, destinationFile: string, log: (m: string) => void): Promise<boolean> {
  let browser: Awaited<ReturnType<typeof launchBrowser>> | undefined;
  try {
    log(`Capturing high-resolution viewport for ${url}…`);
    browser = await launchBrowser();
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 4000 });

    // Dismiss common cookie consent / modal dialogs if present
    try {
      const selectors = ['button:has-text("Accept")', 'button:has-text("Agree")', 'button:has-text("Allow")', '#cookie-banner', '.cookie-consent'];
      for (const sel of selectors) {
        const btn = await page.$(sel);
        if (btn) await btn.click().catch(() => {});
      }
    } catch {}

    await page.waitForTimeout(500);
    const buffer = await page.screenshot({ type: 'png', fullPage: false });

    await mkdir(dirname(destinationFile), { recursive: true });
    await writeFile(destinationFile, buffer);
    log(`✓ Captured screenshot saved to ${destinationFile}`);
    return true;
  } catch (err) {
    log(`Browser capture failed or timed out: ${(err as Error).message}`);
    return false;
  } finally { await browser?.close().catch(() => {}); }
}

/** Collects the material for a launch film into a project folder: assets/screenshot.png, assets/voiceover.wav and launch.json. */
export async function collectLaunchPack(options: LaunchPackOptions): Promise<LaunchPack> {
  const log = options.onProgress ?? (() => {});
  const input = options.urlOrImage.trim();
  if (!input) throw new Error('A launch film needs a website address or a screenshot');
  if (options.brandColor && !/^#[\da-f]{6}$/i.test(options.brandColor)) throw new Error('The brand color must be a six-digit hex value such as #38bdf8');
  const aspect = options.aspect ?? '9:16', size = sizes[aspect];
  if (!size) throw new Error(`The aspect must be one of ${Object.keys(sizes).join(', ')}, not "${aspect}"`);
  const isUrl = /^https?:\/\//i.test(input) || (!/\.(?:png|jpe?g|webp|gif|avif|svg|bmp)$/i.test(input) && /^[a-zA-Z0-9-]+\.[a-zA-Z]{2,}/i.test(input));

  let name = options.name || (isUrl ? new URL(normalizeUrl(input)).hostname.replace(/^www\./i, '') : basename(input, extname(input)));
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'launch';
  const projectDir = resolve(options.outputDir ?? join('ai-videos', `${slug}-${Date.now().toString(36)}`)), assetsDir = join(projectDir, 'assets');
  let brandColor = options.brandColor, tagline = options.tagline, excerpts: string[] = [], screenshot: string | undefined;
  const keep = async (file: string) => { await stat(file); await mkdir(assetsDir, { recursive: true }); screenshot = `assets/screenshot${extname(file).toLowerCase() || '.png'}`; await copyFile(file, join(projectDir, screenshot)); };

  if (isUrl) {
    const url = normalizeUrl(input);
    log(`Reading ${url}…`);
    try {
      const site = await scrapeWebsiteBrand(url);
      if (!options.name && site.siteName?.trim()) name = site.siteName.trim();
      brandColor ??= site.colors.find(color => /^#[\da-f]{6}$/i.test(color));
      tagline ??= launchReelTagline(site.description);
      if (!tagline && site.description) log('The website description does not supply a short tagline. Use --tagline to add one.');
      excerpts = pageExcerpts(site);
    } catch (error) { log(`The page could not be read: ${(error as Error).message}`); }
    if (options.screenshot) await keep(resolve(options.screenshot));
    else if (await captureWebsiteScreenshot(url, join(assetsDir, 'screenshot.png'), log)) screenshot = 'assets/screenshot.png';
    else log('There is no picture of the product. Give one with --shot screenshot.png.');
  } else await keep(resolve(options.screenshot ?? input));

  const url = isUrl ? input.replace(/^https?:\/\//i, '').replace(/\/+$/, '') : undefined, cta = options.ctaText?.trim() || (url ? 'Visit website' : undefined);
  let voice: LaunchPack['voice'];
  if (options.voice !== false) {
    const says = [name, tagline?.trim(), options.ctaText?.trim(), url ? `Visit ${url}` : ''].filter(Boolean).map(line => (/[.!?]$/.test(line!) ? line : `${line}.`)).join(' ');
    log('Speaking the voice line…');
    try {
      const speech = await synthesizeEdgeSpeech(says, { voice: typeof options.voice === 'string' ? options.voice : 'en-US-AvaNeural' }), src = `assets/voiceover.${speech.extension}`;
      await mkdir(assetsDir, { recursive: true }); await writeFile(join(projectDir, src), speech.data);
      voice = { src, seconds: Math.round((speech.transcript.words.at(-1)?.end ?? 0) * 10) / 10, says };
    } catch (error) { log(`No voice line: ${(error as Error).message}`); }
  }
  const pack: LaunchPack = { projectDir, name, ...(brandColor ? { brandColor } : {}), ...(tagline?.trim() ? { tagline: tagline.trim() } : {}), ...(cta ? { cta } : {}), ...(url ? { url } : {}), excerpts, ...(screenshot ? { screenshot } : {}), ...(voice ? { voice } : {}), ...size, durationSeconds: options.durationSeconds ?? 15 };
  await mkdir(projectDir, { recursive: true });
  const { projectDir: _here, ...kept } = pack;
  await writeFile(join(projectDir, 'launch.json'), JSON.stringify({ ...kept, brief: launchBrief(pack) }, null, 2) + '\n');
  return pack;
}

/** The brief for whoever writes the film, model or person: the facts, the files, and the rule that nothing else may be claimed. */
export function launchBrief(pack: Omit<LaunchPack, 'projectDir'>): string {
  return [
    `A ${pack.durationSeconds}-second launch film for ${pack.name}, ${pack.width}x${pack.height}.`,
    pack.tagline ? `What it is: ${pack.tagline}` : '',
    pack.excerpts.length ? `The site's own words, which may be quoted: ${pack.excerpts.map(text => `"${text}"`).join('; ')}.` : '',
    pack.screenshot ? `The real product is in ${pack.screenshot}. Declare it in config.assets as { id: 'product', type: 'image', src: './${pack.screenshot}' }, show it with <Img src="product" />, and make it the hero of at least one beat.` : 'There is no picture of the product: do not draw a made-up interface.',
    pack.voice ? `A voice line of ${pack.voice.seconds} s is in ${pack.voice.src}; play it with <Audio src="${pack.voice.src}" />. It says: "${pack.voice.says}"` : '',
    pack.cta || pack.url ? `End on ${[pack.cta && `"${pack.cta}"`, pack.url].filter(Boolean).join(' and ')}.` : '',
    'Use only these facts: no invented features, figures, customers or quotes.',
  ].filter(Boolean).join('\n');
}

/** Has the agent write the film around a pack. The host supplies the build and the checks, as for any film the agent writes. */
export function writeLaunchFilm(provider: AiProvider, pack: LaunchPack, host: Pick<AgentOptions, 'visualCheck' | 'critiqueFrames' | 'onProgress' | 'signal'>, build: (source: string, output: string) => Promise<unknown>): Promise<AgentResult> {
  return runVideoAgent(provider, {
    ...host, brief: launchBrief(pack), dir: pack.projectDir, width: pack.width, height: pack.height, format: pack.height > pack.width ? 'reel' : 'landscape', durationSeconds: pack.durationSeconds, fps: 30,
    brand: { name: pack.name, ...(pack.brandColor ? { colors: { primary: pack.brandColor } } : {}) },
  }, build);
}
