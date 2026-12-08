// The parts of the agent evaluation that need no browser or network, so they can be tested on their own: reading a command trace, judging a result against a brief, and writing the report.

/** One line per command: `{ at, argv, ms, exit }` as `mr` writes it when MR_TRACE_FILE is set. */
export function summariseTrace(text) {
  const commands = String(text || '').split(/\r?\n/).filter(Boolean).flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } });
  const name = c => c.argv?.[0] ?? '';
  const makes = commands.filter(c => name(c) === 'make');
  const renders = commands.filter(c => (name(c) === 'make' && (c.argv.includes('--draft') || c.argv.includes('--final'))) || name(c) === 'render' || (name(c) === 'reel' && c.argv[1] === 'build'));
  const failed = commands.filter(c => c.exit !== 0);
  const read = commands.filter(c => name(c) === 'guide').map(c => c.argv[1] ?? '(list)');
  // First command start to last command end: a floor for how long the agent worked, usable when the harness did not run the agent itself (--judge).
  const starts = commands.map(c => Date.parse(c.at)).filter(Number.isFinite), ends = commands.map(c => Date.parse(c.at) + (c.ms || 0)).filter(Number.isFinite);
  const spanSeconds = starts.length ? Math.round((Math.max(...ends) - Math.min(...starts)) / 100) / 10 : undefined;
  return {
    spanSeconds,
    commands: commands.length, makes: makes.length, renders: renders.length, failed: failed.length,
    failedCommands: failed.slice(0, 8).map(c => [name(c), ...(c.argv.slice(1, 3))].join(' ')),
    firstMakeAt: makes[0]?.at, guidesRead: [...new Set(read)], seconds: Math.round(commands.reduce((sum, c) => sum + (c.ms || 0), 0) / 100) / 10,
  };
}

/**
 * Judge what an agent delivered against what the brief required. `facts` is what was measured; every check says what it looked at, so a failure reads as a sentence.
 * facts: { delivered, width, height, seconds, audio, loudness, review: { errors, warnings, problems } | null, copyMissing, blackSeconds, frozenShare }
 */
export function judge(brief, facts) {
  const need = brief.must ?? {}, checks = [];
  const add = (id, ok, detail) => checks.push({ id, ok: Boolean(ok), detail });
  add('delivered', facts.delivered, facts.delivered ? 'out.mp4 exists' : 'no out.mp4 in the folder');
  if (!facts.delivered) return { checks, pass: false, score: 0 };
  if (need.width && need.height) add('size', facts.width === need.width && facts.height === need.height, `${facts.width}x${facts.height}, wanted ${need.width}x${need.height}`);
  if (need.seconds) add('length', Math.abs(facts.seconds - need.seconds) <= (need.tolerance ?? 1.5), `${facts.seconds.toFixed(1)} s, wanted ${need.seconds} s (±${need.tolerance ?? 1.5})`);
  if (need.audio) add('sound', facts.audio, facts.audio ? 'has an audio track' : 'no audio track');
  if (need.audio && need.loudness !== undefined && facts.audio) add('loudness', facts.loudness !== undefined && Math.abs(facts.loudness - need.loudness) <= 3, `${facts.loudness?.toFixed?.(1) ?? 'unmeasured'} LUFS, wanted ${need.loudness} ±3`);
  add('review', facts.review && facts.review.errors === 0, facts.review ? `${facts.review.errors} errors, ${facts.review.warnings} warnings${facts.review.problems?.length ? `; ${facts.review.problems[0]}` : ''}` : 'the source could not be found or built');
  // On screen when the screen could be read (facts.copyOffScreen), otherwise in the source: a phrase written into a file but never drawn is not delivered.
  if (need.copy?.length) {
    const onScreen = Array.isArray(facts.copyOffScreen), missing = onScreen ? facts.copyOffScreen : facts.copyMissing;
    add('copy', missing.length === 0, missing.length ? `missing ${onScreen ? 'on screen' : 'from the source'}: ${missing.join(' | ')}` : `${need.copy.length} required phrases ${onScreen ? 'drawn on screen' : 'found in the source (the screen could not be read)'}`);
  }
  add('not black', (facts.blackSeconds ?? 0) < 1.5, `${(facts.blackSeconds ?? 0).toFixed(1)} s of black`);
  add('not frozen', (facts.frozenShare ?? 0) < 0.4, `${Math.round((facts.frozenShare ?? 0) * 100)}% of the picture frozen`);
  const passed = checks.filter(c => c.ok).length;
  return { checks, pass: checks.every(c => c.ok), score: Math.round((passed / checks.length) * 100) };
}

export function renderReport(runs, meta) {
  const lines = [`# Agent evaluation`, '', `Package: ${meta.package}. Runner: ${meta.runner}. ${new Date(meta.at).toISOString().slice(0, 16).replace('T', ' ')}`, '',
    '| Brief | Result | Score | Agent time | Commands | Failed | make / render | Cost |', '|---|---|---|---|---|---|---|---|'];
  for (const run of runs) {
    const t = run.trace ?? {}, a = run.agent ?? {};
    lines.push(`| ${run.id} | ${run.verdict.runnerError ? 'RUNNER ERROR' : run.verdict.pass ? 'pass' : 'FAIL'} | ${run.verdict.score}% | ${run.agentSeconds ?? '?'} s | ${t.commands ?? 0} | ${t.failed ?? 0} | ${t.makes ?? 0} / ${t.renders ?? 0} | ${a.costUsd !== undefined ? `$${a.costUsd.toFixed(2)}` : 'n/a'} |`);
  }
  for (const run of runs) {
    lines.push('', `## ${run.id}`, '', ...run.verdict.checks.map(c => `- ${c.ok ? 'ok  ' : 'FAIL'} ${c.id}: ${c.detail}`));
    if (run.trace?.failedCommands?.length) lines.push('', `Failed commands: ${run.trace.failedCommands.join('; ')}`);
    if (run.trace?.guidesRead) lines.push(`Guides read: ${run.trace.guidesRead.join(', ') || 'none'}`);
    if (run.agent?.summary) lines.push('', `Agent's own summary: ${String(run.agent.summary).slice(0, 400).replace(/\s+/g, ' ')}`);
  }
  // A run whose agent never started says nothing about the agent: it is listed, not counted.
  const scored = runs.filter(r => !r.verdict.runnerError), broken = runs.length - scored.length, passed = scored.filter(r => r.verdict.pass).length;
  const byBrief = new Map();
  for (const run of scored) { const id = run.brief ?? run.id, entry = byBrief.get(id) ?? { pass: 0, runs: 0 }; entry.runs++; if (run.verdict.pass) entry.pass++; byBrief.set(id, entry); }
  if ([...byBrief.values()].some(entry => entry.runs > 1)) lines.push('', '## Pass rate by brief', '', ...[...byBrief].map(([id, e]) => `- ${id}: ${e.pass} of ${e.runs}`));
  lines.push('', `**${passed} of ${scored.length} runs passed.**${broken ? ` ${broken} run${broken === 1 ? '' : 's'} could not start the agent and ${broken === 1 ? 'is' : 'are'} not counted: fix the runner and run ${broken === 1 ? 'it' : 'them'} again.` : ''}`);
  return lines.join('\n') + '\n';
}
