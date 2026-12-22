#!/usr/bin/env node
try { process.loadEnvFile?.(); } catch { /* .env is optional */ }
import { explainerJsonSchema } from '@ove/schema'; import { readFile, writeFile } from 'node:fs/promises'; import { existsSync, appendFileSync } from 'node:fs'; import { resolve, dirname, join } from 'node:path'; import { prepareComposition, reviewComposition, measureMedia, captionTrack, formatCaptions, compositionJsonSchema, variablesSchema, resolveVariables, interpolate, describeError, outputFormats, renderMedia, renderStill, defaultConcurrency, x264Presets, defaultPreset, checkFfmpeg, describeBrowser, ffprobePath, renderDistributed, httpWorker, cacheUsage, cleanCache, ensureChromium, adaptCompositionAspect, importFigmaTokens, importFigmaFrame, fetchFigmaFile, type Composition, type OutputFormat, type X264Preset } from '@ove/core'; import { initProject } from './init'; import { checkArgs, commandHelp, wantsHelp, wantsVersion } from './args'; import { startDevServer } from './dev'; import { startWorker } from './worker'; import { spawnSync } from 'node:child_process';
const launchReelUsage = `mr launch-reel <url|image.png> [--name "Name"] [--brand "#38bdf8"]
    [--style keynote|terminal|editorial|blueprint|neon|bento] [--engine react|json] [--aspect 9:16|16:9|1:1]
    [--tagline "Verified description"] [--cta "Your call to action"] [--shot screenshot.png] [--output-dir project]
    [--voice voice-name|--no-voice] [--draft|--final|--render] [--out video.mp4]`;

