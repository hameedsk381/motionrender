// MCP tools for the CLI commands an agent otherwise has to shell out for: the guides, designed palettes, the faceless reel route, a spoken line
// and stock footage. Each runs the same `mr` command in a child process (the commands print to stdout, which MCP needs for its own messages),
// so an agent on MCP and one on the command line get the same behaviour and the same words.
import { spawn } from 'node:child_process';

type ToolResult = { content: { type: 'text'; text: string }[]; isError: boolean };

export const CLI_TOOLS = [
  {
    name: 'motionrender_comments',
    description: 'What a person asked to have changed in a video.tsx, each pinned to a moment and a spot on the picture (they leave them in the mr dev preview). Lists the open ones with the frame, the position and what was there. After making a change, call it again with done and note to close that comment. motionrender_make_video lists the open ones too.',
    inputSchema: { type: 'object', properties: {
      file: { type: 'string', description: 'The video.tsx' },
      done: { type: 'integer', description: 'The number of a comment that has been dealt with' },
      note: { type: 'string', description: 'With done: what was changed, in a sentence the person will read' },
      all: { type: 'boolean', description: 'List the finished ones as well' },
    }, required: ['file'] },
  },
  {
    name: 'motionrender_guide',
    description: 'Reads one of the house guides. Without a name it lists them. "floor" is what every video is held to; others: design, layout, motion, narration, pictures, reel, libraries. Read the relevant one before writing a video.',
    inputSchema: { type: 'object', properties: { name: { type: 'string', description: 'Guide name, e.g. film (how to make one that is not a template), floor, design, layout, motion, reel. Omit to list them.' } } },
  },
  {
    name: 'motionrender_palette',
    description: 'A designed colour palette: every token (ground, surfaces, text, accent and their contrast) for a named palette, or one derived from brand colours. Without arguments it lists the named palettes. Use p.* tokens instead of inventing colours.',
    inputSchema: { type: 'object', properties: {
      name: { type: 'string', description: 'A named palette, e.g. obsidian-ember. Omit with brand to derive one.' },
      brand: { type: 'string', description: 'Brand colour, e.g. "#2f5bff"' },
      accent: { type: 'string', description: 'Accent colour (optional, with brand)' },
      mode: { type: 'string', enum: ['dark', 'light'], description: 'Ground (with brand; default dark)' },
      harmony: { type: 'string', enum: ['complement', 'analogous', 'split'], description: 'How the accent is chosen when not given (with brand)' },
    } },
  },
  {
    name: 'motionrender_reel',
    description: 'The faceless voiced short route (any language, e.g. Telugu; pictures or a 3D template): "init" starts a folder with reel.json, "voice" records the narration, "build" makes the video (draft or final). Read motionrender_guide reel first.',
    inputSchema: { type: 'object', properties: {
      action: { type: 'string', enum: ['init', 'voice', 'build'] },
      dir: { type: 'string', description: 'The reel folder' },
      voice: { type: 'string', description: 'init: the voice, e.g. te-IN-ShrutiNeural' },
      format: { type: 'string', enum: ['vertical', 'landscape'], description: 'init: the frame' },
      template: { type: 'string', enum: ['pictures', '3d'], description: 'init: pictures (default) or a 3D explainer' },
      render: { type: 'string', enum: ['draft', 'final'], description: 'build: a quick draft or the final video' },
    }, required: ['action', 'dir'] },
  },
  {
    name: 'motionrender_voice',
    description: 'Speaks one line with a free Edge voice (needs internet, no key), or a voice that runs on this computer, and writes it as a WAV with word timings, for a voiceover or captions.',
    inputSchema: { type: 'object', properties: {
      text: { type: 'string', description: 'What is said' },
      voice: { type: 'string', description: 'e.g. en-US-AriaNeural, te-IN-ShrutiNeural. On this computer, with no internet after the first use: voca-te, voca-hi (a woman; add -neutral -happy -sad -anger -fear -surprise -disgust for a style), and tiny-te-male, tiny-ta-female … (as bn gu hi kn ml mr or pa ta te)' },
      rate: { type: 'number', description: 'Speed change in percent, e.g. -10 or 10' },
      output: { type: 'string', description: 'The WAV to write (default assets/line.wav)' },
      dir: { type: 'string', description: 'Project folder (default the current folder)' },
      fps: { type: 'number', description: 'Frame rate for the timings (default 30)' },
    }, required: ['text'] },
  },
  {
    name: 'motionrender_stock',
    description: 'Finds and saves a free stock photo or clip from Pixabay under assets/ (needs PIXABAY_API_KEY, a free key).',
    inputSchema: { type: 'object', properties: {
      query: { type: 'string', description: 'What you want, e.g. "server racks blue light"' },
      kind: { type: 'string', enum: ['photo', 'video'] },
      aspect: { type: 'string', enum: ['9:16', '1:1', '4:5', '16:9'] },
      dir: { type: 'string', description: 'Project folder (default the current folder)' },
    }, required: ['query'] },
  },
];

