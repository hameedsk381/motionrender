#!/usr/bin/env node
// A fresh agent, a brief, and a verdict. For each brief this makes an empty project with the package installed the way a user would (npm install, then `mr setup .` so AGENTS.md
// and the skills are there), hands the brief to an agent, and then judges what it left behind with checks that do not depend on the agent's say-so: the size and length of
// out.mp4, sound, loudness, black or frozen stretches, the engine's own review of the agent's source, and the copy the brief demanded. Every `mr` command the agent ran is traced
// (MR_TRACE_FILE), so attempts, failures and the guides it read are measured, not guessed.
//
//   node scripts/agent-eval.mjs --package motionrender-0.12.5.tgz --runner claude                  every brief
//   node scripts/agent-eval.mjs --package motionrender@0.12.5 --runner claude --brief launch-15s   one brief, from the registry
//   node scripts/agent-eval.mjs --package ./x.tgz --runner "node my-agent.mjs {promptFile} {dir}"  any agent that can be started from a command
//   node scripts/agent-eval.mjs --package ./x.tgz --selftest                                      check the harness itself (a scripted agent that passes, one that does nothing)
//   node scripts/agent-eval.mjs --package ./x.tgz --brief launch-15s --prepare-only      make the folder and print where it is; run any agent there yourself
//   node scripts/agent-eval.mjs --package ./x.tgz --brief launch-15s --judge <folder>   judge a folder an agent worked in (set MR_TRACE_FILE=<folder>/.agent-trace.jsonl for its commands to be counted)
//   options: --offline (skip briefs that need the network), --out artifacts/agent-eval, --work-dir D:\\scratch, --keep, --max-minutes 25, --max-turns 60, --repeat 1, --via cli|mcp, --dry-run
//   node scripts/agent-eval.mjs --package ./x.tgz --runner codex --repeat 3     Codex (`codex exec`), each brief three times: a pass rate, not one roll of the dice
//   node scripts/agent-eval.mjs --package ./x.tgz --runner claude --via mcp     the agent is told to work through the MotionRender MCP tools instead of `mr`
//
// The claude runner starts `claude -p` in the sandbox with Bash, Read, Write, Edit, Glob and Grep allowed and nothing else. That is a temporary folder, not a jail: run the whole
// harness in a container or a throwaway machine when the agent should not be trusted with the rest of the disk.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { judge, renderReport, summariseTrace } from './agent-eval/lib.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const argv = process.argv.slice(2);
const option = name => { const at = argv.indexOf(name); return at < 0 ? undefined : argv[at + 1]; };
const flag = name => argv.includes(name);
const spec = option('--package') ?? option('--tarball');
const selftest = flag('--selftest'), dry = flag('--dry-run');
const runner = selftest ? 'selftest' : option('--runner');
const via = option('--via') ?? 'cli', repeat = Math.max(1, Number(option('--repeat') ?? 1));
if (via !== 'cli' && via !== 'mcp') { console.error('--via is cli or mcp'); process.exit(2); }
const prepareOnly = flag('--prepare-only'), judgeDir = option('--judge');   // for an agent the harness cannot start itself: prepare the folder, run the agent there by hand, then judge it
if (!spec || !(runner || prepareOnly || judgeDir)) { console.error('Usage: node scripts/agent-eval.mjs --package <file.tgz | motionrender@x.y.z> --runner <claude | "command with {dir} {promptFile}"> [--brief id,id] [--offline] [--selftest] [--prepare-only | --judge <folder>] [--keep] [--out dir] [--work-dir dir] [--max-minutes 25] [--max-turns 60] [--dry-run]'); process.exit(2); }

