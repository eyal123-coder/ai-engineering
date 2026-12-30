import { describe, expect, it } from 'vitest';
import { rrfDuel, rrfScore } from '../../src/lib/search';

describe('rrfScore', () => {
  it.each([
    [[1, 4], '0.0320'],
    [[1], '0.0164'],
    [[10, 10], '0.0286'],
    [[], '0.0000'],
  ])('ranks %j with k = 60 give %s, as in the chapter', (ranks, expected) => {
    expect(rrfScore(ranks, 60).toFixed(4)).toBe(expected);
  });
});

describe('rrfDuel', () => {
  it('matches the algebra for every slider position: b wins only when k < rank - 2', () => {
    for (let rank = 1; rank <= 10; rank++) {
      for (let k = 1; k <= 60; k++) {
        const expected = k === rank - 2 ? 'tie' : k < rank - 2 ? 'single' : 'both';
        expect(rrfDuel(rank, k).winner, `rank ${rank}, k ${k}`).toBe(expected);
      }
    }
  });
});