const usage = `MotionRender: JSON-first, frame-deterministic motion graphics video engine.

Usage:
  motionrender <command> [options] (aliases: mr, ove)

Commands:
  mr voice "<what is said>" [--voice en-US-AriaNeural] [--rate 0] [--dir .]   a spoken line for a code-first video: audio plus word timings in assets/ (free, needs internet)
  mr reel init <dir> [--voice te-IN-ShrutiNeural] | voice <dir> | build <dir> [--draft|--final]   a faceless short: reel.json is the script, a picture or clip per spoken line, word-timed pop captions
  mr palette [name | --brand "#hex" --accent "#hex" --mode dark|light]   designed colour: presets, or a full palette (ground, surfaces, text, accent, ramps) from your colours
  mr guide [floor|layout|pictures|narration|motion|libraries|design|reel]   the craft guides: what every video is held to, and how to lay one out, picture it, narrate it, move it, and use npm libraries in it
  mr stock "<what you want>" [--kind photo|video] [--aspect 9:16] [--dir .]   a real photo or clip saved to assets/ with its credit (needs PIXABAY_API_KEY)
  mr init <dir> [--force] [--no-skill]   a code-first video.tsx project
  mr init <dir> --blocks [--theme ink] [--aspect 9:16]   a video made of blocks: props.json lists them (mr add <block> <dir> puts one in)
  mr schema [--explainer] [--output composition.schema.json]   the JSON Schema of a composition, or of an explainer script
  mr schema --layer text | --explainer --kind stat           one layer type or scene kind only (a few KB, not the whole schema); --list names them
  mr doctor                      check Node, FFmpeg encoders and the browser
  mr cache size|clean [--older-than 30d]   show or free the cache of decoded video, media measurements and sound effects
  mr browser install             download Playwright's Chromium for rendering
  mr thumbnail <composition.json> [--frame n] [--title "text"] [--width 1280] [--output thumbnail.png] [variables]   a cover image, with an optional title over it
  mr build <video.ts|video.js> [--output composition.json]   run a video written as code (motionrender/builder) and write its composition JSON
  mr track <matte> [--fps 30] [--output track.json]   follow the speaker through a matte video (for fx-tracked-label)
  mr blocks [--json]             list the ready-made scenes and overlays and the themes
  mr add <block> [folder | video.tsx] [--force]   copy a block (React source) into your project's blocks/ folder, and print how to use it
  mr add <block> <composition.json> [--set name=value] [--at frame] [--scene id]   copy a block into a video (the JSON blocks) (creates the file if it is new: --aspect 9:16 --theme neon)
  mr theme [id] [composition.json]   list themes, or switch a composition to one
  ${launchReelUsage}
    Prepare an editable 15-second reel from a website or screenshot. Review the copy and capture before publishing.
  mr serve                       the studio for many people (sign-in, Postgres, Redis); settings come from the environment, see docs/hosting.md
  mr job-worker                  runs queued jobs for mr serve (JOB_LANE=render|ai)
  mr worker [--port 4400] [--host 127.0.0.1] [--token T] [--concurrency n]   render chunks for other machines
  mr mcp [--config claude-code|codex|cursor|claude-desktop|all]   start the Model Context Protocol (MCP) server for Claude, Cursor, Codex & AI agents, or print the config to add it
  mr facts wikipedia <topic> | country <names> <indicator> | exchange <base> <quotes> [--json]   real, sourced facts for a script (Wikipedia, World Bank, exchange rates); no key
  mr setup [dir] [--force] [--no-skills] [--local]   make a folder ready for agents (--local: the MCP config runs the installed mr, for an image or machine that has it): AGENTS.md, CLAUDE.md, MCP config for Claude Code, Codex and Cursor, and the skills
  mr dev <composition.json> [--port 3000] [--allow-host name] [variables]
  mr validate <composition.json> [--allow-code] [variables]
    Validates the composition without executing code layers. Accepts --allow-code for command compatibility.
  mr inspect <composition.json> [variables]          scenes, timing and measured media
  mr captions <composition.json> [--output captions.srt|.vtt] [variables]   export the captions as a subtitle file
  mr script <composition.json> [--output script.md|script.json] [--json]   print the script, its figures and their sources
  mr script <composition.json> --set script.json   replace the script in a video (validated against its sources)
  mr production validate <production.json> [--json]   check a production manifest: cast, references, shots and script links
  mr production compile <production.json> [--output composition.json]   compile the shot list into a renderable composition
  mr make <video.tsx|video.md|explainer.json|composition.json> [--draft|--final] [--no-voice] [--output file.mp4] [--json]   check, build, review and render in one go
  mr explainer write "<what to explain>" [--scenes N] [--language L]   the AI writes the explainer script
  mr explainer kinds [--json] | looks [--json] | example [--output explainer.json]   what each scene kind shows, with a valid example (no AI needed to write a script)
  mr explainer validate|compile <explainer.json> [--output composition.json] [--no-voice] [--voice <name>]   an explainer script (scenes + spoken lines) into a video
  mr still <composition.json> [--frame 0] [--output still.png] [--transparent] [variables]
  mr review <composition.json> [--output review.png] [--target social|web] [--safe-zone social|strict] [--every 15] [--motion video.motion.json] [--sheet-frames 20] [--json] [variables]   contact sheet and design checks
  mr plan direct "brief" --react [--format 9:16] [--output explainer.json]
  mr review <composition.json> --clips-dir checkpoints [--allow-code]
  mr soundtrack video.mp4 --audio revised.wav --output revised.mp4
  mr render <composition.json> [--output output.mp4] [render options] [variables]
  mr polish <video.tsx> [--rounds 3] [--brief "..."] [--no-look] [--provider p]   build, review, look at the frames, re-edit until clean (needs a model: an edit model and one that reads images)
  mr convert composition.json [--force]   turn an old composition.json into video.tsx + props.json beside it (composition.json is no longer rendered)
  mr render <composition.json|video.tsx> --batch rows.json --output "out/{{name}}.mp4" [render options]   (a video.tsx: rows are props; --var name=value sets one props value for any command)
  mr ai doctor | compose | narrate | transcribe | image | batch | studio   AI-assisted authoring; run "mr ai" for details

Render options:
  --format mp4|webm|mov|gif|png   default: from the --output extension, then export.format (png writes a folder of frames)
  --codec h264|h265               mp4 only
  --transparent                   keep the background transparent (webm, mov, png)
  --frames 30-89                  render only these frames (inclusive)
  --crf 18 | --bitrate 8M         video quality: constant quality (lower = better) or a data rate; --audio-bitrate 256k
  --scale 0.5                     render smaller for a quick draft
  --supersample 2                 draw each frame 2x (or 3x) larger and scale it down: smoother edges and small type, slower
  --loudness -14                  make the sound this loud overall (LUFS), with peaks limited
  --no-motion-blur                skip the composition's motion blur, for a quicker draft
  --concurrency n --preset veryfast
  --workers URL,URL [--chunk-size 60] [--token T]   split the render across worker processes (mp4, webm, mov)
  --allow-code                    run JavaScript layers from a trusted composition
Variables: --var name=value (repeatable) and/or --vars values.json; --var wins.
Options also take the form --name=value. Run "mr <command> --help" for command-specific usage.`;
// Options are checked against each command's list first (args.ts), so typos fail instead of being ignored.
if (wantsHelp(process.argv.slice(2))) {
  const args = process.argv.slice(2);
  const name = args[0] === 'help' ? args[1] : args.find(arg => arg !== '--help' && arg !== '-h');
  console.log(name === 'ai' ? (await import('./ai')).aiUsage : commandHelp(args, usage));
  process.exit(0);
}
if (wantsVersion(process.argv.slice(2))) {
  let version = '0.2.7';
  try {
    const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
    version = pkg.version || version;
  } catch {
    try {
      const pkg = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
      version = pkg.version || version;
    } catch {}
  }
  console.log(`motionrender ${version}`);
  process.exit(0);
}
let argv: string[]; try { argv=checkArgs(process.argv.slice(2)); } catch (error) { console.error(`${(error as Error).message}\nRun "mr --help" for options.`); process.exit(1); }
// An opt-in trace for agent evaluations (scripts/agent-eval.mjs): with MR_TRACE_FILE set, every command appends one JSON line (what was run, how long it took, how it ended),
// so a run can be read afterwards as attempts and failures instead of guessed at. Nothing is written without the variable.
if (process.env.MR_TRACE_FILE) { const started = Date.now(); let lastError = ''; const toStderr = process.stderr.write.bind(process.stderr); process.stderr.write = ((chunk: unknown, ...rest: unknown[]) => { lastError = (lastError + String(chunk)).slice(-400); return (toStderr as (...a: unknown[]) => boolean)(chunk, ...rest); }) as typeof process.stderr.write; process.on('exit', code => { try { appendFileSync(process.env.MR_TRACE_FILE!, JSON.stringify({ at: new Date(started).toISOString(), argv, ms: Date.now() - started, exit: code, ...(code ? { error: lastError.trim().split('\n').pop()?.slice(0, 200) } : {}) }) + '\n'); } catch { /* a trace must never break a command */ } }); }
const [command,file]=argv; const option=(name:string)=>{ const index=argv.indexOf(name); return index < 0 ? undefined : argv[index+1]; }; const flag=(name:string)=>argv.includes(name);
const readJson=async (path:string) => JSON.parse(await readFile(resolve(path),'utf8'));
async function suppliedValues(): Promise<Record<string, unknown>> { const fromFile=option('--vars') ? await readJson(option('--vars')!) : {}; if (typeof fromFile !== 'object' || fromFile === null || Array.isArray(fromFile)) throw new Error('--vars must be a JSON object of name: value'); const fromFlags=Object.fromEntries(argv.flatMap((arg, i) => { if (arg !== '--var') return []; const pair=argv[i+1] ?? '', at=pair.indexOf('='); if (at < 1) throw new Error(`--var expects name=value, got "${pair}"`); return [[pair.slice(0, at), pair.slice(at+1).replace(/\\n/g, '\n')]]; })); return { ...fromFile, ...fromFlags }; } // a typed \n in --var is a line break
function renderSettings() { const concurrency=Number(option('--concurrency') ?? defaultConcurrency()); if (!Number.isInteger(concurrency) || concurrency < 1) throw new Error('--concurrency must be a positive integer'); const preset=(option('--preset') ?? defaultPreset) as X264Preset; if (!x264Presets.includes(preset)) throw new Error(`--preset must be one of: ${x264Presets.join(', ')}`);
  const format=option('--format') as OutputFormat | undefined; if (format !== undefined && !outputFormats.includes(format)) throw new Error(`--format must be one of: ${outputFormats.join(', ')}`); const codec=option('--codec'); if (codec !== undefined && codec !== 'h264' && codec !== 'h265') throw new Error('--codec must be h264 or h265');
  const frames=option('--frames'), range=frames === undefined ? undefined : /^(\d+)-(\d+)$/.exec(frames); if (frames !== undefined && !range) throw new Error('--frames takes first-last, e.g. --frames 30-89');
  const number=(name: string) => { const v=option(name); if (v === undefined) return undefined; const n=Number(v); if (!Number.isFinite(n)) throw new Error(`${name} needs a number`); return n; };
  return { concurrency, preset, format, codec: codec as 'h264' | 'h265' | undefined, transparent: flag('--transparent') ? true : undefined, frameRange: range ? [Number(range[1]), Number(range[2])] as [number, number] : undefined,
    crf: number('--crf'), bitrate: option('--bitrate'), audioBitrate: option('--audio-bitrate'), scale: number('--scale'), loudness: number('--loudness'), motionBlur: flag('--no-motion-blur') ? false : undefined, supersample: number('--supersample') }; }