const catalogue = JSON.parse(readFileSync(join(here, 'agent-eval', 'briefs.json'), 'utf8'));
let briefs = selftest ? catalogue.selftest : catalogue.briefs;
const only = option('--brief')?.split(',');
if (only && only[0] !== 'all') briefs = briefs.filter(b => only.includes(b.id));
if (flag('--offline')) briefs = briefs.filter(b => !b.network);
if (briefs.length === 0) { console.error('No briefs selected.'); process.exit(2); }

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outRoot = resolve(option('--out') ?? join('artifacts', 'agent-eval', stamp));
const workRoot = join(option('--work-dir') ? resolve(option('--work-dir')) : tmpdir(), `mr-agent-eval-${stamp}`);   // made when the first brief is prepared, so a dry run leaves nothing behind
const maxMs = Number(option('--max-minutes') ?? 25) * 60_000;
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const sh = (command, args, options = {}) => spawnSync(command, args, { encoding: 'utf8', shell: process.platform === 'win32' && /\.cmd$|^claude$/.test(command), maxBuffer: 64 * 1024 * 1024, ...options });
const cliOf = dir => join(dir, 'node_modules', 'motionrender', 'dist', 'cli.js');
const mr = (dir, args, options = {}) => sh(process.execPath, [cliOf(dir), ...args], { cwd: dir, ...options });

function prepare(brief, attempt = 1) {
  const dir = join(workRoot, attempt > 1 ? `${brief.id}-${attempt}` : brief.id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: brief.id, private: true }));
  const packages = [spec.endsWith('.tgz') ? resolve(spec) : spec, 'esbuild', 'react', 'react-dom', ...(brief.extraPackages ?? [])];
  const install = sh(npm, ['install', '--no-audit', '--no-fund', ...packages], { cwd: dir });
  if (install.status !== 0) throw new Error(`npm install failed:\n${(install.stderr || install.stdout).slice(-500)}`);
  const setup = mr(dir, ['setup', '.']);
  if (setup.status !== 0) throw new Error(`mr setup failed:\n${(setup.stderr || setup.stdout).slice(-500)}`);
  return dir;
}

const promptFor = brief => [
  'You are working in an empty MotionRender project folder. AGENTS.md in this folder says how to make videos here; the `mr` command is in node_modules/.bin (run it as `npx mr ...` or `./node_modules/.bin/mr ...`).',
  ...(via === 'mcp' ? ['Work through the MotionRender MCP server (its motionrender_* tools: motionrender_make_video checks, builds and renders) rather than the `mr` command.'] : []),
  '', `Task: ${brief.prompt}`, '',
  'Save the finished video as out.mp4 in this folder. Work until out.mp4 exists and `mr make` on your source reports no errors, then stop and say in two sentences what you made. Do not ask me questions: decide and carry on.',
].join('\n');

function runAgent(brief, dir) {
  const prompt = promptFor(brief), promptFile = join(dir, '.agent-prompt.txt');
  writeFileSync(promptFile, prompt);
  const env = { ...process.env, MR_TRACE_FILE: join(dir, '.agent-trace.jsonl'), PATH: `${join(dir, 'node_modules', '.bin')}${delimiter}${process.env.PATH}`, MR_CLI: cliOf(dir), EVAL_BRIEF: brief.id };
  const started = Date.now(); let result, agent = {};
  if (runner === 'selftest') {
    result = sh(process.execPath, [join(here, 'agent-eval', 'selftest', `${brief.id.replace(/^selftest-/, '')}.mjs`)], { cwd: dir, env, timeout: maxMs });
  } else if (runner === 'claude') {
    const args = ['-p', prompt, '--output-format', 'json', '--allowedTools', 'Bash', 'Read', 'Write', 'Edit', 'Glob', 'Grep', ...(via === 'mcp' ? ['mcp__motionrender'] : []), '--permission-mode', 'acceptEdits', ...(via === 'mcp' ? ['--mcp-config', join(dir, '.mcp.json')] : []), ...(option('--max-turns') ? ['--max-turns', option('--max-turns')] : [])];
    result = sh('claude', args, { cwd: dir, env, timeout: maxMs });
    try { const json = JSON.parse(result.stdout); agent = { summary: json.result, turns: json.num_turns, costUsd: json.total_cost_usd }; } catch { agent = { summary: String(result.stdout).slice(-400) }; }
  } else if (runner === 'codex') {
    // `codex exec` reads the prompt from stdin (no shell quoting of a long prompt) and writes its last message to a file. It runs without approvals or a
    // sandbox, like the claude runner's Bash: the folder is temporary, not a jail.
    const last = join(dir, '.agent-last-message.txt');
    result = sh('codex', ['exec', '--skip-git-repo-check', '--dangerously-bypass-approvals-and-sandbox', '-C', dir, '-o', last, ...(option('--model') ? ['-m', option('--model')] : [])], { cwd: dir, env, timeout: maxMs, input: prompt, shell: process.platform === 'win32' });
    agent = { summary: existsSync(last) ? readFileSync(last, 'utf8') : String(result.stdout).slice(-400) };
  } else {
    const command = runner.replaceAll('{dir}', dir).replaceAll('{promptFile}', promptFile);
    result = sh(command, [], { cwd: dir, env, shell: true, timeout: maxMs });
    agent = { summary: String(result.stdout).slice(-400) };
  }
  return { agentSeconds: Math.round((Date.now() - started) / 100) / 10, timedOut: result?.error?.code === 'ETIMEDOUT', agent, exit: result?.status };
}

