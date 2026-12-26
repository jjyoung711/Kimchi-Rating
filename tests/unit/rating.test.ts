import { describe, expect, it } from 'vitest';
import { ariaScore, clampHalfSteps, formatScore, formatScoreOutOf10, kimchiFills, isValidHalfSteps } from '../../src/domain/rating';

describe('Kimchi Rating', () => {
  it('formats half steps', () => {
    expect(formatScore(null)).toBe('Not rated');
    expect(formatScore(0)).toBe('0.0');
    expect(formatScore(1)).toBe('0.5');
    expect(formatScore(15)).toBe('7.5');
    expect(formatScore(20)).toBe('10');
    expect(formatScoreOutOf10(15)).toBe('7.5 / 10');
    expect(formatScore(14.6)).toBe('7.3');
  });
  it('7.5 shows 7 full, 1 half, 2 empty kimchis', () => {
    expect(kimchiFills(15)).toEqual([1, 1, 1, 1, 1, 1, 1, 0.5, 0, 0]);
    expect(kimchiFills(0)).toEqual(Array(10).fill(0));
    expect(kimchiFills(20)).toEqual(Array(10).fill(1));
  });
  it('reads well for screen readers', () => {
    expect(ariaScore(15)).toBe('7.5 out of 10 kimchis');
  });
  it('only stores 0.1 steps from 0 to 10', () => {
    expect(isValidHalfSteps(0)).toBe(true);
    expect(isValidHalfSteps(20)).toBe(true);
    expect(isValidHalfSteps(21)).toBe(false);
    expect(isValidHalfSteps(7.5)).toBe(false);
    expect(isValidHalfSteps(14.6)).toBe(true);
  });
  it('+0.1 a hundred times walks every step from 0 to 10 with no drift', () => {
    let v = 0;
    for (let i = 1; i <= 100; i++) {
      v = clampHalfSteps(v + 0.2);
      expect(isValidHalfSteps(v)).toBe(true);
      expect(v / 2).toBe(i / 10);
    }
  });
});
