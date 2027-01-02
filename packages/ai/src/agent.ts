import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { loadComposition, safeZoneBands, type Composition } from '@ove/core';
import type { VideoContent } from '@ove/schema';
import { providerVision, visionProvider, type AiProvider, type ChatMessage } from './providers';
import { distillBrandPack, scrapeWebsiteBrand } from './brand-scraper';
import { directionSection, madeUpPromises, writeDirection, type CreativeDirection, type DirectionBeat, type DirectionPlanInput } from './direction';
import { critiqueVideo, polishRequest, type Critique, type CritiqueFrame } from './critique';

export type VideoFormat = 'reel' | 'landscape';

export type BrandColor = { primary: string; secondary?: string; accent?: string; background?: string; text?: string };
export type BrandFont = { heading?: string; body?: string };
export type BrandPack = {
  colors?: BrandColor;
  fonts?: BrandFont;
  logo?: string;         // file path or URL
  name?: string;         // brand name to include in copy
  /** One line the closing scene may print: phone, email, website. */
  contact?: string;
  style?: string;        // any free-text style notes e.g. "minimalist", "playful tech"
};

export type AgentOptions = {
  brief?: string;
  url?: string;
  dir?: string;
  format?: VideoFormat;
  durationSeconds?: number;
  fps?: number;
  render?: boolean;
  outputMp4?: string;
  onProgress?: (message: string) => void;
  signal?: AbortSignal;
  brand?: BrandPack;
  /** The written script: its beats fix the structure and its copy is what the video says. */
  content?: VideoContent;
  /** An explicit canvas (a square or 4:5 project, say) instead of the reel/landscape default. */
  width?: number;
  height?: number;
  /** A decided direction to follow, or `false` to skip the direction stage (it costs one model call). */
  direction?: boolean | CreativeDirection;
  /** The planner's first pass, when it ran: the direction stage refines it instead of inventing a second one. */
  plan?: DirectionPlanInput;
  /** Shapes of videos already made (directionShape of their direction.json): the direction is steered away from repeating one. */
  avoidShapes?: string[];
  visualCheck?: (videoPath: string, compositionPath: string) => Promise<{ passed: boolean; report: string; sheet?: Buffer; /** Worth a rewrite, though not a failure. */ advice?: string[] }>;
  /** Renders stills of the built video for the art-director pass. Without it the pass does not run. */
  critiqueFrames?: (compositionPath: string) => Promise<CritiqueFrame[]>;
  /** The model that looks at those stills. Defaults to the build provider when it can see images, else the operator's vision gateway. */
  critiqueProvider?: AiProvider;
  /** How many rewrites the art director may ask for after a clean build (default 2). Each costs a vision call and a rewrite. */
  polishRounds?: number;
};

export type AgentResult = {
  dir: string;
  videoPath: string;
  compositionPath: string;
  bundlePath: string;
  mp4Path?: string;
  previewPath?: string;
  directionPath?: string;
  direction?: CreativeDirection;
  attempts: number;
  code: string;
  /** The composition the last successful build wrote, with the script attached when one was supplied. */
  composition?: Composition;
  /** The art director's last verdict on the finished video, when that pass ran. */
  critique?: Critique;
  /** How many rewrites the art director's findings led to. */
  polished?: number;
};

/**
 * Returns true when the brief hints at a vertical reel format.
 * Checks for social/vertical keywords case-insensitively.
 */
export function detectReelFormat(brief: string): boolean {
  return /\b(reel|short|9:16|viral|tiktok|instagram|shorts|reels|vertical)\b/i.test(brief);
}

