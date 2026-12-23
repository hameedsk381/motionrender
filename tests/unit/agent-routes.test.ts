import { describe, expect, it } from 'vitest';
import { agentInstructions } from '../../packages/cli/src/agent-setup';

// The generated agent instructions have one route, code, because a layout made for the content is what a video needs.
describe('agent instructions: the routes', () => {
  const text = agentInstructions();
  const at = (needle: string) => text.indexOf(needle);

  it('has one route, code, and nothing ready-made to assemble', () => {
    expect(text).toMatch(/Every video is its own code/);
    expect(text).toMatch(/no ready-made scenes, blocks or templates/);
    for (const gone of ['explainer.json', 'mr explainer', 'mr plan', '**Composition**']) expect(at(gone), gone).toBe(-1);
  });

  it('tells the agent to take the layout, colours and type from the content', () => {
    expect(text).toMatch(/Let the content decide the layout, the colours and the type/);
    expect(text).toMatch(/must not share a page structure/);
    expect(text).toMatch(/mr init <dir>/);
  });

  it('says the video can be narrated with mr voice', () => {
    expect(text).toMatch(/mr voice/);
    expect(text).toMatch(/Captions/);
  });
});