const workerToken=() => { const token=option('--token') ?? process.env.OVE_WORKER_TOKEN; if (!token) throw new Error("--workers needs the workers' token: --token T or OVE_WORKER_TOKEN"); return token; };
async function renderVideo(composition: Composition, baseDir: string, output: string, settings: ReturnType<typeof renderSettings>) { const started=Date.now(); let lastReport=0, lastPct=-1; const isTty=Boolean(process.stdout.isTTY);
  const cacheDirectory = option('--frame-cache'), namespace = option('--cache-namespace');
  if (Boolean(cacheDirectory) !== Boolean(namespace)) throw new Error('Use --frame-cache DIRECTORY with --cache-namespace RENDERER_VERSION (include your font and browser revision)');
  if (cacheDirectory && option('--workers')) throw new Error('Frame caching requires local rendering');
  const workers=option('--workers'); if (workers) { const chunkSize=option('--chunk-size') === undefined ? undefined : Number(option('--chunk-size')); if (chunkSize !== undefined && !(Number.isInteger(chunkSize) && chunkSize > 0)) throw new Error('--chunk-size must be a positive whole number of frames'); const token=workerToken();
    if (settings.format && !['mp4','webm','mov'].includes(settings.format)) throw new Error('--workers renders mp4, webm or mov');
    const result=await renderDistributed(composition, { baseDir, output, workers: workers.split(',').map(url => httpWorker(url.trim(), token)), chunkSize, frameRange: settings.frameRange, format: settings.format as 'mp4' | 'webm' | 'mov' | undefined, codec: settings.codec, transparent: settings.transparent, preset: settings.preset, crf: settings.crf, bitrate: settings.bitrate, audioBitrate: settings.audioBitrate, scale: settings.scale, loudness: settings.loudness, motionBlur: settings.motionBlur,
      onProgress: ({ rendered, total, chunk, worker }) => console.log(`Chunk ${chunk} done by ${worker} (${rendered}/${total} frames)`), onWorkerError: (worker, error) => console.log(`${worker} failed a chunk, retrying elsewhere: ${error.message.split(/\r?\n/)[0]}`) });
    console.log(`Created ${result.output} (${result.format}, ${result.frames} frames, ${result.durationSeconds.toFixed(2)} seconds; rendered in ${((Date.now()-started)/1000).toFixed(1)}s on ${workers.split(',').length} worker${workers.includes(',') ? 's' : ''})`); return; }
  const result=await renderMedia(composition, { ...settings, ...(cacheDirectory && namespace ? { frameCache: { directory: resolve(cacheDirectory), namespace } } : {}), baseDir, output, allowCode: flag('--allow-code'), onProgress: ({ rendered, total }) => {
    const pct=Math.floor((rendered/total)*100);
    if (isTty) {
      if (rendered === total || Date.now()-lastReport > 200) { lastReport=Date.now(); process.stdout.write(`Rendered ${rendered}/${total} (${pct}%)\r`); if (rendered === total) process.stdout.write('\n'); }
    } else {
      if (rendered === total || (pct >= lastPct + 10 && Date.now()-lastReport > 1000)) { lastReport=Date.now(); lastPct=pct; console.log(`Rendered ${rendered}/${total} (${pct}%)`); }
    }
  } });
  console.log(`Created ${result.output} (${result.format}, ${result.frames} frames, ${result.durationSeconds.toFixed(2)} seconds; rendered in ${((Date.now()-started)/1000).toFixed(1)}s with ${settings.concurrency} page${settings.concurrency === 1 ? '' : 's'})`); }