/** The `mr` argument list a tool call stands for. */
export function cliArgs(name: string, args: Record<string, any>): string[] | undefined {
  const opt = (flag: string, value: unknown) => value === undefined || value === null || value === '' ? [] : [flag, String(value)];
  switch (name) {
    case 'motionrender_comments':
      if (!args.file) throw new Error('file is required');
      return ['comments', String(args.file), ...opt('--done', args.done), ...opt('--note', args.note), ...(args.all ? ['--all'] : [])];
    case 'motionrender_guide': return ['guide', ...(args.name ? [String(args.name)] : [])];
    case 'motionrender_palette': return ['palette', ...(args.name ? [String(args.name)] : []), ...opt('--brand', args.brand), ...opt('--accent', args.accent), ...opt('--mode', args.mode), ...opt('--harmony', args.harmony)];
    case 'motionrender_reel': {
      if (!['init', 'voice', 'build'].includes(args.action)) throw new Error('action must be init, voice or build');
      if (!args.dir) throw new Error('dir is required');
      return ['reel', args.action, String(args.dir), ...(args.action === 'init' ? [...opt('--voice', args.voice), ...opt('--format', args.format), ...opt('--template', args.template)] : []),
        ...(args.action === 'build' && (args.render === 'draft' || args.render === 'final') ? [`--${args.render}`] : [])];
    }
    case 'motionrender_voice':
      if (!args.text) throw new Error('text is required');
      return ['voice', String(args.text), ...opt('--voice', args.voice), ...opt('--rate', args.rate), ...opt('--output', args.output), ...opt('--dir', args.dir), ...opt('--fps', args.fps)];
    case 'motionrender_stock':
      if (!args.query) throw new Error('query is required');
      return ['stock', String(args.query), ...opt('--kind', args.kind), ...opt('--aspect', args.aspect), ...opt('--dir', args.dir)];
    default: return undefined;
  }
}

/** Runs this same CLI (compiled or under tsx: execArgv carries the loader) with the given arguments and collects what it prints. */
function runCli(argv: string[], timeoutMs: number): Promise<{ code: number | null; out: string }> {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [...process.execArgv, process.argv[1]!, ...argv], { stdio: ['ignore', 'pipe', 'pipe'], env: process.env });
    let out = ''; const take = (d: Buffer) => { out += d.toString(); };
    child.stdout.on('data', take); child.stderr.on('data', take);
    const timer = setTimeout(() => { child.kill(); out += `\nStopped after ${Math.round(timeoutMs / 1000)} s.`; }, timeoutMs);
    child.on('error', error => { clearTimeout(timer); fail(error); });
    child.on('close', code => { clearTimeout(timer); done({ code, out }); });
  });
}

export async function handleCliTool(name: string, args: Record<string, any>): Promise<ToolResult | undefined> {
  const argv = cliArgs(name, args);
  if (!argv) return undefined;
  const long = name === 'motionrender_reel' && args.action !== 'init';
  const { code, out } = await runCli(argv, long ? 30 * 60_000 : 5 * 60_000);
  const text = out.trim() || (code === 0 ? 'Done.' : `mr ${argv[0]} failed with exit code ${code}`);
  return { content: [{ type: 'text', text }], isError: code !== 0 };
}
