// Command-line options per command. Every option a command accepts is listed here, so a typo (--crff 18) or an option from another
// command fails with a suggestion instead of being silently ignored, and a value option without its value fails too.
// `--name=value` is accepted as well as `--name value`.
type Spec = { values?: string[]; flags?: string[]; positionals?: number };
const variables = ['--var', '--vars'];
const renderValues = ['--output', '--format', '--codec', '--frames', '--crf', '--bitrate', '--audio-bitrate', '--scale', '--supersample', '--loudness', '--concurrency', '--preset', '--workers', '--chunk-size', '--token', '--batch', '--aspect'];
export const commandSpecs: Record<string, Spec> = {
  init: { values: ['--theme', '--aspect'], flags: ['--force', '--no-skill', '--react', '--composition', '--blocks'], positionals: 1 },
  schema: { values: ['--output', '--kind', '--layer'], flags: ['--explainer', '--list'] },
  soundtrack: { values: ['--audio', '--output'], positionals: 1 },
  doctor: {},
  cache: { values: ['--older-than'], positionals: 1 },
  browser: { positionals: 1 },
  blocks: { flags: ['--json'] },
  build: { values: ['--output'], positionals: 1 },
  agent: { values: ['--brief', '--duration', '--fps', '--provider', '--model', '--format', '--url', '--aspect'], flags: ['--reel', '--landscape', '--render', '--no-render', '--no-plan', '--no-direction'], positionals: 2 },
  track: { values: ['--fps', '--output'], positionals: 1 },
  convert: { flags: ['--force'], positionals: 1 },
  comments: { values: ['--done', '--note', '--reopen'], flags: ['--all', '--json'], positionals: 1 },
  polish: { values: ['--rounds', '--brief', '--provider', '--model', '--base-url', '--every'], flags: ['--no-look', '--json'], positionals: 1 },
  thumbnail: { values: ['--frame', '--title', '--width', '--output', ...variables], flags: ['--allow-code', '--gpu'], positionals: 1 },
  add: { values: ['--set', '--at', '--frames', '--track', '--scene', '--id', '--aspect', '--theme', '--name', '--index'], positionals: 2 },
  theme: { flags: ['--json'], positionals: 2 },
  figma: { values: ['--token', '--out', '--output-comp', '--fps', '--duration'], positionals: 1 },
  'launch-reel': { values: ['--name', '--brand', '--style', '--aspect', '--engine', '--duration', '--provider', '--model', '--voice', '--tagline', '--cta', '--shot', '--out', '--output-dir'], flags: ['--no-voice', '--draft', '--final', '--render'], positionals: 1 },
  worker: { values: ['--port', '--host', '--token', '--concurrency'] },
  mcp: { values: ['--config'] },
  setup: { flags: ['--force', '--no-skills', '--local'], positionals: 1 },
  facts: { values: ['--lookups'], flags: ['--json'], positionals: 3 },
  serve: {},
  'job-worker': {},
  dev: { values: ['--port', '--allow-host', '--aspect', ...variables], flags: ['--allow-code'], positionals: 1 },
  validate: { values: ['--aspect', ...variables], flags: ['--allow-code'], positionals: 1 },
  inspect: { values: ['--aspect', ...variables], positionals: 1 },
  captions: { values: ['--output', ...variables], positionals: 1 },
  script: { values: ['--output', '--set'], flags: ['--json'], positionals: 1 },
  production: { values: ['--output'], flags: ['--json'], positionals: 2 },
  plan: { values: ['--output', '--edits', '--provider', '--model', '--base-url', '--duration', '--format', '--fps', '--audience', '--goal', '--max-attempts', '--beat', '--channel', '--avoid'], flags: ['--draft', '--final', '--no-final-approval', '--constrained', '--react'], positionals: 3 },
  make: { values: ['--output', '--sheet', '--voice', '--every', '--safe-zone'], flags: ['--draft', '--final', '--no-voice', '--react', '--no-react', '--allow-code', '--json', '--gpu'], positionals: 1 },
  character: { values: ['--name', '--dir', '--gap'], flags: ['--json'], positionals: 1 },
  voice: { values: ['--voice', '--rate', '--output', '--dir', '--fps'], flags: ['--json'], positionals: 1 },
  guide: { values: [], flags: ['--json'], positionals: 1 },
  palette: { values: ['--brand', '--accent', '--mode', '--harmony'], flags: ['--json'], positionals: 1 },
  reel: { values: ['--voice', '--format', '--template', '--every', '--output', '--sheet', '--safe-zone'], flags: ['--force', '--draft', '--final', '--json'], positionals: 2 },
  stock: { values: ['--kind', '--aspect', '--dir'], flags: ['--json'], positionals: 1 },
  explainer: { values: ['--output', '--voice', '--provider', '--model', '--base-url', '--scenes', '--language', '--media'], flags: ['--no-voice', '--images', '--stock', '--research', '--json'], positionals: 2 },   // removed in 0.15: still known, so it can say what replaced it
  still: { values: ['--frame', '--output', '--aspect', ...variables], flags: ['--transparent', '--allow-code', '--gpu'], positionals: 1 },
  review: { values: ['--safe-zone', '--motion', '--clips-dir', '--output', '--every', '--sheet-frames', '--frames', '--aspect', '--target', ...variables], flags: ['--json', '--allow-code', '--show-safe-zones', '--gpu'], positionals: 1 },
  render: { values: ['--frame-cache', '--cache-namespace', ...renderValues, ...variables], flags: ['--transparent', '--no-motion-blur', '--allow-code', '--gpu', '--no-reuse'], positionals: 1 },
  ai: { values: ['--public-port', '--host', '--allow-host', '--instruction', '--prompt', '--provider', '--model', '--base-url', '--brief', '--kind', '--aspect', '--duration', '--fps', '--out', '--voice', '--language', '--lang', '--size', '--composition', '--id', '--start', '--output', '--template', '--typography', '--motion-pacing', '--pacing', '--audio-mood', '--mood', '--voice-tone', '--cta', '--out-dir', '--fields', '--max-attempts', '--tail', '--asset', '--source', '--content', '--transcript', '--transcriber', '--corrected-text', '--require-copy', '--limit', '--port', '--crf', '--bitrate', '--audio-bitrate', '--scale', '--loudness', '--concurrency', '--preset', '--codec', '--format', '--max-silence', '--width', '--height', '--count', '--min', '--max'],
    flags: ['--force', '--dry-run', '--json', '--review', '--strict', '--full', '--blocks', '--narration', '--render', '--schema', '--no-captions', '--no-plan', '--no-react', '--transparent', '--no-motion-blur', '--sfx', '--keep-fillers', '--no-cut', '--research', '--no-research', '--local-transcription'], positionals: 3 },
};
// Edit distance, for "did you mean".
const distance = (a: string, b: string) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[]); for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i]![j] = Math.min(d[i-1]![j]! + 1, d[i]![j-1]! + 1, d[i-1]![j-1]! + (a[i-1] === b[j-1] ? 0 : 1)); return d[a.length]![b.length]!; };
export const wantsHelp = (argv: string[]) => argv.includes('--help') || argv.includes('-h') || argv[0] === 'help';
/** Reuse the global command synopsis and the validator's option list for command-specific help. */
export function commandHelp(argv: string[], usage: string): string {
  const name = argv[0] === 'help' ? argv[1] : argv.find(arg => arg !== '--help' && arg !== '-h');
  if (!name || !Object.hasOwn(commandSpecs, name)) return usage;
  const spec = commandSpecs[name]!;
  const synopsis = [...usage.matchAll(/^  mr (\S+).*$(?:\n^    \S.*$)*/gm)]
    .filter(match => match[1] === name).map(match => match[0]).join('\n');
  const renderOptions = name === 'render' ? /^Render options:\n[\s\S]*?(?=\nOptions also take)/m.exec(usage)?.[0] : undefined;
  const described = new Set(`${synopsis}\n${renderOptions ?? ''}`.match(/--[a-z-]+/g));
  const options = [...(spec.values ?? []).filter(flag => !described.has(flag)).map(flag => `${flag} <value>`),
    ...(spec.flags ?? []).filter(flag => !described.has(flag))];
  return [
    `Usage:\n${synopsis || `  mr ${name}`}`,
    renderOptions,
    options.length ? `Other options:\n  ${options.join('\n  ')}` : undefined,
  ].filter(Boolean).join('\n\n');
}
export const wantsVersion = (argv: string[]) => argv.includes('--version') || argv.includes('-v') || argv[0] === 'version';
// Splits --name=value, then checks the command's options. Returns the argument list the rest of the CLI reads.
export function checkArgs(argv: string[]): string[] { const args = argv.flatMap(arg => /^--[a-z-]+=/.test(arg) ? [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)] : [arg]);
  const [command] = args; if (command === undefined) return args; const spec = commandSpecs[command];
  if (!spec) { const near = Object.keys(commandSpecs).sort((a, b) => distance(command, a) - distance(command, b))[0]!; throw new Error(`Unknown command "${command}"${distance(command, near) <= 3 ? `; did you mean "ove ${near}"?` : ''}`); }
  const values = spec.values ?? [], flags = spec.flags ?? [], known = [...values, ...flags]; let positionals = 0;
  for (let i = 1; i < args.length; i++) { const arg = args[i]!;
    if (arg.startsWith('--')) { if (values.includes(arg)) { const value = args[i+1]; if (value === undefined || (value.startsWith('--') && !/^--?\d/.test(value))) throw new Error(`${arg} needs a value`); i++; continue; }
      if (flags.includes(arg)) continue; const near = [...known].sort((a, b) => distance(arg, a) - distance(arg, b))[0];
      throw new Error(`ove ${command} does not take ${arg}${near && distance(arg, near) <= 3 ? `; did you mean ${near}?` : known.length ? ` (it takes ${known.join(', ')})` : ' (it takes no options)'}`); }
    if (++positionals > (spec.positionals ?? 0)) throw new Error(`Unexpected argument "${arg}" for ove ${command}`); }
  return args; }
