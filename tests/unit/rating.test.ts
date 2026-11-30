import { describe, expect, it } from 'vitest';
import { ariaScore, formatScore, formatScoreOutOf10, kimchiFills, isValidHalfSteps } from '../../src/domain/rating';

describe('Kimchi Rating', () => {
  it('formats half steps', () => {
    expect(formatScore(null)).toBe('Not rated');
    expect(formatScore(0)).toBe('0.0');
    expect(formatScore(1)).toBe('0.5');
    expect(formatScore(15)).toBe('7.5');
    expect(formatScore(20)).toBe('10');
    expect(formatScoreOutOf10(15)).toBe('7.5 / 10');
  });
  it('7.5 shows 7 full, 1 half, 2 empty kimchis', () => {
    expect(kimchiFills(15)).toEqual([1, 1, 1, 1, 1, 1, 1, 0.5, 0, 0]);
    expect(kimchiFills(0)).toEqual(Array(10).fill(0));
    expect(kimchiFills(20)).toEqual(Array(10).fill(1));
  });
  it('reads well for screen readers', () => {
    expect(ariaScore(15)).toBe('7.5 out of 10 kimchis');
  });
  it('only stores integers 0..20', () => {
    expect(isValidHalfSteps(0)).toBe(true);
    expect(isValidHalfSteps(20)).toBe(true);
    expect(isValidHalfSteps(21)).toBe(false);
    expect(isValidHalfSteps(7.5)).toBe(false);
  });
});
