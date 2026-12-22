// `mr launch-reel` and its MCP tool: collect what is true about a product (screenshot, colour, copy, voice line), then have a film written for it. There are no ready-made styles.
import { join, resolve } from 'node:path';
import { loadComposition, renderMedia } from '@ove/core';
import { collectLaunchPack, createProvider, writeLaunchFilm, type AiProvider, type LaunchPack, type LaunchPackOptions } from '@ove/ai';
import { buildReact, buildVideoSource } from './build';
import { reactCritiqueFrames, reactVisualCheck } from './react-video';
import { launchReelUsage, stylesRemoved } from './removed';
import { tidyScratch } from './video-project';

export type LaunchResult = { pack: LaunchPack; /** The film; absent when there is no model to write it. */ video?: string; /** Why there is no film. */ reason?: string; notes: string[] };

/** Collects the material and, where a model is set up, has the film written. `provider` is asked for only once the material is there. */
export async function launchFilm(options: LaunchPackOptions, provider: () => AiProvider): Promise<LaunchResult> {
  const log = options.onProgress ?? (() => {}), pack = await collectLaunchPack(options);
  let model: AiProvider;
  try { model = provider(); } catch (error) { return { pack, reason: (error as Error).message.split('\n')[0]!, notes: [] }; }
  if (model.id === 'mock') return { pack, reason: 'no AI model is set up (set GROQ_API_KEY or another provider key, or pass --provider)', notes: [] };
  const made = await writeLaunchFilm(model, pack, { onProgress: log, visualCheck: reactVisualCheck(pack.projectDir), critiqueFrames: reactCritiqueFrames(pack.projectDir) }, buildReact);
  await tidyScratch(pack.projectDir);
  return { pack, video: made.videoPath, notes: made.critique && !made.critique.ready ? made.critique.problems.map(problem => `Art director: ${problem}`) : [] };
}

/** What to do with the material when no model wrote the film. */
export const writeItYourself = (pack: LaunchPack) => `The material is ready in ${pack.projectDir}: launch.json has the facts and a brief${pack.screenshot ? `, ${pack.screenshot} is the product` : ''}${pack.voice ? `, ${pack.voice.src} is the voice line` : ''}. Write video.tsx there from that brief, then: mr make ${join(pack.projectDir, 'video.tsx')}`;

export async function runLaunchReel(argv: string[]): Promise<number> {
  const option = (name: string) => { const at = argv.indexOf(name); return at < 0 ? undefined : argv[at + 1]; }, flag = (name: string) => argv.includes(name), target = argv[1];
  if (!target || target.startsWith('--')) throw new Error('Usage: ' + launchReelUsage);
  if (flag('--style') || flag('--engine')) throw new Error(stylesRemoved);
  const seconds = option('--duration') === undefined ? undefined : Number(option('--duration'));
  if (seconds !== undefined && !(seconds > 0)) throw new Error('--duration needs a number of seconds');
  const result = await launchFilm({
    urlOrImage: target, name: option('--name'), brandColor: option('--brand'), aspect: option('--aspect') as LaunchPackOptions['aspect'], durationSeconds: seconds, voice: flag('--no-voice') ? false : option('--voice') ?? true,
    tagline: option('--tagline'), ctaText: option('--cta'), screenshot: option('--shot'), outputDir: option('--output-dir'), onProgress: message => console.log(message),
  }, () => createProvider({ provider: option('--provider'), model: option('--model') }));
  if (!result.video) {
    console.log(`\nNo film was written: ${result.reason}\n${writeItYourself(result.pack)}`);
    return flag('--render') || flag('--draft') || flag('--final') || option('--out') ? 1 : 0;   // a render was asked for and there is nothing to render
  }
  console.log(`\nWrote the launch film: ${result.video}`);
  for (const note of result.notes) console.log(`  note: ${note}`);
  if (flag('--render') || flag('--draft') || flag('--final') || option('--out')) {
    const out = resolve(option('--out') ?? join(result.pack.projectDir, 'launch.mp4')), built = await buildVideoSource(result.video);
    await renderMedia(loadComposition(built.raw), { output: out, baseDir: built.baseDir, allowCode: true, scale: flag('--draft') ? 0.5 : 1 });
    console.log(`Rendered ${out}`);
  } else console.log(`Next: mr make ${result.video}   (check it and draw one contact sheet)`);
  return 0;
}
