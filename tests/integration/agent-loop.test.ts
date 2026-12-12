import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runVideoAgent, type AiProvider } from '@ove/ai';
import { buildReact } from '../../packages/cli/src/build';
import { reactCritiqueFrames, reactVisualCheck } from '../../packages/cli/src/react-video';

// The loop the ove-agent skill describes, run the way `mr agent` runs it (the real build, the real design review, real rendered stills for the art director), with only the model replaced by a
// script. What this proves is the loop: build, heal from the review, be scored by an art director who sees real frames, rewrite from its notes, be approved; and that a rewrite which fails the
// review is dropped for the version that passed.
const video = (left: number, size: number, colour: string) => `import { AbsoluteFill, interpolate, useCurrentFrame } from '@ove/react';
export const config = { id: 'agent-loop', width: 1080, height: 1920, fps: 30, durationInFrames: 90, background: '#0f172a' };
export default function V() {
  const frame = useCurrentFrame();
  const drift = interpolate(frame, [0, 90], [0, 40]);
  return <AbsoluteFill>
    <div style={{ position: 'absolute', left: ${left}, top: 700 + drift, fontFamily: 'Inter', fontWeight: 800, fontSize: ${size}, color: '${colour}', whiteSpace: 'nowrap' }}>Fresh roasted</div>
  </AbsoluteFill>;
}
`;
const flawed = video(760, 150, '#f1f5f9'), fixed = video(80, 100, '#f1f5f9'), polished = video(80, 130, '#fbbf24'), tooBig = video(80, 190, '#fbbf24');
let root = '';
beforeAll(async () => { root = await mkdtemp(join(tmpdir(), 'ove-agent-loop-')); }, 60_000);
afterAll(() => rm(root, { recursive: true, force: true }));

/** Runs the agent with a scripted model: `versions` are what the code-writing calls return in turn; the art director scores 6 with notes, then 9 and ready. */
async function run(name: string, versions: string[]) {
  const dir = join(root, name), seen = { codeCalls: 0, critiques: 0, images: [] as number[], codeMessages: [] as string[] };
  const standIn: AiProvider = {
    id: 'anthropic', model: 'stand-in', baseUrl: '',   // an id that reads images, as the real one does
    async chat(messages) {
      if (/You are the art director/.test(String(messages[0]?.content ?? ''))) {
        const content = messages[messages.length - 1]!.content as any[];
        const labels = String(content.find(part => part.type === 'text' && /Frames, in order: /.test(part.text)).text.split('Frames, in order: ')[1]).split(' ; ');
        seen.critiques++; seen.images.push(content.filter(part => part.type === 'image_url').length);
        const ready = seen.critiques >= 2;
        return JSON.stringify({ frames: labels.map(label => ({ label, seen: 'the words Fresh roasted in a light colour on a dark ground, small' })), score: ready ? 9 : 6, ready,
          problems: ready ? [] : [{ frame: 'all', problem: 'The title is small and the same colour as everything else', fix: 'Make the title 130px and amber (#fbbf24)' }] });
      }
      seen.codeMessages.push(messages.map(message => (typeof message.content === 'string' ? message.content : message.content.map((part: any) => part.text ?? '[image]').join(' '))).join('\n---\n'));
      return '```tsx\n' + versions[Math.min(seen.codeCalls++, versions.length - 1)] + '```';
    },
  };
  const progress: string[] = [];
  const result = await runVideoAgent(standIn, {
    brief: 'A short launch reel for a coffee subscription: Fresh roasted', dir, format: 'reel', durationSeconds: 3, fps: 30, direction: false,
    onProgress: message => progress.push(message), visualCheck: reactVisualCheck(dir), critiqueFrames: reactCritiqueFrames(dir),
  }, buildReact);
  return { result, seen, log: progress.join('\n'), file: await readFile(join(dir, 'video.tsx'), 'utf8') };
}

describe('the ove-agent loop, with the models scripted', () => {
  it('builds, heals from the design review, is scored by an art director who sees real frames, rewrites from its notes, and is approved', async () => {
    const { result, seen, log, file } = await run('approved', [flawed, fixed, polished]);
    expect(log).toMatch(/Visual review failed/i);                      // the flaw was found by the real review
    expect(log).toMatch(/Visual design review passed/i);               // and healed
    expect(seen.codeCalls, log).toBe(3);                               // the build, the heal, the art director's rewrite
    expect(seen.codeMessages[1]).toMatch(/design review found these issues/);   // the heal was told what the review found
    expect(seen.codeMessages[2]).toMatch(/art director looked at frames/);      // the rewrite was told what the critic said
    expect(seen.critiques, log).toBe(2);
    expect(seen.images.every(count => count >= 3)).toBe(true);         // real stills, one per label
    expect(result.polished, log).toBe(1);
    expect(result.critique).toMatchObject({ score: 9, ready: true });
    expect(file).toContain('#fbbf24');                                 // the file on disk is the polished version
  }, 900_000);

  it('drops a rewrite that fails the design review and keeps the version that passed', async () => {
    const { result, seen, log, file } = await run('dropped', [fixed, tooBig]);
    expect(log).toMatch(/The rewrite did not hold up/);
    expect(seen.critiques).toBe(1);
    expect(result.polished).toBeUndefined();
    expect(result.critique).toMatchObject({ score: 6, ready: false });
    expect(file.trim()).toBe(fixed.trim());                            // back to the version that passed
  }, 900_000);
});