function brandPromptSection(brand: BrandPack): string {
  const lines: string[] = ['', '## Brand Tokens (REQUIRED - use ONLY these values)'];
  if (brand.colors) {
    const c = brand.colors;
    const colorParts: string[] = [];
    if (c.primary) colorParts.push(`primary=${c.primary}`);
    if (c.secondary) colorParts.push(`secondary=${c.secondary}`);
    if (c.accent) colorParts.push(`accent=${c.accent}`);
    if (colorParts.length) lines.push(`Colors: ${colorParts.join(', ')}`);
    if (c.background) lines.push(`Background: ${c.background}`);
    if (c.text) lines.push(`Text: ${c.text}`);
  }
  if (brand.fonts) {
    const f = brand.fonts;
    const fontParts: string[] = [];
    if (f.heading) fontParts.push(`heading="${f.heading}"`);
    if (f.body) fontParts.push(`body="${f.body}"`);
    if (fontParts.length) lines.push(`Fonts: ${fontParts.join(', ')}`);
  }
  if (brand.name) lines.push(`Brand Name: ${brand.name}`);
  if (brand.contact) lines.push(`Contact Line: ${brand.contact} (print it in the closing scene)`);
  if (brand.style) lines.push(`Style: ${brand.style}`);
  lines.push('You MUST use ONLY these brand colors and fonts in every component style. Do not invent new colors.');
  return lines.join('\n');
}

/** The written script as prompt text: the beats the video must carry, with the figures each one is allowed to show. */
function scriptSection(content: VideoContent): string {
  const beats = content.beats.map(beat => {
    const figures = beat.data.length ? `; figures: ${beat.data.map(datum => `${datum.label} ${datum.value}${datum.unit ? ` ${datum.unit}` : ''}${datum.period ? ` (${datum.period})` : ''}`).join(', ')}` : '';
    return `- ${beat.name}${beat.seconds ? ` (${beat.seconds} s)` : ''}: on screen "${beat.onScreen}"${beat.narration ? `; spoken "${beat.narration}"` : ''}${figures}`;
  });
  return `\n## Script\nThis video's copy is fixed. Set these beats, in this order, with this timing and this wording: do not rewrite the on-screen lines, do not paraphrase the spoken narration, and never invent a figure, date, name or claim.\n${beats.join('\n')}\n`;
}

