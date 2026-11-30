import { describe, expect, it } from 'vitest';
import { computeRanks, formatRank } from '../../src/domain/ranking';

const r = (id: string, title: string, score: number | null) => ({ id, title, score });

describe('Top Ranking order', () => {
  it('uses shared ranks for ties: 1, =2, =2, 4', () => {
    const { sorted, ranks } = computeRanks([r('a', 'Zeta', 18), r('b', 'Alpha', 16), r('c', 'Beta', 16), r('d', 'Gamma', 10)]);
    expect(sorted.map((x) => x.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(sorted.map((x) => formatRank(ranks.get(x.id)))).toEqual(['1', '=2', '=2', '4']);
  });
  it('orders ties by title A–Z, then id', () => {
    const { sorted } = computeRanks([r('2', 'same', 10), r('1', 'Same', 10), r('3', 'Apple', 10)]);
    expect(sorted.map((x) => x.id)).toEqual(['3', '1', '2']);
  });
  it('puts Not rated last with rank —, and ranks a real 0', () => {
    const { sorted, ranks } = computeRanks([r('n', 'Aaa', null), r('z', 'Bbb', 0), r('h', 'Ccc', 20)]);
    expect(sorted.map((x) => x.id)).toEqual(['h', 'z', 'n']);
    expect(formatRank(ranks.get('z'))).toBe('2');
    expect(formatRank(ranks.get('n'))).toBe('—');
  });
});
