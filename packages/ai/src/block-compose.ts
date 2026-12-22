// A video made of blocks, written from a brief: the model does not draw anything, it chooses ready-made blocks and fills in their props, and the answer is checked against the real
// catalog before anything is written. What comes back is a block project: a theme, a list of scenes ({ block, props, frames }) and overlays over them. It runs only the blocks' own
// code, so unlike a video the model writes as React it is safe on a host that must not run generated code.
import { explainerLooks, type VideoContent } from '@ove/schema';
import type { AiProvider, ChatMessage } from './providers';
import { extractJson } from './json';

export type BlockParam = { type: string; default?: unknown; description?: string };
/** What the composer needs to know about a block: the same fields as the blocks' catalog. */
export type BlockCatalogEntry = { id: string; name: string; description: string; category: string; kind: 'scene' | 'overlay'; durationFrames: number; params?: Record<string, BlockParam> };
export type BlockInstanceDraft = { block: string; props?: Record<string, unknown>; frames?: number; id?: string };
export type BlockProjectDraft = {
  theme: string;
  scenes: BlockInstanceDraft[];
  overlays?: (BlockInstanceDraft & { at: number })[];
};

/** The blocks a brief can be written with: those that stand on their own (the effect blocks work on footage, and the base ones are building pieces). */
export const composable = (catalog: BlockCatalogEntry[]): BlockCatalogEntry[] => catalog.filter(block => block.category !== 'effect' && block.category !== 'base');

const isPlainObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/** Checks a model's answer against the catalog. Every problem is listed with where it is, so the model can be told all of them at once. */
export function validateBlockProject(reply: unknown, catalog: BlockCatalogEntry[], target?: { frames: number }): { project?: BlockProjectDraft; problems: string[] } {
  const problems: string[] = [];
  if (!isPlainObject(reply)) return { problems: ['The reply must be one JSON object with "theme" and "scenes"'] };
  const byId = new Map(catalog.map(block => [block.id, block]));
  const theme = typeof reply.theme === 'string' ? reply.theme : '';
  if (!(explainerLooks as readonly string[]).includes(theme)) problems.push(`theme: "${theme}" is not a look. Looks: ${explainerLooks.join(', ')}`);
  if (!Array.isArray(reply.scenes) || !reply.scenes.length) return { problems: [...problems, 'scenes: give at least one scene block'] };
  const read = (list: unknown[], where: 'scenes' | 'overlays'): BlockInstanceDraft[] => list.flatMap((entry, index) => {
    const at = `${where}[${index}]`;
    if (!isPlainObject(entry)) { problems.push(`${at}: must be an object { "block": "<id>", "props": { ... } }`); return []; }
    const block = typeof entry.block === 'string' ? byId.get(entry.block) : undefined;
    if (!block) { problems.push(`${at}: no block "${String(entry.block)}"`); return []; }
    if (where === 'scenes' && block.kind !== 'scene') problems.push(`${at}: ${block.id} is an overlay block: put it in "overlays" with an "at" frame`);
    if (where === 'overlays' && block.kind !== 'overlay') problems.push(`${at}: ${block.id} is a scene block: put it in "scenes"`);
    const props: Record<string, unknown> = {};
    if (entry.props !== undefined && !isPlainObject(entry.props)) problems.push(`${at}.props: must be an object`);
    for (const [name, value] of Object.entries(isPlainObject(entry.props) ? entry.props : {})) {
      const param = block.params?.[name];
      if (!param) { problems.push(`${at}.props.${name}: ${block.id} has no prop "${name}". Its props: ${Object.keys(block.params ?? {}).join(', ') || 'none'}`); continue; }
      if (param.type === 'number' && !(typeof value === 'number' && Number.isFinite(value))) { problems.push(`${at}.props.${name}: must be a number`); continue; }
      if (param.type === 'list' && !Array.isArray(value)) { problems.push(`${at}.props.${name}: must be a JSON array`); continue; }
      if (param.type !== 'number' && param.type !== 'list' && typeof value !== 'string') { problems.push(`${at}.props.${name}: must be text`); continue; }
      props[name] = value;
    }
    if (entry.frames !== undefined && !(Number.isInteger(entry.frames) && (entry.frames as number) >= 1)) problems.push(`${at}.frames: must be a whole number of frames, 1 or more`);
    return [{ block: block.id, ...(Object.keys(props).length ? { props } : {}), ...(entry.frames !== undefined && Number.isInteger(entry.frames) ? { frames: entry.frames as number } : {}) }];
  });
  const scenes = read(reply.scenes, 'scenes');
  const overlayList = reply.overlays === undefined ? [] : Array.isArray(reply.overlays) ? reply.overlays : (problems.push('overlays: must be a list'), []);
  const overlays = read(overlayList, 'overlays').map((overlay, index) => {
    const at = (overlayList[index] as Record<string, unknown>)?.at;
    if (!(Number.isInteger(at) && (at as number) >= 0)) problems.push(`overlays[${index}].at: must be the frame it appears at, 0 or more`);
    return { ...overlay, at: Number.isInteger(at) ? (at as number) : 0 };
  });
  const total = scenes.reduce((sum, scene) => sum + (scene.frames ?? byId.get(scene.block)?.durationFrames ?? 0), 0);
  if (target && total && (total < target.frames * 0.6 || total > target.frames * 1.5)) problems.push(`scenes add up to ${total} frames; the video should be about ${target.frames} (use "frames" to lengthen or shorten a scene, or add or remove scenes)`);
  overlays.forEach((overlay, index) => { if (total && overlay.at >= total) problems.push(`overlays[${index}].at: frame ${overlay.at} is after the video ends (${total} frames)`); });
  if (problems.length) return { problems };
  return { problems, project: { theme, scenes, ...(overlays.length ? { overlays } : {}) } };
}

