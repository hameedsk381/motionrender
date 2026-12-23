// MCP tools and resources for agents that write videos themselves (Claude Code, Codex, Cursor and any other): the agent is the model, so none of
// these needs an AI provider key. It writes a video.tsx, and these tools build it, look up real
// facts and report what is wrong. The AI-writer tools in mcp.ts remain for clients that want the engine to do the writing.
import { readFile, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { compositionJsonSchema } from '@ove/schema';
import { checkFfmpeg, describeBrowser } from '@ove/core';
import { gatherFacts, lookupSchema } from '@ove/ai';
import { makeReport, makeVideo, type MakeRender } from './make';
import { initProject, skillsRoot } from './init';
import { schemaSlice, sliceNames } from './schema-slice';

type ToolResult = { content: ({ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string })[]; isError: boolean };
const reply = (text: string, isError = false): ToolResult => ({ content: [{ type: 'text', text }], isError });
const json = (value: unknown) => JSON.stringify(value, null, 2);

export const AGENT_TOOLS = [
  {
    name: 'motionrender_make_video',
    description: 'THE QUICK PATH: check, build and review a video.tsx in ONE call, and optionally render it. It builds the video, runs the design review and returns every problem at once, plus ONE contact-sheet image of the whole video, so no separate validate, still or review calls are needed. Fix what it lists and call it again. render: "draft" makes a quick half-size MP4 to check the motion, "final" the full-quality one; nothing is rendered over review errors.',
    inputSchema: { type: 'object', properties: { file: { type: 'string', description: 'Path to the video.tsx' }, render: { type: 'string', enum: ['none', 'draft', 'final'], description: 'Render after the checks (default none)' }, output: { type: 'string', description: 'The MP4 file (default: draft.mp4 or out.mp4 beside the video)' } }, required: ['file'] },
  },
  {
    name: 'motionrender_schema',
    description: 'The JSON Schema of a canvas of layers (the studio\'s data format): every field, default and limit. It is about 450 KB, so ask for the layer you need, e.g. layer "text"; list: true names them. A video written as video.tsx does not need it.',
    inputSchema: { type: 'object', properties: { layer: { type: 'string', description: 'One layer type only, e.g. text' }, list: { type: 'boolean', description: 'Name the layer types instead' } } },
  },
  {
    name: 'motionrender_facts',
    description: 'Look up real facts to ground a script, from public APIs that need no key: Wikipedia (what a thing is), the World Bank (latest figures for countries: population, gdp, gdp_per_capita, life_expectancy, internet_users, inflation, unemployment, urban_population) and Frankfurter (exchange rates). Each fact comes with its source and date: put them in the scene and in the script\'s "sources". Prefer this to remembering numbers.',
    inputSchema: { type: 'object', properties: { lookups: { type: 'array', description: 'Up to 8 lookups: {"type":"wikipedia","topic":"Load balancing"}, {"type":"country","countries":["India","Brazil"],"indicator":"population"} or {"type":"exchange","base":"USD","quotes":["INR","EUR"]}', items: { type: 'object' } } }, required: ['lookups'] },
  },
  {
    name: 'motionrender_environment',
    description: 'Check that this machine can render: Node, FFmpeg and the browser. Run it first if a render fails; it says what is missing and how to fix it.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'motionrender_init',
    description: 'Start a project folder: by default a code-first video.tsx (a React video, the route for a video made for its subject), or with composition: true a starter composition.json and its JSON Schema. Both include the agent instructions and skills for Claude Code, Codex and Cursor. Fails if the folder is not empty unless force is true.',
    inputSchema: { type: 'object', properties: { dir: { type: 'string', description: 'Folder to create' }, force: { type: 'boolean' }, composition: { type: 'boolean', description: 'Start from a composition.json instead of a video.tsx' } }, required: ['dir'] },
  },
];

const problems = (error: z.ZodError) => error.issues.map(issue => `${issue.path.join('.') || 'script'}: ${issue.message}`);

export async function handleAgentTool(name: string, args: Record<string, any>): Promise<ToolResult | undefined> {
  switch (name) {
    case 'motionrender_schema': {
      if (args.list) return reply(sliceNames(compositionJsonSchema, 'type').join(', '));
      try { return reply(json(args.layer ? schemaSlice(compositionJsonSchema, 'type', String(args.layer)) : compositionJsonSchema)); } catch (error) { return reply((error as Error).message, true); }
    }

    case 'motionrender_make_video': {
      if (!args.file) throw new Error('file is required: the path to a video.tsx');
      const file = resolve(String(args.file));
      const render: MakeRender | undefined = args.render === 'draft' || args.render === 'final' ? args.render : undefined;
      const result = await makeVideo({ file, render, output: args.output });
      const content: ToolResult['content'] = [{ type: 'text', text: makeReport(result) }];
      if (result.review) { const sheet = await readFile(result.review.sheet); if (sheet.length <= 1_500_000) content.push({ type: 'image', data: sheet.toString('base64'), mimeType: 'image/png' }); }
      return { content, isError: !result.ok };
    }

    case 'motionrender_facts': {
      const list = Array.isArray(args.lookups) ? args.lookups.slice(0, 8) : [];
      if (!list.length) throw new Error('lookups is required: a list of wikipedia, country or exchange lookups');
      const lookups = [], skipped: string[] = [];
      for (const item of list) { const parsed = lookupSchema.safeParse(item); if (parsed.success) lookups.push(parsed.data); else skipped.push(`${JSON.stringify(item).slice(0, 100)}: ${problems(parsed.error).join('; ')}`); }
      const { facts, notes } = await gatherFacts(lookups);
      return reply(json({ facts, notes: [...skipped.map(line => `Skipped ${line}`), ...notes] }), !facts.length);
    }

    case 'motionrender_environment': {
      const lines: string[] = [], major = Number(process.versions.node.split('.')[0]);
      lines.push(`${major >= 22 ? 'ok     ' : 'MISSING'} Node ${process.versions.node}${major >= 22 ? '' : ' (22 or later is required)'}`);
      try { const { version, missing } = await checkFfmpeg(); lines.push(`ok      FFmpeg ${version}`); for (const [use, names] of Object.entries(missing)) lines.push(`MISSING FFmpeg encoders for ${use} output: ${names.join(', ')}`); } catch (error) { lines.push(`MISSING FFmpeg: ${(error as Error).message}`); }
      try { lines.push(`ok      Browser ${await describeBrowser()}`); } catch (error) { lines.push(`MISSING Browser: ${(error as Error).message} (install it with: npx motionrender browser install)`); }
      return reply(lines.join('\n'), lines.some(line => line.startsWith('MISSING')));
    }

    case 'motionrender_init': {
      const dir = resolve(String(args.dir || ''));
      if (!args.dir) throw new Error('dir is required');
      const composition = args.composition === true, files = await initProject(dir, { force: args.force === true, react: !composition });
      return reply(`Created ${dir} (${files.length} files). ${composition ? 'Start with composition.json.' : 'Write video.tsx so its layout is made for the content, then motionrender_make_video on it.'} Instructions for agents are in AGENTS.md and the skills are in .claude/skills and .agent/skills.`);
    }

    default:
      return undefined;
  }
}

/** Skills and schemas as MCP resources, for clients that read them: motionrender://skill/<name>, motionrender://schema/<kind>. */
export async function listResources(): Promise<{ uri: string; name: string; description: string; mimeType: string }[]> {
  const resources = [
    { uri: 'motionrender://schema/composition', name: 'Composition JSON Schema', description: 'Every field of a composition.json', mimeType: 'application/json' },
  ];
  if (!existsSync(skillsRoot)) return resources;
  for (const entry of await readdir(skillsRoot)) {
    const file = join(skillsRoot, entry, 'SKILL.md');
    if (!(await stat(file).catch(() => undefined))) continue;
    const head = (await readFile(file, 'utf8')).match(/^description:\s*(.+)$/m)?.[1]?.trim() ?? `The ${entry} skill`;
    resources.push({ uri: `motionrender://skill/${entry}`, name: `Skill: ${entry}`, description: head.slice(0, 300), mimeType: 'text/markdown' });
  }
  return resources;
}

export async function readResource(uri: string): Promise<{ uri: string; mimeType: string; text: string }> {
  if (uri === 'motionrender://schema/composition') return { uri, mimeType: 'application/json', text: json(compositionJsonSchema) };
  const skill = uri.match(/^motionrender:\/\/skill\/([a-z0-9-]+)$/)?.[1];
  if (!skill) throw new Error(`Unknown resource ${uri}`);
  const file = join(skillsRoot, skill, 'SKILL.md');
  if (!existsSync(file)) throw new Error(`Unknown resource ${uri}`);
  return { uri, mimeType: 'text/markdown', text: await readFile(file, 'utf8') };
}
