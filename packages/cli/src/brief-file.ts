// The brief beside a video: brief.md in the same folder as video.tsx. `mr make`, `mr review` and `mr render --batch` hold the film to what it lists under
// "## Must have"; see brief.ts in @ove/core for what a line may say.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { parseBrief, type BriefLine, type BriefResult, type Composition } from '@ove/core';

export const briefFileFor = (source: string): string => join(dirname(resolve(source)), 'brief.md');

/** The brief's lines with this video's props filled in, or undefined when there is no brief.md or it lists nothing. */
export async function loadBrief(source: string, composition: Composition): Promise<BriefLine[] | undefined> {
  const file = briefFileFor(source); if (!existsSync(file)) return undefined;
  const component = composition.scenes.flatMap(scene => scene.layers as { type: string; props?: Record<string, unknown> }[]).find(layer => layer.type === 'react');
  const lines = parseBrief(await readFile(file, 'utf8'), component?.props ?? {});
  return lines?.length ? lines : undefined;
}

/** What a report says about the brief. The lines that were missed are among the review's errors. */
export function briefReport(brief: BriefResult): string[] {
  const checked = brief.met.length + brief.missed.length;
  return [`Brief: ${brief.met.length} of ${checked} checked line${checked === 1 ? '' : 's'} met`, ...(brief.unchecked.length ? ['  Not checked, look for yourself:', ...brief.unchecked.map(line => `  - ${line}`)] : [])];
}
