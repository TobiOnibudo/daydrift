import { describe, expect, it } from 'vitest';

import { fuseRankings } from '../retrieval/hybrid.js';

import { makePlace } from './fixtures.js';
describe('hybrid rank fusion', () => {
  it('promotes agreement and admits lexical-only results without duplicates', () => {
    const a = makePlace({ id: 'a' }),
      b = makePlace({ id: 'b' }),
      c = makePlace({ id: 'c' });
    expect(
      fuseRankings([
        [a, b],
        [c, b, b],
      ]).map((p) => p.id),
    ).toEqual(['b', 'a', 'c']);
  });
  it('accepts an empty branch', () => {
    const p = makePlace({ id: 'p' });
    expect(fuseRankings([[], [p]])).toEqual([p]);
  });
});