/** ffmpeg and ffprobe as the installed package finds them, so nothing has to be on the PATH. */
function tools(dir) {
  const code = "import('motionrender').then(async m => { await m.ensureFfmpeg(); console.log(JSON.stringify({ ffmpeg: m.ffmpegPath(), ffprobe: m.ffprobePath() })); })";
  const done = sh(process.execPath, ['-e', code], { cwd: dir });
  try { return JSON.parse(done.stdout.trim().split(/\r?\n/).pop()); } catch { return { ffmpeg: 'ffmpeg', ffprobe: 'ffprobe' }; }
}

function sources(dir) {
  const found = [];
  const walk = (folder, depth) => { for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (/^(node_modules|\.motionrender|\.git|\.agent|\.claude|\.cursor|\.codex)$/.test(entry.name) || entry.name.startsWith('.agent-')) continue;
    const full = join(folder, entry.name);
    if (entry.isDirectory()) { if (depth < 2) walk(full, depth + 1); } else if (/\.(tsx?|jsx?|json|md|txt)$/.test(entry.name) && !/^(package(-lock)?\.json|AGENTS\.md|CLAUDE\.md|\.mcp\.json)$/.test(entry.name)) found.push(full);
  } };
  walk(dir, 0);
  return found;
}

/** Every piece of text drawn on screen, lower-cased, read through the installed package's renderer; undefined when there is no built composition to read. */
function screenText(dir) {
  writeFileSync(join(dir, '.judge-screen.mjs'), readFileSync(join(here, 'agent-eval', 'screen-text.mjs'), 'utf8'));
  const done = sh(process.execPath, ['.judge-screen.mjs'], { cwd: dir, timeout: 600_000 });
  try { const value = JSON.parse(done.stdout.trim().split(/\r?\n/).pop()); return typeof value === 'string' ? value.toLowerCase() : undefined; } catch { return undefined; }
}