const describeBlock = (block: BlockCatalogEntry): string => {
  const params = Object.entries(block.params ?? {}).map(([name, param]) => `${name}:${param.type}${param.default !== undefined && param.default !== '' ? `="${String(typeof param.default === 'object' ? JSON.stringify(param.default) : param.default).slice(0, 40)}"` : ''}${param.description ? ` (${param.description.slice(0, 80)})` : ''}`).join('; ');
  return `- ${block.id} [${block.kind}, ${block.durationFrames} frames] ${block.description}${params ? `  props: ${params}` : ''}`;
};

export type BlockComposeOptions = {
  brief: string;
  durationSeconds?: number;
  fps?: number;
  /** The script, when one was written: its beats and on-screen copy are what the scenes say. */
  content?: VideoContent;
  language?: string;
  catalog: BlockCatalogEntry[];
  maxAttempts?: number;
  signal?: AbortSignal;
  onProgress?: (message: string) => void;
};
export type BlockComposeResult = { project: BlockProjectDraft; attempts: number; warnings: string[] };

const systemText = (catalog: BlockCatalogEntry[], frames: number, fps: number, options: BlockComposeOptions) => `You make a short video from ready-made blocks. You do not draw anything: you choose blocks and fill in their props with real, specific words for this video.
Reply with ONE JSON object and nothing else:
{
  "theme": "<a look>",
  "scenes": [ { "block": "<scene block id>", "props": { "<prop>": <value> }, "frames": <optional whole number> } ],
  "overlays": [ { "block": "<overlay block id>", "props": { }, "at": <frame it appears at>, "frames": <how long> } ]
}
Rules:
- Use only the blocks listed below, and only their props. A scene block goes in "scenes" (they play one after another), an overlay block in "overlays" (it sits over the scenes from frame "at").
- The scenes add up to about ${frames} frames (${(frames / fps).toFixed(1)} s at ${fps} fps). Each block has a default length; set "frames" to change it.
- Every text prop is real copy written for this brief: no placeholders, no "Lorem ipsum", no generic filler. Keep each line short enough to read on a phone. A number prop is a number; a list prop is a JSON array shaped as its description says.
- Open with a scene that states what this is (a title or a number), end with a call to action when the brief suits one, and vary the blocks: do not use the same block more than twice.
- "theme" is one of these looks, chosen for the subject (do not default to navy): ${explainerLooks.join(', ')}.${options.language ? `\n- Write all copy in ${options.language}.` : ''}
Blocks:
${catalog.map(describeBlock).join('\n')}`;

const userText = (options: BlockComposeOptions) => {
  const beats = options.content ? `\nThe script's beats (what each scene should say, in order):\n${options.content.beats.map(beat => `- ${beat.name} (${beat.seconds}s): "${beat.onScreen}"`).join('\n')}\n` : '';
  return `Brief: ${options.brief}${beats}`;
};

/** Asks the model for a block project, checks it against the catalog, and sends back every problem until it holds (or the attempts run out). */
export async function composeBlockProject(provider: AiProvider, options: BlockComposeOptions): Promise<BlockComposeResult> {
  const fps = options.fps ?? 30, frames = Math.round((options.durationSeconds ?? 15) * fps), catalog = composable(options.catalog), maxAttempts = Math.max(1, options.maxAttempts ?? 3);
  const messages: ChatMessage[] = [{ role: 'system', content: systemText(catalog, frames, fps, options) }, { role: 'user', content: userText(options) }];
  let last = '';
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    options.onProgress?.(`Choosing blocks with ${provider.id} (attempt ${attempt}/${maxAttempts})…`);
    const text = await provider.chat(messages, { json: true, task: 'compose', temperature: attempt === 1 ? 0.5 : 0.2, maxTokens: 3000, signal: options.signal });
    let reply: unknown;
    try { reply = extractJson(text); } catch (error) { last = (error as Error).message; messages.push({ role: 'assistant', content: text }, { role: 'user', content: `That cannot be read as JSON: ${last}\nReply with the corrected JSON object only.` }); continue; }
    const checked = validateBlockProject(reply, catalog, { frames });
    if (checked.project) return { project: checked.project, attempts: attempt, warnings: [] };
    last = checked.problems.join('; ');
    messages.push({ role: 'assistant', content: text }, { role: 'user', content: `Fix these problems and reply with the whole corrected JSON object:\n${checked.problems.map(problem => `- ${problem}`).join('\n')}` });
  }
  throw new Error(`The model did not produce a block project that fits the catalog after ${maxAttempts} attempts. Last problems: ${last}`);
}
