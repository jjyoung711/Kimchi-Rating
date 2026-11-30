import { describe, expect, it } from 'vitest';
import { EMPTY_FILTERS, entryMatches, ratingPasses, MIN_RATING_OPTIONS, type FilterState } from '../../src/domain/filters';
import type { DiaryEntry } from '../../src/domain/types';

const e = (p: Partial<DiaryEntry>): DiaryEntry => ({
  id: p.id ?? 'x', contentType: 'drama', catalogId: null, title: 'T', genres: [], moods: [], ratingHalfSteps: null, watchedOn: [], note: '',
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', ...p,
});
const f = (p: Partial<FilterState>): FilterState => ({ ...EMPTY_FILTERS, type: 'all', ...p });

describe('filters', () => {
  it('Any rating includes Not rated; numeric minimum excludes it; 0 counts for 0+', () => {
    expect(ratingPasses(null, null)).toBe(true);
    expect(ratingPasses(null, 0)).toBe(false);
    expect(ratingPasses(0, 0)).toBe(true);
    expect(ratingPasses(14, 15)).toBe(false);
    expect(ratingPasses(15, 15)).toBe(true);
  });
  it('has Any, 0+ … 9.5+ and 10', () => {
    expect(MIN_RATING_OPTIONS[0].label).toBe('Any rating');
    expect(MIN_RATING_OPTIONS[1].label).toBe('0+');
    expect(MIN_RATING_OPTIONS[2].label).toBe('0.5+');
    expect(MIN_RATING_OPTIONS.at(-2)!.label).toBe('9.5+');
    expect(MIN_RATING_OPTIONS.at(-1)!.label).toBe('10');
    expect(MIN_RATING_OPTIONS).toHaveLength(22);
  });
  it('OR inside a group, AND between groups', () => {
    const a = e({ id: 'a', genres: ['comedy'], moods: ['sad'], ratingHalfSteps: 16 });
    const b = e({ id: 'b', genres: ['thriller'], moods: ['funny'], ratingHalfSteps: 10 });
    const both = f({ genres: ['comedy', 'thriller'] });
    expect([a, b].filter((x) => entryMatches(x, both)).map((x) => x.id)).toEqual(['a', 'b']);
    const and = f({ genres: ['comedy', 'thriller'], moods: ['funny'] });
    expect([a, b].filter((x) => entryMatches(x, and)).map((x) => x.id)).toEqual(['b']);
  });
  it('Romantic Comedy is found by Comedy and by Romance', () => {
    const rc = e({ genres: ['romantic_comedy'] });
    expect(entryMatches(rc, f({ genres: ['comedy'] }))).toBe(true);
    expect(entryMatches(rc, f({ genres: ['romance'] }))).toBe(true);
    expect(entryMatches(e({ genres: ['comedy'] }), f({ genres: ['romantic_comedy'] }))).toBe(false);
  });
  it('search matches catalog aliases and Korean title', () => {
    const entry = e({ title: 'Dali and Cocky Prince', catalogId: 'k1' });
    const item = { id: 'k1', type: 'drama', title: 'Dali and Cocky Prince', titleKo: '달리와 감자탕', altTitles: ['Dali & Cocky Prince'], genres: [], sources: [], verification: 'source-listed' } as const;
    const lookup = () => item as never;
    expect(entryMatches(entry, f({ query: 'dali &' }), lookup)).toBe(true);
    expect(entryMatches(entry, f({ query: '달리' }), lookup)).toBe(true);
    expect(entryMatches(entry, f({ query: 'squid' }), lookup)).toBe(false);
  });
});
