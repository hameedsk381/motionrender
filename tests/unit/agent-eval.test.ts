import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
// @ts-expect-error: a plain ES module without declarations
import { judge, renderReport, summariseTrace } from '../../scripts/agent-eval/lib.mjs';

// The agent evaluation: a fresh agent is handed a brief and judged on what it leaves behind. These cover the parts that need no browser or network.
const trace = [
  { at: '2026-12-07T10:00:00Z', argv: ['guide', 'floor'], ms: 100, exit: 0 },
  { at: '2026-12-07T10:00:10Z', argv: ['make', 'video.tsx', '--every', '30'], ms: 9000, exit: 1 },
  { at: '2026-12-07T10:01:00Z', argv: ['make', 'video.tsx', '--every', '30'], ms: 8000, exit: 0 },
  { at: '2026-12-07T10:02:00Z', argv: ['make', 'video.tsx', '--final', '--output', 'out.mp4'], ms: 60000, exit: 0 },
].map(line => JSON.stringify(line)).join('\n');

const brief = { id: 'x', must: { width: 1920, height: 1080, seconds: 15, tolerance: 1.5, audio: true, loudness: -14, copy: ['Relay', 'relay.dev'] } };
const good = { delivered: true, width: 1920, height: 1080, seconds: 15.0, audio: true, loudness: -14.2, review: { errors: 0, warnings: 1, problems: [] }, copyMissing: [], blackSeconds: 0, frozenShare: 0 };

describe('summariseTrace', () => {
  it('counts attempts, failures, renders and the guides read', () => {
    const summary = summariseTrace(trace);
    expect(summary).toMatchObject({ commands: 4, makes: 3, renders: 1, failed: 1, guidesRead: ['floor'] });
    expect(summary.failedCommands).toEqual(['make video.tsx --every']);
    expect(summary.seconds).toBeCloseTo(77.1, 0);
  });
  it('reads an empty or damaged trace without failing', () => {
    expect(summariseTrace('')).toMatchObject({ commands: 0, failed: 0 });
    expect(summariseTrace('not json\n{"argv":["make"],"ms":5,"exit":0}\n').commands).toBe(1);
  });
});

describe('judge', () => {
  it('passes a video that is the right size and length, has sound at the target, passes review and has its copy', () => {
    const verdict = judge(brief, good);
    expect(verdict.pass).toBe(true);
    expect(verdict.score).toBe(100);
  });
  it('fails each way a video can be wrong, and says which', () => {
    const failing = (changes: object) => judge(brief, { ...good, ...changes }).checks.filter((c: { ok: boolean }) => !c.ok).map((c: { id: string }) => c.id);
    expect(failing({ width: 1080, height: 1920 })).toEqual(['size']);
    expect(failing({ seconds: 22 })).toEqual(['length']);
    expect(failing({ audio: false })).toEqual(['sound']);
    expect(failing({ loudness: -23 })).toEqual(['loudness']);
    expect(failing({ review: { errors: 2, warnings: 0, problems: ['"Relay" overlaps "Capture"'] } })).toEqual(['review']);
    expect(failing({ copyMissing: ['relay.dev'] })).toEqual(['copy']);
    expect(failing({ blackSeconds: 4 })).toEqual(['not black']);
    expect(failing({ frozenShare: 0.7 })).toEqual(['not frozen']);
    expect(failing({ review: null })).toEqual(['review']);
  });
  it('is a failure with a zero score when nothing was delivered', () => {
    const verdict = judge(brief, { delivered: false, copyMissing: [] });
    expect(verdict).toMatchObject({ pass: false, score: 0 });
    expect(verdict.checks).toHaveLength(1);
  });
});

describe('renderReport', () => {
  it('lists every brief with its result, its failed checks and the commands that failed', () => {
    const verdict = judge(brief, { ...good, copyMissing: ['relay.dev'] });
    const text = renderReport([{ id: 'launch-15s', agentSeconds: 240, trace: summariseTrace(trace), verdict, agent: { costUsd: 1.234, summary: 'Made a launch video.' } }], { package: 'motionrender@0.12.5', runner: 'claude', at: Date.UTC(2026, 11, 7, 10, 0) });
    expect(text).toContain('| launch-15s | FAIL |');
    expect(text).toContain('$1.23');
    expect(text).toContain('FAIL copy: missing from the source: relay.dev');
    expect(text).toContain('Failed commands: make video.tsx --every');
    expect(text).toContain('0 of 1 runs passed');
  });
  it('lists a run whose agent never started apart, without counting it, and gives a pass rate per brief over repeats', () => {
    const ok = judge(brief, good), bad = judge(brief, { ...good, seconds: 22 });
    const broken = { pass: false, score: 0, runnerError: true, checks: [{ id: 'runner', ok: false, detail: 'the agent did not run: exit 1 after 5.1 s and no mr commands' }] };
    const text = renderReport([
      { id: 'x#1', brief: 'x', trace: {}, verdict: ok }, { id: 'x#2', brief: 'x', trace: {}, verdict: bad }, { id: 'x#3', brief: 'x', trace: {}, verdict: broken },
    ], { package: 'p', runner: 'codex', at: 0 });
    expect(text).toContain('| x#3 | RUNNER ERROR |');
    expect(text).toContain('- x: 1 of 2');
    expect(text).toContain('**1 of 2 runs passed.** 1 run could not start the agent and is not counted');
  });
});

describe('copy on screen', () => {
  it('judges the copy by what was drawn when the screen could be read, and by the source otherwise', () => {
    const drawnOnly = judge(brief, { ...good, copyMissing: [], copyOffScreen: ['relay.dev'] }).checks.find((c: { id: string }) => c.id === 'copy');
    expect(drawnOnly).toMatchObject({ ok: false, detail: 'missing on screen: relay.dev' });
    expect(judge(brief, { ...good, copyOffScreen: [] }).checks.find((c: { id: string }) => c.id === 'copy').detail).toContain('drawn on screen');
    expect(judge(brief, good).checks.find((c: { id: string }) => c.id === 'copy').detail).toContain('found in the source');
  });
});

describe('the briefs', () => {
  const catalogue = JSON.parse(readFileSync(new URL('../../scripts/agent-eval/briefs.json', import.meta.url), 'utf8'));
  it('are distinct, each with a prompt and something checkable, and include the self-test pair', () => {
    const all = [...catalogue.briefs, ...catalogue.selftest];
    expect(new Set(all.map((b: { id: string }) => b.id)).size).toBe(all.length);
    for (const b of all) { expect(b.prompt.length, b.id).toBeGreaterThan(20); expect(b.must.width && b.must.height && b.must.seconds, b.id).toBeTruthy(); }
    expect(catalogue.selftest.map((b: { id: string }) => b.id)).toEqual(['selftest-starter', 'selftest-nothing']);
    expect(catalogue.briefs.length).toBeGreaterThanOrEqual(5);
  });
  it('mark the ones that need the network (a voice) and ask the agent for a deliverable by name', () => {
    expect(catalogue.briefs.find((b: { id: string }) => b.id === 'reel-telugu').network).toBe(true);
    expect(catalogue.briefs.find((b: { id: string }) => b.id === 'launch-15s').network).toBe(false);
  });
});
