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
//   options: --offline (skip briefs that need the network), --out artifacts/agent-eval, --work-dir D:\\scratch, --keep, --max-minutes 25, --max-turns 60, --dry-run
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

function prepare(brief) {
  const dir = join(workRoot, brief.id);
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
    const args = ['-p', prompt, '--output-format', 'json', '--allowedTools', 'Bash', 'Read', 'Write', 'Edit', 'Glob', 'Grep', '--permission-mode', 'acceptEdits', ...(option('--max-turns') ? ['--max-turns', option('--max-turns')] : [])];
    result = sh('claude', args, { cwd: dir, env, timeout: maxMs });
    try { const json = JSON.parse(result.stdout); agent = { summary: json.result, turns: json.num_turns, costUsd: json.total_cost_usd }; } catch { agent = { summary: String(result.stdout).slice(-400) }; }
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
    const made = mr(dir, ['make', source, '--json', '--every', '30'], { timeout: 600_000 });
    try {
      const json = JSON.parse(made.stdout.slice(made.stdout.indexOf('{')));
      facts.review = { errors: (json.review?.errors?.length ?? 0) + (json.problems?.length ?? 0), warnings: json.review?.warnings?.length ?? 0, problems: [...(json.problems ?? []), ...(json.review?.errors ?? []).map(e => e.message)] };
    } catch { facts.review = { errors: 1, warnings: 0, problems: [`mr make ${source} gave no readable result`] }; }
  }
  const text = sources(dir).map(file => readFileSync(file, 'utf8')).join('\n').toLowerCase();
  facts.copyMissing = (brief.must?.copy ?? []).filter(phrase => !text.includes(phrase.toLowerCase()));
  return facts;
}

console.log(`Package ${spec}, runner ${runner ?? (prepareOnly ? 'prepare only' : 'judge only')}, ${briefs.length} brief${briefs.length === 1 ? '' : 's'}: ${briefs.map(b => b.id).join(', ')}\nWorking in ${workRoot}, reporting to ${outRoot}`);
if (dry) { for (const brief of briefs) console.log(`\n--- ${brief.id}\n${promptFor(brief)}`); process.exit(0); }
mkdirSync(outRoot, { recursive: true });

const runs = [];
for (const brief of briefs) {
  process.stdout.write(`\n${brief.id}: preparing… `);
  let record;
  try {
    const dir = judgeDir ? resolve(judgeDir) : prepare(brief);
    if (prepareOnly) { console.log(`ready.\n  folder: ${dir}\n  prompt: ${join(dir, '.agent-prompt.txt')}\n  trace:  set MR_TRACE_FILE=${join(dir, '.agent-trace.jsonl')} (and put ${join(dir, 'node_modules', '.bin')} first on the PATH)`); writeFileSync(join(dir, '.agent-prompt.txt'), promptFor(brief)); continue; }
    if (!judgeDir) process.stdout.write('running the agent… ');
    const ran = judgeDir ? { agentSeconds: undefined, agent: {} } : runAgent(brief, dir);
    process.stdout.write('judging… ');
    const trace = summariseTrace(existsSync(join(dir, '.agent-trace.jsonl')) ? readFileSync(join(dir, '.agent-trace.jsonl'), 'utf8') : '');
    const verdict = judge(brief, measure(brief, dir));
    if (ran.agentSeconds === undefined && trace.spanSeconds !== undefined) ran.agentSeconds = trace.spanSeconds;   // judged by hand: the trace's span stands in for the agent's time
    record = { id: brief.id, ...ran, trace, verdict };
    mkdirSync(join(outRoot, brief.id), { recursive: true });
    for (const name of ['.agent-trace.jsonl', 'out.mp4']) if (existsSync(join(dir, name)) && (name !== 'out.mp4' || flag('--keep'))) copyFileSync(join(dir, name), join(outRoot, brief.id, name.replace(/^\./, '')));
  } catch (error) {
    record = { id: brief.id, trace: {}, verdict: { pass: false, score: 0, checks: [{ id: 'setup', ok: false, detail: String(error.message).split('\n')[0] }] } };
  }
  runs.push(record);
  console.log(`${record.verdict.pass ? 'PASS' : 'FAIL'} ${record.verdict.score}%${record.verdict.checks.filter(c => !c.ok).map(c => `\n    FAIL ${c.id}: ${c.detail}`).join('')}`);
}
const meta = { package: spec, runner: runner ?? (prepareOnly ? 'prepare only' : 'judged by hand'), at: Date.now() };
writeFileSync(join(outRoot, 'report.json'), JSON.stringify({ meta, runs }, null, 2));
writeFileSync(join(outRoot, 'report.md'), renderReport(runs, meta));
console.log(`\nReport: ${join(outRoot, 'report.md')}`);
if (prepareOnly) process.exit(0);
if (!flag('--keep') && !judgeDir) rmSync(workRoot, { recursive: true, force: true }); else if (!judgeDir) console.log(`Kept ${workRoot}`);
process.exit(selftest ? (runs.find(r => r.id === 'selftest-starter')?.verdict.pass && !runs.find(r => r.id === 'selftest-nothing')?.verdict.pass ? 0 : 1) : runs.every(r => r.verdict.pass) ? 0 : 1);