// One video per row of the batch file. Every row is resolved and every output path checked before anything renders, so a bad row
// or two rows writing the same file fail fast instead of halfway through.
async function renderBatch(raw: any, baseDir: string) { const rows=await readJson(option('--batch')!); if (!Array.isArray(rows) || rows.length === 0) throw new Error('--batch must be a JSON array with at least one object of variable values'); const pattern=option('--output'); if (!pattern || !/\{\{/.test(pattern)) throw new Error('--batch needs --output with {{variables}} in it, e.g. --output "out/{{name}}.mp4", so each row gets its own file'); const settings=renderSettings(); const declarations=variablesSchema.parse(raw?.variables ?? {});
  // Values become file names here, so line breaks and characters Windows or POSIX reject (including / and \, which would let a row
  // write outside the output folder) are replaced.
  const fileSafe=(values: Record<string, unknown>) => Object.fromEntries(Object.entries(values).map(([k, v]) => [k, String(v).replace(/[\r\n\t]+/g, ' ').replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').trim()]));
  const jobs: { composition: Composition; output: string }[]=[];
  for (const [i, row] of rows.entries()) { try { const values=resolveVariables(declarations, row); jobs.push({ composition: await prepareComposition(raw, row, baseDir), output: resolve(interpolate(pattern, fileSafe(values))) }); } catch (error) { throw new Error(`Row ${i+1}: ${describeError(error)}`); } }
  const seen=new Map<string, number>(); jobs.forEach((job, i) => { const first=seen.get(job.output); if (first !== undefined) throw new Error(`Rows ${first+1} and ${i+1} both write ${job.output}; make --output depend on a variable that differs`); seen.set(job.output, i); });
  for (const [i, job] of jobs.entries()) { console.log(`\n[${i+1}/${jobs.length}] ${job.output}`); await renderVideo(job.composition, baseDir, job.output, settings); } }
// A video.tsx has props, not variables: one video per row, each row laid over config.props, with the sound, footage and captions found per row.
async function renderBatchSource(file: string) { const rows=await readJson(option('--batch')!); if (!Array.isArray(rows) || rows.length === 0) throw new Error('--batch must be a JSON array with at least one object of props'); const pattern=option('--output'); if (!pattern || !/\{\{/.test(pattern)) throw new Error('--batch needs --output with {{names}} in it, e.g. --output "out/{{name}}.mp4", so each row gets its own file'); const settings=renderSettings();
  const fileSafe=(values: Record<string, unknown>) => Object.fromEntries(Object.entries(values).map(([k, v]) => [k, String(v).replace(/[\r\n\t]+/g, ' ').replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').trim()]));
  const outputs=rows.map((row, i) => { if (typeof row !== 'object' || row === null || Array.isArray(row)) throw new Error(`Row ${i+1}: expected an object of props`); return resolve(interpolate(pattern, fileSafe(row))); });
  const seen=new Map<string, number>(); outputs.forEach((output, i) => { const first=seen.get(output); if (first !== undefined) throw new Error(`Rows ${first+1} and ${i+1} both write ${output}; make --output depend on a prop that differs`); seen.set(output, i); });
  for (const [i, row] of rows.entries()) { console.log(`\n[${i+1}/${rows.length}] ${outputs[i]}`); let built; try { built=await (await import('./build')).buildVideoSource(file, row); } catch (error) { throw new Error(`Row ${i+1}: ${describeError(error)}`); }
    await renderVideo(await prepareComposition(built.raw, {}, built.baseDir), built.baseDir, outputs[i]!, settings); } }
// Reports everything a render depends on, so setup problems show up before a render fails halfway.
async function doctor() { let ok=true; const line=(good: boolean, label: string, detail: string) => { if (!good) ok=false; console.log(`${good ? '✓' : '✗'} ${label.padEnd(9)} ${detail}`); };
  const major=Number(process.versions.node.split('.')[0]); line(major >= 22, 'Node', `${process.versions.node}${major >= 22 ? '' : ' (22 or later is required)'}`);
  try { const { version, missing }=await checkFfmpeg(); line(true, 'FFmpeg', version); for (const [use, names] of Object.entries(missing)) line(false, '', `missing ${names.join(', ')}: ${use} output will fail`); } catch (error) { line(false, 'FFmpeg', (error as Error).message); }
  const probe=spawnSync(ffprobePath(), ['-version'], { encoding: 'utf8' }); line(!probe.error && probe.status === 0, 'ffprobe', probe.error ? 'not found (install FFmpeg, or set OVE_FFPROBE_PATH)' : (probe.stdout.split(/\r?\n/)[0] ?? '').trim());
  try { line(true, 'Browser', await describeBrowser()); } catch (error) { line(false, 'Browser', (error as Error).message); }
  if (!ok) process.exitCode=1; }
try {
  if (command === 'doctor') await doctor();
  else if (command === 'cache') { const mb=(bytes: number) => `${(bytes/1048576).toFixed(1)} MB`;
    if (file === 'size') { const usage=await cacheUsage(); console.log(`${usage.root}\n${usage.kinds.map(k => `  ${k.kind.padEnd(6)} ${String(k.entries).padStart(5)} entries  ${mb(k.bytes)}`).join('\n')}\n  total  ${mb(usage.bytes)}`); }
    else if (file === 'clean') { const age=option('--older-than'), parsed=age === undefined ? undefined : /^(\d+)(d|h)$/.exec(age); if (age !== undefined && !parsed) throw new Error('--older-than takes days or hours, e.g. 30d or 12h');
      const freed=await cleanCache({ olderThanMs: parsed ? Number(parsed[1])*(parsed[2] === 'd' ? 86_400_000 : 3_600_000) : undefined }); console.log(`Removed ${freed.entries} cache entries, ${mb(freed.bytes)}${age ? ` not used in ${age}` : ''}`); }
    else throw new Error('Usage: ove cache size, or ove cache clean [--older-than 30d]'); }
  else if (command === 'serve') { const { runServe } = await import('./serve'); await runServe(); }
  else if (command === 'job-worker') { const { runJobWorker } = await import('./serve'); await runJobWorker(); }
  else if (command === 'mcp') { const which=option('--config'); if (which) { const { mcpClients, mcpConfig } = await import('./agent-setup'); const list=which === 'all' ? mcpClients : [which as (typeof mcpClients)[number]]; for (const client of list) { if (!mcpClients.includes(client)) throw new Error(`Unknown client "${which}": use ${mcpClients.join(', ')} or all`); console.log(mcpConfig(client)+'\n'); } } else { const { runMcp } = await import('./mcp'); await runMcp(argv); } }
  else if (command === 'setup') { const { setupAgents } = await import('./agent-setup'); const dir=resolve(file && !file.startsWith('--') ? file : '.'); const written=await setupAgents(dir,{force:flag('--force'),skills:!flag('--no-skills'),local:flag('--local')}); console.log(`Ready for agents in ${dir}\n${written.map(line=>`  ${line}`).join('\n')}\n\nClaude Code: open the folder and approve the MotionRender MCP server. Codex: it reads AGENTS.md; for the tools run: mr mcp --config codex`); }
  else if (command === 'worker') { const port=option('--port') === undefined ? undefined : Number(option('--port')); const concurrency=option('--concurrency') === undefined ? undefined : Number(option('--concurrency'));
    const worker=await startWorker({ port, host: option('--host'), token: option('--token') ?? process.env.OVE_WORKER_TOKEN, concurrency, log: line => console.log(`[${new Date().toISOString().slice(11, 19)}] ${line}`) });
    console.log(`Worker listening on ${worker.url}
Token: ${worker.token}
Render with: ove render video.json --output out.mp4 --workers ${worker.url} --token <token>
Press Ctrl+C to stop.`);
    const stop=() => { worker.close().finally(() => process.exit(0)); }; process.once('SIGINT', stop); process.once('SIGTERM', stop); }
  else if (command === 'browser') { if (file !== 'install') throw new Error('Usage: ove browser install'); console.log('Downloading Playwright Chromium…'); await ensureChromium(); }
  else if (command === 'schema') { const explainer=argv.includes('--explainer'), whole: Record<string, any>=explainer ? explainerJsonSchema : compositionJsonSchema, key=explainer ? 'kind' : 'type', { schemaSlice, sliceNames }=await import('./schema-slice');
    // One scene kind or layer type is a few KB; the whole composition schema is about 450 KB, more than many models can hold.
    if (option(explainer ? '--layer' : '--kind')) throw new Error(explainer ? '--layer is for a composition: mr schema --layer text' : '--kind is for an explainer script: mr schema --explainer --kind stat');
    if (flag('--list')) console.log(sliceNames(whole, key).join('\n'));
    else { const part=option(explainer ? '--kind' : '--layer'), json=JSON.stringify(part ? schemaSlice(whole, key, part) : whole,null,2)+'\n'; const output=option('--output'); if (output) { await writeFile(resolve(output),json); console.log(`Wrote ${resolve(output)}`); } else process.stdout.write(json); } }
  else if (command === 'init' && flag('--blocks')) { if (!file || file.startsWith('--')) throw new Error(usage); const files=await (await import('./block-project')).initBlockProject(file, { theme: option('--theme'), aspect: option('--aspect'), force: flag('--force'), skill: !flag('--no-skill') }); console.log(`Created ${resolve(file)}\n${files.map(f => `  ${f}`).join('\n')}\n\nNext:\n  mr blocks                                       (the blocks)\n  mr add big-stat ${file} --set value="48 h"      (put one in)\n  mr make ${file}/video.tsx                       (checks it and draws one contact sheet)`); }
  else if (command === 'init') { if (!file || file.startsWith('--')) throw new Error(usage); if (flag('--composition')) throw new Error('--composition is gone: a composition.json is no longer rendered. mr init creates a video.tsx project (add --react if you like; it is the default).'); const files=await initProject(file,{force:flag('--force'),skill:!flag('--no-skill'),react:!flag('--composition')}); console.log(`Created ${resolve(file)}\n${files.map(f=>`  ${f}`).join('\n')}\n\nNext:\n${!flag('--composition') ? `  cd ${file} && npm install --save-dev esbuild react react-dom     (once: the build needs them)\n  mr make ${file}/video.tsx                      (checks it and draws one contact sheet)\n  mr render ${file}/video.tsx --output ${file}/out.mp4` : `  ove still ${file}/composition.json --frame 45 --output still.png\n  ove render ${file}/composition.json --output ${file}/out.mp4 --var title="Hi there"`}`); }
  else if (command === 'dev') { if (!file || file.startsWith('--')) throw new Error(usage); if (!existsSync(resolve(file))) throw new Error(`${file} does not exist. dev previews a video.tsx (mr init creates one) or a composition.json`); const port=option('--port') === undefined ? undefined : Number(option('--port')); if (port !== undefined && !(Number.isInteger(port) && port > 0 && port < 65536)) throw new Error('--port must be a port number');
    const allowHosts=argv.flatMap((arg, i) => arg === '--allow-host' && argv[i+1] ? [argv[i+1]!] : []); const dev=await startDevServer(file, { port, values: await suppliedValues(), allowHosts, allowCode: flag('--allow-code'), aspect: option('--aspect') }); console.log(`Previewing ${resolve(file)}\n  ${dev.url}\nSaving the file (or anything a video.tsx imports) reloads the preview. Press Ctrl+C to stop.`);
    const stop=() => { dev.close().finally(() => process.exit(0)); }; process.once('SIGINT', stop); process.once('SIGTERM', stop); }
  else if (command === 'polish') process.exitCode=await (await import('./polish')).runPolish(argv);
  else if (command === 'convert') { if (!file || file.startsWith('--')) throw new Error('Usage: mr convert <composition.json> [--force]'); const result=await (await import('./convert')).convertComposition(file, { force: flag('--force') }); console.log(`Converted ${resolve(file)}\n  ${result.source}\n  ${result.props}`); for (const note of result.notes) console.log(`  ${note}`); }
  else if (command === 'thumbnail') { if (!file || file.startsWith('--')) throw new Error(usage); await (await import('./thumbnail')).runThumbnail(argv, await readJson(file), await suppliedValues(), dirname(resolve(file))); }
  else if (command === 'track') await (await import('./track')).runTrack(argv);
  else if (command === 'build') await (await import('./build')).runBuild(argv);
  else if (command === 'blocks') await (await import('./blocks-cli')).runBlocks(argv);
  else if (command === 'add') await (await import('./blocks-cli')).runAdd(argv);
  else if (command === 'theme') await (await import('./blocks-cli')).runTheme(argv);
  else if (command === 'agent') await (await import('./agent-cli')).runAgentCli(argv);
  else if (command === 'figma') {
    if (!file || file.startsWith('--')) throw new Error('Usage: mr figma <tokens.json|fileKey> [--token FIGMA_TOKEN] [--out theme.json] [--output-comp composition.json]');
    let data: any;
    const token = option('--token') ?? process.env.FIGMA_ACCESS_TOKEN ?? process.env.FIGMA_TOKEN;
    if (token && !file.endsWith('.json')) {
      console.log(`Fetching Figma file ${file} from Figma API...`);
      data = await fetchFigmaFile(file, token);
    } else {
      data = await readJson(file);
    }
    const theme = importFigmaTokens(data, option('--name') ?? 'Figma Theme');
    const outTheme = resolve(option('--out') ?? 'theme.json');
    await writeFile(outTheme, JSON.stringify(theme, null, 2) + '\n');
    console.log(`Wrote extracted Figma theme to ${outTheme}`);
    if (option('--output-comp')) {
      const firstFrame = data?.document?.children?.[0]?.children?.find((c: any) => c.type === 'FRAME') ?? data?.document?.children?.[0] ?? data;
      const comp = importFigmaFrame(firstFrame, { fps: Number(option('--fps')) || 30, durationFrames: Number(option('--duration')) || 90 });
      const outComp = resolve(option('--output-comp')!);
      await writeFile(outComp, JSON.stringify(comp, null, 2) + '\n');
      console.log(`Wrote imported Figma composition to ${outComp}`);
    }
  }
  else if (command === 'launch-reel') {
    if (!file || file.startsWith('--')) throw new Error('Usage: ' + launchReelUsage);
    const { createLaunchReel } = await import('@ove/ai');
    const { buildReact } = await import('./build');
    const engine = (option('--engine') as any) ?? 'react';
    const result = await createLaunchReel({
      urlOrImage: file,
      name: option('--name'),
      brandColor: option('--brand'),
      style: option('--style') as any,
      aspect: (option('--aspect') as any) ?? '9:16',
      engine,
      voice: flag('--no-voice') ? false : (option('--voice') ?? true),
      tagline: option('--tagline'),
      ctaText: option('--cta'),
      screenshot: option('--shot'),
      outputDir: option('--output-dir'),
      buildHelper: buildReact,
      ...(engine === 'react' ? { loadHelper: (await import('./video-project')).loadVideoRaw } : {}),
      onProgress: msg => console.log(msg),
    });
    console.log(`Created launch reel at ${result.tsxFile ?? `${result.projectDir}/composition.json`}`);
    const shouldRender = flag('--render') || flag('--draft') || flag('--final') || option('--out');
    if (shouldRender) {
      const out = resolve(option('--out') ?? join(result.projectDir, 'launch.mp4'));
      console.log(`Rendering launch reel to ${out}...`);
      await renderMedia(result.composition, {
        output: out,
        baseDir: result.projectDir,
        allowCode: true,
        scale: flag('--draft') ? 0.5 : 1,
      });
      console.log(`✓ Rendered launch reel to ${out}`);
    }
  }
  else if (command === 'ai') { if (!file) { const { aiUsage } = await import('./ai'); console.log(aiUsage); } else process.exitCode=await (await import('./ai')).runAi(argv); }
  else if (command === 'script') await (await import('./script')).runScript(argv);
  else if (command === 'production') await (await import('./production')).runProduction(argv);
  else if (command === 'soundtrack') {
    const audio = option('--audio'), output = option('--output');
    if (!file || !audio || !output) throw new Error('Usage: mr soundtrack video.mp4 --audio mix.wav --output revised.mp4');
    await (await import('./soundtrack')).replaceSoundtrack(file, audio, output);
    console.log(`Created ${output} with the original video stream`);
  }
  else if (command === 'plan') await (await import('./plan')).runPlan(argv);
  else if (command === 'facts') await (await import('./facts')).runFacts(argv);
  else if (command === 'explainer') await (await import('./explainer')).runExplainer(argv);
  else if (command === 'stock') await (await import('./stock-command')).runStock(argv);
  else if (command === 'guide') await (await import('./guide-command')).runGuide(argv);
  else if (command === 'palette') await (await import('./palette-command')).runPalette(argv);
  else if (command === 'reel') await (await import('./reel-command')).runReel(argv);
  else if (command === 'voice') await (await import('./voice-command')).runVoice(argv);
  else if (command === 'make') await (await import('./make-command')).runMake(argv);
  else { if (!command || !file) throw new Error(usage);
    // A React video source (video.tsx) is built first, into a hidden folder beside it. Running your own source is trusting it, as the build already ran it.
    let raw: any, baseDir: string, manifest: import('@ove/program').ProgramManifest | undefined;
    const isSource = /\.[jt]sx$/i.test(file);
    if (isSource) { const build = await import('./build'); ({ raw, baseDir, manifest } = await build.buildVideoSource(file, await suppliedValues())); if (!argv.includes('--allow-code')) argv.push('--allow-code'); }
    else { raw=await readJson(file); baseDir=dirname(resolve(file)); const { isCompositionRaw, compositionRefusal }=await import('./convert'); if (isCompositionRaw(raw)) throw new Error(compositionRefusal(file)); }
    if (command === 'render' && option('--batch')) await (isSource ? renderBatchSource(file) : renderBatch(raw, baseDir));
    else { const values=isSource ? {} : await suppliedValues(), targetAspect=option('--aspect');   // a video.tsx took --var/--vars as props, when it was built
      let composition=await prepareComposition(raw, values, baseDir);
      if (targetAspect) composition=adaptCompositionAspect(composition, targetAspect);
      if (command === 'validate') { console.log(`Valid: ${composition.name} (${composition.durationFrames} frames, ${composition.width}x${composition.height})`); const { assetNoteLines, collectAssetNotes } = await import('./asset-notes'); for (const line of assetNoteLines(await collectAssetNotes(composition.assets, baseDir))) console.log(`  ${line}`); }
      else if (command === 'inspect') console.log(JSON.stringify({id:composition.id, durationSeconds:composition.durationFrames/composition.fps, durationFrames:composition.durationFrames, scenes:composition.scenes.map(s=>({ id: s.id, startFrame: s.startFrame, durationFrames: s.durationFrames })), script: composition.content, export:composition.export, variables:composition.variables, assets:composition.assets.map(({ cues, ...asset }: any)=>asset), media: await measureMedia(raw, baseDir)},null,2));
      else if (command === 'captions') { const output=resolve(option('--output') ?? 'captions.srt'), format=output.toLowerCase().endsWith('.vtt') ? 'vtt' : 'srt', cues=[...captionTrack(composition), ...(manifest ? (await import('@ove/program')).captionCues(manifest, composition.fps) : [])].sort((a, b) => a.start - b.start); if (!cues.length) throw new Error(manifest ? 'This video has no <Captions> with any words' : 'This composition has no captions layers with any lines'); await writeFile(output, formatCaptions(cues, format)); console.log(`Wrote ${cues.length} captions to ${output}`); }
      else if (command === 'still') {
        const frame=Number(option('--frame') ?? 0);
        if (!Number.isInteger(frame) || frame < 0 || frame >= composition.durationFrames) throw new Error(`--frame must be an integer from 0 to ${composition.durationFrames-1}`);
        const output=resolve(option('--output') ?? `still-${frame}.png`);
        let done=false;
        if (!flag('--transparent')) {
          const targetFile=resolve(file);
          for (let p=3000; p<=3020; p++) {
            try {
              const c=new AbortController(), t=setTimeout(() => c.abort(), 120);
              const res=await fetch(`http://127.0.0.1:${p}/api/state`, { signal: c.signal });
              clearTimeout(t);
              if (res.ok) {
                const s=await res.json() as any;
                if (s?.file && resolve(s.file) === targetFile && !s.error) {
                  const fr=await fetch(`http://127.0.0.1:${p}/api/frame?f=${frame}`);
                  if (fr.ok) { await writeFile(output, Buffer.from(await fr.arrayBuffer())); done=true; break; }
                }
              }
            } catch {}
          }
        }
        if (!done) await renderStill(composition, { frame, output, baseDir, allowCode: flag('--allow-code'), transparent: flag('--transparent') ? true : undefined });
        console.log(`Created ${output}`);
      }
      else if (command === 'review') { const output=resolve(option('--output') ?? 'review.png'), every=option('--every') === undefined ? undefined : Number(option('--every')), sheetOption=option('--sheet-frames') ?? option('--frames'), sheetFrames=sheetOption === undefined ? undefined : Number(sheetOption);
        const target = option('--target'), safeZonePreset = option('--safe-zone');
        if (safeZonePreset !== undefined && safeZonePreset !== 'social' && safeZonePreset !== 'strict') throw new Error('--safe-zone must be social or strict');
        if (target !== undefined && target !== 'social' && target !== 'web') throw new Error('--target must be social or web');
        if (every !== undefined && !(Number.isInteger(every) && every > 0)) throw new Error('--every must be a whole number of frames'); if (sheetFrames !== undefined && !(Number.isInteger(sheetFrames) && sheetFrames > 0 && sheetFrames <= 60)) throw new Error('--sheet-frames must be from 1 to 60');
        const motion=await (await import('./motion-file')).loadMotionAssertions(file!, option('--motion')); const program=manifest ? await import('@ove/program') : undefined; const result=await reviewComposition(composition, { ...(program && manifest ? { cuts: program.sceneCuts(manifest), captionCues: program.captionCues(manifest, composition.fps) } : {}), baseDir, allowCode: flag('--allow-code'), target, every, sheetFrames, showSafeZones: flag('--show-safe-zones'), motion, safeZonePreset, seams: true, onProgress: (done, total) => { if (!flag('--json') && (done === total || done % 10 === 0)) process.stderr.write(`Checked ${done}/${total} frames\r`); } }); await writeFile(output, result.sheet); if (result.seamSheet) await writeFile(output.replace(/(\.png)?$/i, '-seams.png'), result.seamSheet);
        const clips: { scene: string; output: string }[] = [];
        const clipsDir = option('--clips-dir');
        if (clipsDir) {
          for (const point of result.checkpoints ?? []) {
            const clip = resolve(clipsDir, `checkpoint-${clips.length + 1}.mp4`);
            await renderMedia(composition, { baseDir, output: clip, allowCode: flag('--allow-code'), audio: false,
              frameRange: [point.motionFrames[0]!, point.motionFrames.at(-1)!] });
            clips.push({ scene: point.scene, output: clip });
            if (!flag('--json')) console.log(`Checkpoint for ${point.scene}: ${clip}`);
          }
        }
        if (flag('--json')) console.log(JSON.stringify({ clips, sheet: output, sheetFrames: result.sheetFrames, checkpoints: result.checkpoints, sampledFrames: result.sampledFrames, loudness: result.loudness, issues: result.issues }, null, 2));
        else { process.stderr.write('\n'); const mark={ error: 'ERROR', warning: 'warn ', info: 'info ' }; for (const issue of result.issues) console.log(`${mark[issue.severity]}  ${issue.frame === undefined ? '' : `frame ${issue.frame} (${(issue.frame/composition.fps).toFixed(1)} s)  `}${issue.message}${issue.layer ? `  [${issue.layer}]` : ''}`);
          const count=(s: string) => result.issues.filter(i => i.severity === s).length; console.log(`${result.issues.length ? '\n' : ''}${count('error')} errors, ${count('warning')} warnings, ${count('info')} notes from ${result.sampledFrames} sampled frames${result.loudness ? `; sound ${result.loudness.integrated.toFixed(1)} LUFS, peak ${result.loudness.truePeak.toFixed(1)} dBTP` : ''}\nContact sheet: ${output} (frames ${result.sheetFrames.join(', ')})`); }
        if (result.issues.some(i => i.severity === 'error')) process.exitCode=1; }
      else if (command === 'render') await renderVideo(composition, baseDir, resolve(option('--output') ?? 'output.mp4'), renderSettings());
      else throw new Error(`Unknown command ${command}\n${usage}`); } }
} catch (error) { console.error(describeError(error)); process.exitCode=1; }
