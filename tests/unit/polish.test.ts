import { describe, expect, it } from 'vitest';
import type { Critique } from '@ove/ai';
import { polishLoop, type PolishDeps, type PolishState } from '../../packages/cli/src/polish';

// The loop behind `mr polish`, driven by a script instead of a model: what it keeps, what it puts back, and when it stops.
const state = (errors: string[] = [], built = true): PolishState => ({ built, errors, warnings: 0, name: 'v', width: 1080, height: 1920 });
const critique = (score: number, ready = false, problems: string[] = ['frame 1: the title is small. Fix: make it 120px']): Critique => ({ score, ready, problems: ready ? [] : problems, seen: [] });

/** A video that is a number: `checks` is what each check returns in order, `looks` what each look returns; edits and restores are recorded. */
function script(checks: PolishState[], looks: (Critique | undefined)[] = [], editFails: boolean[] = []) {
  const log: string[] = []; let c = 0, l = 0, e = 0, version = 0;
  const deps: PolishDeps = {
    check: async () => { log.push('check'); return checks[Math.min(c++, checks.length - 1)]!; },
    look: async () => { log.push('look'); return looks[l++]; },
    edit: async instruction => { log.push(`edit: ${instruction.split('\n')[0]!.slice(0, 40)}`); if (editFails[e++]) throw new Error('the model returned something that does not build'); version++; },
    snapshot: async () => { const at = version; log.push(`snapshot ${at}`); return async () => { log.push(`restore ${at}`); version = at; }; },
  };
  return { deps, log, version: () => version };
}

describe('polishLoop', () => {
  it('stops at once when the review is clean and a model looked and approved', async () => {
    const s = script([state()], [critique(9, true)]);
    const result = await polishLoop(s.deps);
    expect(result).toMatchObject({ clean: true, approved: true, looked: true, score: 9 });
    expect(s.log.filter(line => line.startsWith('edit'))).toHaveLength(0);
  });

  it('fixes review errors, keeps the fix that has fewer, then looks', async () => {
    const s = script([state(['text-clipped: "Hi" is cut off', 'contrast: too faint']), state(), state()], [critique(9, true)]);
    const result = await polishLoop(s.deps);
    expect(result.rounds[0]).toMatchObject({ kind: 'review', kept: true });
    expect(result).toMatchObject({ clean: true, approved: true, looked: true });
    expect(s.version()).toBe(1);
  });

  it('puts the version back when an edit leaves it worse or does not build, and stops after two failures in a row', async () => {
    const worse = script([state(['a']), state(['a', 'b']), state(['a']), state(['a', 'c'])]);
    const result = await polishLoop(worse.deps, { rounds: 5 });
    expect(result.clean).toBe(false);
    expect(result.rounds.map(round => round.kept)).toEqual([false, false]);
    expect(worse.version()).toBe(0);                 // both edits were taken back
    const broken = script([state(['a'])], [], [true, true]);
    const second = await polishLoop(broken.deps, { rounds: 5 });
    expect(second.rounds).toHaveLength(2);
    expect(second.rounds[0]!.note).toMatch(/could not be made/);
    expect(broken.version()).toBe(0);
  });

  it('asks for the art director\'s fixes, and keeps them only while the review stays clean', async () => {
    const kept = script([state(), state(), state()], [critique(6), critique(9, true)]);
    const good = await polishLoop(kept.deps);
    expect(good).toMatchObject({ clean: true, approved: true, score: 9 });
    expect(good.rounds.map(round => `${round.kind}:${round.kept}`)).toEqual(['look:true', 'look:true']);
    const broke = script([state(), state(['contrast: too faint'])], [critique(6)]);
    const bad = await polishLoop(broke.deps);
    expect(bad.clean).toBe(true);                    // the version put back is clean
    expect(bad.rounds[0]).toMatchObject({ kind: 'look', kept: false });
    expect(broke.version()).toBe(0);
  });

  it('undoes an edit that scored lower than the version before it', async () => {
    const s = script([state(), state(), state()], [critique(7), critique(5)]);
    const result = await polishLoop(s.deps, { rounds: 4 });
    expect(result.approved).toBe(false);
    expect(result.notes.join(' ')).toMatch(/restored/);
    expect(s.version()).toBe(0);
  });

  it('never edits more than the rounds it was given', async () => {
    const s = script([state(), state(), state(), state(), state()], [critique(5), critique(6), critique(7), critique(7)]);
    const result = await polishLoop(s.deps, { rounds: 2 });
    expect(s.log.filter(line => line.startsWith('edit'))).toHaveLength(2);
    expect(result.approved).toBe(false);
  });

  it('does not look when asked not to, and says so when nothing can look', async () => {
    const quiet = script([state()], [critique(2)]);
    const a = await polishLoop(quiet.deps, { look: false });
    expect(a).toMatchObject({ clean: true, looked: false });
    expect(quiet.log).not.toContain('look');
    const blind = script([state()], [undefined]);
    const b = await polishLoop(blind.deps);
    expect(b).toMatchObject({ clean: true, looked: false });
    expect(b.notes.join(' ')).toMatch(/nobody looked/);
  });
});