function measure(brief, dir) {
  const out = join(dir, 'out.mp4'), facts = { delivered: existsSync(out) && statSync(out).size > 1000, copyMissing: [] };
  if (!facts.delivered) return facts;
  const { ffmpeg, ffprobe } = tools(dir);
  try {
    const probe = JSON.parse(sh(ffprobe, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', out]).stdout);
    const video = probe.streams?.find(s => s.codec_type === 'video');
    facts.width = video?.width; facts.height = video?.height; facts.seconds = Number(probe.format?.duration ?? video?.duration ?? 0); facts.audio = Boolean(probe.streams?.some(s => s.codec_type === 'audio'));
  } catch { facts.delivered = false; return facts; }
  const scan = sh(ffmpeg, ['-nostats', '-i', out, '-vf', 'blackdetect=d=0.6:pix_th=0.12:pic_th=0.998,freezedetect=n=0.003:d=2.5', ...(facts.audio ? ['-af', 'ebur128'] : ['-an']), '-f', 'null', '-']).stderr ?? '';
  facts.blackSeconds = [...scan.matchAll(/black_duration:([\d.]+)/g)].reduce((sum, m) => sum + Number(m[1]), 0);
  const starts = [...scan.matchAll(/freeze_start: ([\d.]+)/g)].map(m => Number(m[1])), lengths = [...scan.matchAll(/freeze_duration: ([\d.]+)/g)].map(m => Number(m[1]));
  let frozen = lengths.reduce((sum, v) => sum + v, 0); if (starts.length > lengths.length) frozen += Math.max(0, facts.seconds - starts.at(-1));
  facts.frozenShare = facts.seconds > 0 ? frozen / facts.seconds : 0;
  const loud = /I:\s+(-?[\d.]+) LUFS/.exec(scan.slice(scan.lastIndexOf('Summary:')));
  if (loud) facts.loudness = Number(loud[1]);
  // The engine's own review of the agent's source.
  const candidates = ['video.tsx', 'explainer.json', 'composition.json', ...readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory() && !/^(node_modules|\.)/.test(e.name)).map(e => join(e.name, 'video.tsx'))];
  const source = candidates.find(file => existsSync(join(dir, file)));
  facts.review = null;
  if (source) {
    // MR_WRITE_COMPOSITION=1: a .tsx has no composition.json any more; the judge's screen-text reader wants the built composition, so it is written for this one run.
    const made = mr(dir, ['make', source, '--json', '--every', '30'], { timeout: 600_000, env: { ...process.env, MR_WRITE_COMPOSITION: '1' } });
    try {
      const json = JSON.parse(made.stdout.slice(made.stdout.indexOf('{')));
      facts.review = { errors: (json.review?.errors?.length ?? 0) + (json.problems?.length ?? 0), warnings: json.review?.warnings?.length ?? 0, problems: [...(json.problems ?? []), ...(json.review?.errors ?? []).map(e => e.message)] };
    } catch { facts.review = { errors: 1, warnings: 0, problems: [`mr make ${source} gave no readable result`] }; }
  }
  const text = sources(dir).map(file => readFileSync(file, 'utf8')).join('\n').toLowerCase();
  facts.copyMissing = (brief.must?.copy ?? []).filter(phrase => !text.includes(phrase.toLowerCase()));
  // The copy has to be seen, not only written: the text the renderer actually draws (every tenth frame, React layers included), compared without spaces
  // because kinetic headlines are drawn a word at a time. When the screen cannot be read, the source check above stands.
  if (brief.must?.copy?.length) {
    const screen = screenText(dir);
    if (screen !== undefined) { const flat = screen.replace(/\s+/g, ''); facts.copyOffScreen = brief.must.copy.filter(phrase => !flat.includes(phrase.toLowerCase().replace(/\s+/g, ''))); }
  }
  return facts;
}

console.log(`Package ${spec}, runner ${runner ?? (prepareOnly ? 'prepare only' : 'judge only')}, ${briefs.length} brief${briefs.length === 1 ? '' : 's'}: ${briefs.map(b => b.id).join(', ')}\nWorking in ${workRoot}, reporting to ${outRoot}`);
if (dry) { for (const brief of briefs) console.log(`\n--- ${brief.id}\n${promptFor(brief)}`); process.exit(0); }
mkdirSync(outRoot, { recursive: true });

const runs = [];
for (const brief of briefs) for (let attempt = 1; attempt <= (judgeDir || prepareOnly ? 1 : repeat); attempt++) {
  const runId = repeat > 1 && !judgeDir && !prepareOnly ? `${brief.id}#${attempt}` : brief.id;
  process.stdout.write(`\n${runId}: preparing… `);
  let record;
  try {
    const dir = judgeDir ? resolve(judgeDir) : prepare(brief, attempt);
    if (prepareOnly) { console.log(`ready.\n  folder: ${dir}\n  prompt: ${join(dir, '.agent-prompt.txt')}\n  trace:  set MR_TRACE_FILE=${join(dir, '.agent-trace.jsonl')} (and put ${join(dir, 'node_modules', '.bin')} first on the PATH)`); writeFileSync(join(dir, '.agent-prompt.txt'), promptFor(brief)); continue; }
    if (!judgeDir) process.stdout.write('running the agent… ');
    const ran = judgeDir ? { agentSeconds: undefined, agent: {} } : runAgent(brief, dir);
    process.stdout.write('judging… ');
    const trace = summariseTrace(existsSync(join(dir, '.agent-trace.jsonl')) ? readFileSync(join(dir, '.agent-trace.jsonl'), 'utf8') : '');
    // An agent that never ran is a setup problem (a wrong --runner, a missing login), not a failed attempt: it is reported apart and not scored.
    const neverRan = !judgeDir && runner !== 'selftest' && (trace.commands ?? 0) === 0 && !existsSync(join(dir, 'out.mp4')) && (ran.exit !== 0 || (ran.agentSeconds ?? 0) < 20);
    const said = ran.agent?.summary ? String(ran.agent.summary).trim().split(/\r?\n/).pop().slice(0, 160) : '';
    const verdict = neverRan
      ? { pass: false, score: 0, runnerError: true, checks: [{ id: 'runner', ok: false, detail: `the agent did not run: exit ${ran.exit ?? '?'} after ${ran.agentSeconds} s and no mr commands; check --runner and the agent's login${said ? ` (${said})` : ''}` }] }
      : judge(brief, measure(brief, dir));
    if (ran.agentSeconds === undefined && trace.spanSeconds !== undefined) ran.agentSeconds = trace.spanSeconds;   // judged by hand: the trace's span stands in for the agent's time
    record = { id: runId, brief: brief.id, ...ran, trace, verdict };
    const saved = join(outRoot, runId.replace('#', '-'));
    mkdirSync(saved, { recursive: true });
    for (const name of ['.agent-trace.jsonl', 'out.mp4']) if (existsSync(join(dir, name)) && (name !== 'out.mp4' || flag('--keep'))) copyFileSync(join(dir, name), join(saved, name.replace(/^\./, '')));
  } catch (error) {
    record = { id: runId, brief: brief.id, trace: {}, verdict: { pass: false, score: 0, checks: [{ id: 'setup', ok: false, detail: String(error.message).split('\n')[0] }] } };
  }
  runs.push(record);
  console.log(`${record.verdict.runnerError ? 'RUNNER ERROR' : record.verdict.pass ? 'PASS' : 'FAIL'} ${record.verdict.score}%${record.verdict.checks.filter(c => !c.ok).map(c => `\n    FAIL ${c.id}: ${c.detail}`).join('')}`);
}
const meta = { package: spec, runner: runner ?? (prepareOnly ? 'prepare only' : 'judged by hand'), via, repeat, at: Date.now() };
writeFileSync(join(outRoot, 'report.json'), JSON.stringify({ meta, runs }, null, 2));
writeFileSync(join(outRoot, 'report.md'), renderReport(runs, meta));
console.log(`\nReport: ${join(outRoot, 'report.md')}`);
if (prepareOnly) process.exit(0);
if (!flag('--keep') && !judgeDir) rmSync(workRoot, { recursive: true, force: true }); else if (!judgeDir) console.log(`Kept ${workRoot}`);
process.exit(selftest ? (runs.find(r => r.id === 'selftest-starter')?.verdict.pass && !runs.find(r => r.id === 'selftest-nothing')?.verdict.pass ? 0 : 1) : runs.some(r => r.verdict.runnerError) ? 3 : runs.every(r => r.verdict.pass) ? 0 : 1);