const agentSystemPrompt = (format: VideoFormat, width: number, height: number, durationFrames: number, fps: number, reelSafeZone?: boolean, brand?: BrandPack, direction?: CreativeDirection, content?: VideoContent, models: string[] = []) => {
  // The same insets the design review measures against, rather than percentages retyped here.
  const reelBands = reelSafeZone ? safeZoneBands(width, height) : [];
  const reelNote = reelBands.length
    ? `\n## Safe zones (the platform's own UI covers these)\n${reelBands.map(band => `- ${band.name}: ${band.hint}`).join('\n')}\nKeep titles, captions and calls to action out of them. This constrains layout, not the visual language.\n`
    : '';
  const brandNote = brand ? brandPromptSection(brand) : '';
  const directionNote = direction
    ? `\n## Creative direction\n${directionSection(direction)}\nRealize this direction. Where a specific detail cannot be built in this runtime, keep the concept and choose the closest buildable technique.\n`
    : '';
  const scriptNote = content ? scriptSection(content) : '';

  const modelNote = models.length ? `\n## 3D objects in this project\n${models.map(model => `- ${model}`).join('\n')}\nMake one the film's main object if it is what the brief is about: \`import { Model } from 'motionrender/react'\`, then \`<Model src="${models[0]}" layer="front" studio={1} yaw={…} tilt={12} zoom={1.2} />\`. \`yaw\` (turn), \`tilt\` (look down on it, 90 is from above), \`zoom\`, \`light\`, \`left\`, \`top\`, \`width\` and \`height\` may be computed from the frame: turn it on the beat, tip it over, let it stand in for a letter. The default box is the whole video. It is drawn over your elements (\`layer="back"\`: under them, so leave the background off). Never name a model that is not in this list.\n` : '';

  return `You are a motion designer and creative developer. You own how this video's idea becomes pixels: composition, type, colour, motion, sound and pacing.
${directionNote}${scriptNote}
Write one complete, standalone, production-ready React video component file (\`video.tsx\`) that realizes the brief.

## Technical contract
1. Runtime: \`@ove/react\` (also importable as \`motionrender/react\`). Every frame is rendered on its own and must be reproducible, so all motion is a pure function of the frame.
   - Primitives: \`AbsoluteFill\`, \`Sequence\`, \`Series\`, \`useCurrentFrame\`, \`useVideoConfig\`, \`interpolate\`, \`spring\`, \`Easing\`, \`random\`, \`delayRender\`, \`continueRender\`, \`Audio\`, \`Img\`, \`staticFile\`.
   - Never animate with CSS transitions or keyframes, \`requestAnimationFrame\`, \`setTimeout\` or \`Date.now()\`; drive every value from the frame.
   - Inside a \`<Sequence from={N}>\`, \`useCurrentFrame()\` counts from the start of that sequence (0 at its first frame), not from the start of the video. Time everything in a scene from 0; never pass the sequence's absolute start frame to a child as its own start, or the child stays invisible.
   - Place layers explicitly. An \`AbsoluteFill\` is a full-frame box: \`style={{ x, y }}\` anchors it at that point (text with no width is centred on x when \`textAlign: 'center'\`), and \`translateX\`, \`translateY\`, \`scale\` and \`rotate\` move it. \`left\`/\`top\`/\`width\`/\`height\` work too. Plain CSS layout props that a browser ignores (\`x\`, \`y\` on a \`<div>\`) will not place anything.
   - \`from\` and \`durationInFrames\` on an \`AbsoluteFill\` show it only for that stretch of absolute frames (no remap); use \`Sequence\` when children should count from 0.
   - Nothing on screen may sit still for long. Every element that remains visible must keep changing (drift, parallax, scale, a ticking figure) or leave; once a beat's elements have all arrived and nothing exits, that is a still frame and the review rejects it.
   - Do not fetch anything at render time.
2. Canvas: ${width}x${height} (${format === 'reel' ? '9:16 vertical' : '16:9 landscape'}), ${fps} fps, ${durationFrames} frames (${(durationFrames / fps).toFixed(1)} s).
3. File shape:
   - Export \`config\` with \`id\`, \`name\`, \`width\`, \`height\`, \`fps\`, \`durationInFrames\`, and the strings and numbers the video needs in \`props\`.
   - \`motionBlur: { samples: 6, shutter: 180 }\` in \`config\` blurs whatever moves. Add it when something travels fast (about 40 px a frame or more), spins or is thrown; leave it out for calm films, charts and stepped or paper-cut motion. Compute positions from the frame as a number: steps such as \`Math.floor(frame / 3)\` do not blur.
   - Default-export the component, reading the frame with \`useCurrentFrame()\` and the canvas with \`useVideoConfig()\`.

4. Toolkit — optional resources, not a recipe. Use a component only when it makes ${direction ? 'this direction' : 'this video'} better, and write your own components or effects whenever that is the truer build.
   - Motion helpers: \`springValue({ frame, fps, delay, preset, from, to })\` and \`stagger(index, framesPerItem, startDelay)\` (presets: 'bouncy', 'snappy', 'smooth', 'wobbly', 'gentle').
   - \`<KineticText text="..." delay={n} staggerDelay={3} preset="bouncy" />\` word-by-word entrance.
   - \`<AmbientGlow orbs={[...]} blur={100} />\` atmospheric colour fields.
   - \`<GlassCard delay={n} preset="snappy">…</GlassCard>\` frosted surface with a border highlight.
   - \`<NumberTicker value={100} decimals={0} prefix="$" suffix="/mo" delay={n} />\` animated figure.
   - \`<Badge dotColor="#38bdf8" delay={n}>…</Badge>\` status pill.
   - \`<DeviceFrame url="example.com" delay={n}>…</DeviceFrame>\` browser or device frame.
   - \`<ProgressBar value={0.85} color="#38bdf8" delay={n} />\`, \`<BentoGrid>\` / \`<BentoCard>\`, \`<Typewriter>\`, \`<Waveform>\`, \`<CodeEditor>\`.
   - Sound: a cue plays from the moment it is on screen and has no timing prop of its own, so wrap it: \`<Sequence from={48} durationInFrames={30}><Audio src="sfx:thump" volume={0.6} /></Sequence>\`. The only sounds are sfx: names. Synthesised: whoosh, pop, ding, click, thump, tick, riser, shimmer, sparkle, impact, ambient-pad, bed-calm, bed-pulse. Recorded, for a thing the picture shows: switch, toggle, select, confirm, error, drop, page-turn, paper, book-close, book-down, scribble, cloth, coins, keys, latch, glass, dishes, pot, chop, slice, stones, spring, bell, gong, knock, wood, metal-hit, hit, slam, door-open, door-close, creak, footstep, footstep-wood, footstep-wet, splash, plop, air, thunder. Recorded backgrounds, played with \`loop\` at a volume near 0.2: water-loop, street-loop, building-site-loop, room-loop, machine-loop. Sound is optional.
   - Never name a media file that is not already in the project: there is no music library, so an invented path such as \`audio/pad.mp3\` makes the video fail to render. Use the built-in sounds above, or no sound.

5. Make a film, not a set of cards:
   - Show it, do not caption it. When the script says "a sea", the picture is a sea; a card with the words on it is a slide. Aim for a drawn picture in every beat, with type supporting it.
   - Hold it together with what the direction chose (a place, a character, one action, a rule, or an object that changes), so that each beat grows out of the one before. Do not add a dot or a shape that travels through every beat if the direction does not ask for one.
   - No slide furniture: no counters ("02 / 05"), scene names, corner labels, progress bars or small capitals above a headline. End soon after the last line can be read, not on a long still card.
   - Change scenes by turning one object into the next: a lid opens until it is the floor, a cup fills until it is the night. Do not fade, wipe or slide between unrelated pictures. While it changes, everything it touches changes with it: shadows and text take the colours of the new ground as it reaches them.
   - Fill the frame. In every beat the main drawing is at least half as tall as the frame, or runs off its edge on purpose, and the words that matter are at least a tenth of its height. Small objects in a row on an empty ground are a diagram.
   - Put the words in the picture: a drawn object is one of the letters, a light passes over them, they follow the curve of the ground (\`<textPath>\`), or what happens pushes them aside. Then hold each line whole, still and uncovered for 1.5 s or more.
   - The surest change of scene: the object grows until it fills the frame, everything behind it changes unseen, and it shrinks into the next picture.
   - Set \`const BEAT = Math.round(fps / 2)\` and start landings, changes and sounds on multiples of it.
   - One light: every shadow and highlight agrees on where it is. One camera: move the world as one group, and begin close on a detail before pulling back.
   - Build on the direction's story fact when it has one: show the number as something that can be counted or used up on screen, not only as a printed figure. Never make up a price, an offer, a promise or a figure about the product, the company or its customers.
   - Draw it yourself. For many elements, organic shapes or anything 3D, paint one \`<canvas>\` in \`useLayoutEffect\` from the current frame (dots, meshes and simple perspective cost little), or build it in SVG. To turn one picture into the next, compute where every element is in both and move it between them.
   - Let the end answer the beginning: return to the opening image, changed by what happened.
   - Frame 0 is the thumbnail: the hero is already in view on it.
   - Place each sound at the frame where something lands, turns or bursts.
   - Keep every drawn letter, shape and edge inside the canvas: compute the width of what you draw and fit it with a margin. The automatic checks follow \`fillText\`, but not letters built from shapes or dots. Set words to be read as HTML text over the canvas.

6. Design authorship:
   - The direction decides the number of scenes, their structure, transitions, camera and sound. There is no required three-act shape, no required hook/value/CTA sequence and no required camera move.
   - Do not reach for a house style. Glass cards, bento grids, neon glow, floating dark gradients and a slow continuous zoom are not defaults; use one only if the direction calls for it.
   - Type is designed, not defaulted: set size, weight, tracking, line length and alignment deliberately, and let the type carry meaning where it can.
   - Keep the video recognisably one piece: one palette, one type system, one motion language, even as scenes change.
   - A scene must earn its place. If it shows nothing but decoration, cut it or make it say something.
${reelNote}${brandNote}${modelNote}
## Output format
   - Output ONLY the clean TypeScript React source code.
   - Do NOT wrap it in conversational filler. Fenced code blocks (\`\`\`tsx ... \`\`\`) are accepted.`;
};

