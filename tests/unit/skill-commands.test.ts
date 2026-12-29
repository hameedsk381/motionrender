import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

// A composition.json is refused by every one of these commands, so a skill or guide that shows one sends an agent into an error.
const refused = /\b(?:mr|ove|motionrender)\s+(?:dev|make|render|still|review|validate|inspect|captions|thumbnail|polish)\s+(?:\S*\/)?[\w-]+\.json\b/g;
const root = join(__dirname, '../..');
const skills = (folder: string) => readdirSync(join(root, folder)).map(name => ({ name, text: readFileSync(join(root, folder, name, 'SKILL.md'), 'utf8') }));

it('no skill or guide shows a command that refuses the file it is given', () => {
  const guides = readdirSync(join(root, 'packages/cli/guides')).filter(name => name.endsWith('.md')).map(name => ({ name, text: readFileSync(join(root, 'packages/cli/guides', name), 'utf8') }));
  const found = [...skills('packages/cli/skills'), ...skills('.claude/skills'), ...guides].flatMap(({ name, text }) => (text.match(refused) ?? []).map(command => `${name}: ${command}`));
  expect(found).toEqual([]);
});

it('the packaged skills and the ones in this repository are the same', () => {
  const lines = (folder: string) => Object.fromEntries(skills(folder).map(({ name, text }) => [name, text.replace(/\r\n/g, '\n')]));
  expect(lines('packages/cli/skills')).toEqual(lines('.claude/skills'));
});
