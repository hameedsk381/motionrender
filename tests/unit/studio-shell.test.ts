import { describe, expect, it } from 'vitest';
import { parse } from '../../apps/studio/src/router';



describe('studio shell routes', () => {
  it('serves Discover at both aliases and Home at the root', () => {
    expect(parse('#/discover')).toEqual({ name: 'showcase' });
    expect(parse('#/showcase')).toEqual({ name: 'showcase' });
    expect(parse('#/')).toEqual({ name: 'home' });
    expect(parse('')).toEqual({ name: 'home' });
  });

  it('carries the prompt typed on the Home composer into Create', () => {
    expect(parse('#/new?prompt=Launch%20film')).toEqual({ name: 'new', kind: undefined, prompt: 'Launch film' });
  });

  it('keeps editor and production-plan paths stable', () => {
    expect(parse('#/p/abc')).toEqual({ name: 'editor', id: 'abc', tab: 'edit' });
    expect(parse('#/p/abc/plan/shots')).toEqual({ name: 'production', id: 'abc', section: 'shots' });
  });
});