/**
 * The code in a reply. Models open a fence twice, leave one unclosed, or put a sentence around the block, so the code is
 * whatever lies between the fence lines: the longest such stretch, preferring one that looks like a module.
 */
export function extractCode(text: string): string {
  const stretches = text.split(/^[ \t]*```[a-z]*[ \t]*$/gim).map(part => part.trim()).filter(Boolean);
  if (stretches.length <= 1) return (stretches[0] ?? text).trim();
  const modules = stretches.filter(part => /\bexport\b|\bimport\b/.test(part));
  return (modules.length ? modules : stretches).reduce((longest, part) => (part.length > longest.length ? part : longest));
}

/** Mistakes that build and render without a word: sound cues given a time in a prop that does not exist (all of them play at once), and an offer nobody made. */
export function codeSlips(code: string, known: string): string | undefined {
  const timed = /<Audio\b[^>]*?\s(from|frame|at|start|startAt|startFrame|delay)=/.exec(code);
  if (timed) return `<Audio> has no "${timed[1]}" prop, so every sound would play from the first frame. Put each cue in a Sequence: <Sequence from={48} durationInFrames={30}><Audio src="sfx:thump" /></Sequence>.`;
  const promised = madeUpPromises(code, known);
  return promised.length ? `The film makes a promise that is not in the brief: ${promised.map(found => `"${found}"`).join(', ')}. Take it out; do not write another offer in its place.` : undefined;
}

/** True when an answer opens a code fence and never closes it: the model ran out of room before the end of the file. */
export const endsEarly = (text: string): boolean => (text.match(/^[ \t]*```/gm)?.length ?? 0) % 2 === 1;

