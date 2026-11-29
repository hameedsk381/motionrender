import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// The skills are what an agent copies first, so their examples must hold the design rules the review and `mr guide design` hold:
// colour from a palette (not the indigo, purple and pink every generated video shares), no pure black or white, no text under the floor.
// A bulk edit reverted these once (the 0.12.5 release); this keeps that from happening silently again.
const roots = ['.claude/skills', 'packages/cli/skills'].filter(existsSync);
const skills = roots.flatMap(root => readdirSync(root).filter(name => existsSync(join(root, name, 'SKILL.md'))).map(name => ({ path: join(root, name, 'SKILL.md'), name, text: readFileSync(join(root, name, 'SKILL.md'), 'utf8') })));

describe('design in the skills', () => {
  it('finds the skills', () => { expect(skills.length).toBeGreaterThan(20); });

  it('never offers the generic indigo, purple and pink as colours', () => {
    for (const skill of skills) expect(skill.text, skill.path).not.toMatch(/#(6366f1|8b5cf6|a855f7|ec4899|06b6d4|7c3aed)\b/i);
  });

  it('never sets pure black or white as a colour or background in an example', () => {
    for (const skill of skills) expect(skill.text, skill.path).not.toMatch(/\b(color|background|fill)\s*[:=]\s*['"]#(000|000000|fff|ffffff)['"]/i);
  });

  it('keeps example text at or above the 24 px floor', () => {
    for (const skill of skills) {
      expect(skill.text, skill.path).not.toMatch(/fontSize:\s*(1\d|2[0-3])\b/);
      expect(skill.text, skill.path).not.toMatch(/font-size:\s*(1\d|2[0-3])px/);
    }
  });

  it('points the design skills at the palette and the design guide', () => {
    for (const name of ['ove-react-video', 'ove-motion-graphics']) for (const skill of skills.filter(s => s.name === name)) {
      expect(skill.text, skill.path).toMatch(/palette\(/);
      expect(skill.text, skill.path).toMatch(/Backdrop/);
      expect(skill.text, skill.path).toMatch(/mr guide design/);
    }
  });
});