/**
 * Autonomous Video Agent that plans, codes, builds, and self-corrects React videos.
 */
export async function runVideoAgent(
  provider: AiProvider,
  options: AgentOptions,
  buildHelper?: (source: string, output: string) => Promise<unknown>
): Promise<AgentResult> {
  if (provider.id === 'mock') throw new Error('React authoring requires a configured text model. For an offline placeholder video (video.tsx and props.json), run mr ai compose demo --provider mock --brief "Preview".');
  let activeBrief = options.brief?.trim() || '';
  let activeBrand = options.brand;

  // If a website URL is provided, autonomously scrape brand tokens and value props
  if (options.url) {
    options.onProgress?.(`🌐 Ingesting brand and value propositions from ${options.url}…`);
    try {
      const scraped = await scrapeWebsiteBrand(options.url);
      const distilled = await distillBrandPack(scraped, provider);
      
      // Merge brand tokens: explicitly provided brand overrides scraped values
      activeBrand = {
        name: options.brand?.name || distilled.brand.name,
        colors: {
          primary: options.brand?.colors?.primary || distilled.brand.colors?.primary || '#6366f1',
          ...distilled.brand.colors,
          ...options.brand?.colors,
        },
        fonts: {
          ...distilled.brand.fonts,
          ...options.brand?.fonts,
        },
        logo: options.brand?.logo || distilled.brand.logo,
        style: options.brand?.style || distilled.brand.style,
      };

      if (!activeBrief) {
        activeBrief = distilled.suggestedBrief;
        options.onProgress?.(`💡 Auto-synthesized brief from ${options.url}: "${activeBrief}"`);
      } else {
        options.onProgress?.(`🎨 Extracted brand "${activeBrand?.name || 'Brand'}" (${activeBrand?.colors?.primary || '#6366f1'}) from ${options.url}`);
      }
    } catch (err: any) {
      options.onProgress?.(`⚠️ Website brand ingestion warning: ${err?.message || err}. Continuing with default styling.`);
    }
  }

  if (!activeBrief) {
    activeBrief = 'Create a punchy modern motion graphics product launch video';
  }

  // Determine format: explicit > auto-detect from brief > default landscape
  const format: VideoFormat = options.format ?? (detectReelFormat(activeBrief) ? 'reel' : 'landscape');
  const width = options.width ?? (format === 'reel' ? 1080 : 1920);
  const height = options.height ?? (format === 'reel' ? 1920 : 1080);
  // Platform bands belong to a portrait social video, not to every portrait canvas (a 4:5 feed video has no reel UI).
  const reelSafeZone = format === 'reel' && height / width > 1.5;
  const fps = options.fps ?? 30;
  const durationSeconds = options.durationSeconds ?? 6;
  const durationFrames = Math.max(30, Math.round(durationSeconds * fps));
  const dir = resolve(options.dir ?? join(process.cwd(), `agent-video-${Date.now()}`));

  options.onProgress?.(`🎬 Video Director Agent initializing in ${dir}…`);
  await mkdir(dir, { recursive: true });

  // Decide the creative direction before any code: the brief alone leaves every visually different video looking the
  // same. A stage failure never blocks the build — the agent still writes the video, just without a fixed direction.
  let direction: CreativeDirection | undefined = typeof options.direction === 'object' ? options.direction : undefined;
  if (options.direction !== false && !direction) {
    const written = await writeDirection(provider, {
      brief: activeBrief, known: options.content ? JSON.stringify(options.content) : undefined, width, height, fps, durationSeconds,
      brand: activeBrand, plan: options.plan, avoidShapes: options.avoidShapes, signal: options.signal, onProgress: options.onProgress,
    });
    direction = written.direction;
    if (!direction) options.onProgress?.(`⚠️ No fixed direction: ${written.problems[0] ?? 'the model did not answer in direction form'}. Designing from the brief alone.`);
  }
  // A written script owns the beats: the direction styles them instead of choosing its own structure.
  if (direction && options.content) {
    const each = durationSeconds / options.content.beats.length;
    const structure: DirectionBeat[] = options.content.beats.map(beat => ({ name: beat.name, seconds: beat.seconds ?? Math.round(each * 10) / 10, idea: beat.onScreen }));
    direction = { ...direction, structure };
  }
  let directionPath: string | undefined;
  if (direction) {
    directionPath = join(dir, 'direction.json');
    await writeFile(directionPath, JSON.stringify(direction, null, 2) + '\n', 'utf8');
    options.onProgress?.(`🎨 Direction: ${direction.concept}`);
  }

  // A long folder path used to eat the whole message: show the project's files by name, and enough of the error to act on.
  const readable = (text: string, max = 360) => text.split(dir).join('.').split(dir.split('\\').join('/')).join('.').replace(/\s+/g, ' ').trim().slice(0, max);
  // A .glb someone put in the project's assets folder is there to be used; the model cannot make one itself.
  const models = (await readdir(join(dir, 'assets')).catch(() => [] as string[])).filter(name => /^[\w. -]+\.glb$/i.test(name)).slice(0, 8).map(name => `assets/${name}`);
  const messages: ChatMessage[] = [
    { role: 'system', content: agentSystemPrompt(format, width, height, durationFrames, fps, reelSafeZone, activeBrand, direction, options.content, models) },
    {
      role: 'user',
      content: `Brief: "${activeBrief}"\n\n${direction ? 'Build the video the direction describes.' : 'Design the video this brief calls for.'}${options.content ? ' Its copy is the script above: use it as written.' : ''} Write the complete video.tsx file now.`
    }
  ];

  let videoCode = '';
  let attempts = 0;
  let composition: Composition | undefined;
  let currentTask: import('./providers').ChatTask = 'compose';
  const maxAttempts = 3;
  const videoPath = join(dir, 'video.tsx');
  const compositionPath = join(dir, 'composition.json');
  const bundlePath = join(dir, 'video.bundle.js');

  // The composition file is the project's deliverable, so the script travels in it like it does on every other route.
  // A build helper that writes no composition is not a build failure: it just leaves the video without one here.
  const finishBuild = async (): Promise<Composition | undefined> => {
    let raw: Record<string, any> | undefined;
    try { raw = JSON.parse(await readFile(compositionPath, 'utf8')); } catch { raw = undefined; }
    if (raw && options.content) {
      raw = { ...raw, content: options.content };
      await writeFile(compositionPath, JSON.stringify(raw, null, 2) + '\n', 'utf8');
    }
    return raw ? loadComposition(raw) : undefined;
  };

  // What the review noticed but does not fail a video for: small drawings on an empty ground, a first frame with nothing on it.
  let advice: string[] = [];
  while (attempts < maxAttempts) {
    attempts++;
    options.onProgress?.(`⚡ Generating React motion code with ${provider.id} (${currentTask}, attempt ${attempts}/${maxAttempts})…`);
    
    const reply = await provider.chat(messages, {
      task: currentTask,
      temperature: attempts === 1 ? 0.4 : 0.2,
      signal: options.signal,
    });

    videoCode = extractCode(reply);
    const cutOff = endsEarly(reply);
    await writeFile(videoPath, videoCode, 'utf8');

    if (!buildHelper) {
      // In standalone mode without build helper, write code and return
      break;
    }

    options.onProgress?.(`🔨 Compiling and validating React motion graphics…`);
    try {
      const slip = attempts < maxAttempts ? codeSlips(videoCode, `${activeBrief}\n${options.content ? JSON.stringify(options.content) : ''}`) : undefined;
      if (slip) throw new Error(slip);
      await buildHelper(videoPath, compositionPath);
      options.onProgress?.(`✅ Video code compiled and bundled successfully!`);
      composition = (await finishBuild()) ?? composition;

      // Visual self-healing: check the rendered output for design issues
      if (options.visualCheck) {
        options.onProgress?.(`🔍 Running visual design review…`);
        const visualResult = await options.visualCheck(videoPath, compositionPath);
        advice = visualResult.advice ?? [];
        if (!visualResult.passed) {
          options.onProgress?.(`⚠️ Visual review failed: ${readable(visualResult.report)}`);

          if (attempts >= maxAttempts) {
            throw new Error(`Video Agent could not produce a passing visual review after ${maxAttempts} attempts.\nLast report:\n${visualResult.report}`);
          }

          // Only a model that can see may be sent the sheet: a text-only model refuses the whole message, which would turn
          // a fixable design fault into a failed build.
          const canSee = providerVision(provider);
          currentTask = visualResult.sheet && canSee ? 'vision' : 'heal';

          // Build a repair message for visual issues
          const repairContent = `The video compiled but the design review found these issues:\n${visualResult.report}\n\nPlease fix ONLY these design problems. Output the full corrected video.tsx.`;
          const repairMessages: ChatMessage[] = [
            { role: 'assistant', content: `\`\`\`tsx\n${videoCode}\n\`\`\`` },
            { role: 'user', content: repairContent },
          ];

          messages.splice(2);   // the brief and the latest code only, for the same reason as the build repair below
          // Attach the contact sheet image if the provider supports it (best-effort)
          if (visualResult.sheet && canSee) {
            try {
              const base64 = visualResult.sheet.toString('base64');
              const imageMessage: ChatMessage = {
                role: 'user',
                content: [
                  { type: 'text', text: 'Contact sheet from the visual review (20 frames):' },
                  { type: 'image_url', image_url: { url: `data:image/png;base64,${base64}` } },
                ] as any,
              };
              messages.push({ role: 'assistant', content: `\`\`\`tsx\n${videoCode}\n\`\`\`` });
              messages.push(imageMessage);
              messages.push({ role: 'user', content: repairContent });
            } catch {
              messages.push(...repairMessages);
            }
          } else {
            messages.push(...repairMessages);
          }
          continue;
        }
        options.onProgress?.(`✅ Visual design review passed!`);
      }

      break;
    } catch (error: any) {
      const errorMsg = error?.message ?? String(error);
      options.onProgress?.(`⚠️ Build issue detected: ${readable(errorMsg)}`);
      
      if (attempts >= maxAttempts) {
        throw new Error(`Video Agent could not produce a valid build after ${maxAttempts} attempts.\nLast error:\n${errorMsg}`);
      }

      // Self-correction loop: prompt the model to fix the exact build issue. Only the latest code and error go back: the earlier
      // attempts are what failed, and carrying them made each retry bigger until a provider with a small request limit refused it.
      messages.splice(2);
      // An answer that stopped before its end ran out of room. Sending the half back leaves even less, so ask for a shorter film instead.
      if (cutOff) {
        const lines = videoCode.split('\n').length;
        options.onProgress?.(`✂️ The answer was cut off after ${lines} lines; asking for a shorter one.`);
        messages.push({ role: 'user', content: `Your last answer was cut off after ${lines} lines, before the file ended, so none of it can be used. Write the complete video.tsx again in at most ${Math.max(120, Math.round(lines * 0.55))} lines: one component per idea, loops instead of repeated markup, short style objects, no comments. Keep the direction; simplify the drawing.` });
        continue;
      }
      messages.push(
        { role: 'assistant', content: `\`\`\`tsx\n${videoCode}\n\`\`\`` },
        {
          role: 'user',
          content: `The generated video.tsx failed to build with this error:\n${errorMsg.slice(0, 1500)}\n\nPlease fix the error completely and output the full corrected video.tsx.`
        }
      );
    }
  }

  // The art director's pass: look at the finished build, and rewrite it while the critique finds problems that matter.
  // A rewrite that does not build or fails the review is dropped for the version that did, so this can only improve a result.
  let critique: Critique | undefined;
  let polished = 0;
  const rounds = Math.max(0, options.polishRounds ?? 2);
  if (buildHelper && options.critiqueFrames && (composition as Composition | undefined)) {
    // The art director reads pictures, so it needs a model that sees them. A text-only build model (Groq's default) still
    // builds; its frames go to the operator's vision gateway when one is configured, and the miss is reported, not hidden.
    const reviewer = options.critiqueProvider ?? visionProvider(provider);
    if (!reviewer && !advice.length) options.onProgress?.(`The art director needs a model that can see images; ${provider.id} (${provider.model}) cannot, and no vision gateway is configured (set FREELLMAPI_API_KEY). Continuing without that pass.`);
    else for (let round = 0; ; round++) {
      let frames: CritiqueFrame[];
      try { frames = await options.critiqueFrames(compositionPath); }
      catch (error: any) { options.onProgress?.(`⚠️ Could not render frames for the art director: ${String(error?.message ?? error).split('\n')[0]}`); break; }
      if (!frames.length) break;
      options.onProgress?.(`🎨 Art director is looking at ${frames.length} frames${round ? ` (after rewrite ${round})` : ''}…`);
      const looked = reviewer ? await critiqueVideo(reviewer, {
        brief: activeBrief, width, height, direction, content: options.content, frames, signal: options.signal, onProgress: options.onProgress,
      }) : undefined;
      if (looked) critique = looked;
      // The review measured these, so they stand when no critic could look, and beside a critic's own notes. A critic that saw the frames and approved them has the last word: empty space can be meant.
      const verdict: Critique | undefined = advice.length && !looked?.ready ? { score: Math.min(looked?.score ?? 5, 7), ready: false, seen: looked?.seen ?? [], problems: [...advice, ...(looked?.problems ?? [])] } : looked;
      if (!verdict) break;
      if (verdict.ready) { options.onProgress?.(`✅ Art director approved (${verdict.score}/10).`); break; }
      if (round >= rounds) { options.onProgress?.(`Art director's notes remain (${verdict.score}/10): ${verdict.problems[0]}`); break; }
      options.onProgress?.(`✍️ Polishing: ${verdict.problems.length} problem${verdict.problems.length === 1 ? '' : 's'} from the art director (${verdict.score}/10)…`);
      const previousCode = videoCode;
      let reply: string;
      // The film is already built: a rewrite the model cannot take (a small plan's limit, a lost connection) must not cost it.
      try {
        reply = await provider.chat([
          messages[0]!, messages[1]!,
          { role: 'assistant', content: `\`\`\`tsx\n${videoCode}\n\`\`\`` },
          { role: 'user', content: polishRequest(verdict) },
        ], { task: 'compose', temperature: 0.3, signal: options.signal });
      } catch (error: any) {
        if (options.signal?.aborted) throw error;
        options.onProgress?.(`⚠️ The rewrite could not be asked for (${readable(String(error?.message ?? error), 200)}); keeping the film as it is. Still to improve: ${verdict.problems.join(' | ')}`);
        break;
      }
      const candidate = extractCode(reply);
      attempts++;
      try {
        const slip = codeSlips(candidate, `${activeBrief}\n${options.content ? JSON.stringify(options.content) : ''}`);
        if (slip) throw new Error(slip);
        await writeFile(videoPath, candidate, 'utf8');
        await buildHelper(videoPath, compositionPath);
        composition = (await finishBuild()) ?? composition;
        if (options.visualCheck) {
          const check = await options.visualCheck(videoPath, compositionPath);
          if (!check.passed) throw new Error(`the design review failed: ${check.report.slice(0, 160)}`);
          advice = check.advice ?? [];
        }
        videoCode = candidate;
        polished++;
      } catch (error: any) {
        options.onProgress?.(`⚠️ The rewrite did not hold up (${String(error?.message ?? error).split('\n')[0]}); keeping the version that did.`);
        videoCode = previousCode;
        await writeFile(videoPath, previousCode, 'utf8');
        await buildHelper(videoPath, compositionPath);
        composition = (await finishBuild()) ?? composition;
        break;
      }
    }
  }

  return {
    dir,
    videoPath,
    compositionPath,
    bundlePath,
    directionPath,
    direction,
    attempts,
    code: videoCode,
    composition,
    ...(critique ? { critique } : {}),
    ...(polished ? { polished } : {}),
  };
}

