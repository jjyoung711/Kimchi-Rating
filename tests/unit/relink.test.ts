import { describe, expect, it } from 'vitest';
import { findCatalogMatch, nameMap } from '../../src/state/relink';
import type { CatalogItem, DiaryEntry } from '../../src/domain/types';

const item = (p: Partial<CatalogItem>): CatalogItem => ({ id: 'x', type: 'drama', title: 'X', genres: [], sources: [], ...p }) as unknown as CatalogItem;
const entry = (p: Partial<DiaryEntry>): DiaryEntry =>
  ({ id: 'e', contentType: 'drama', catalogId: null, seasonId: null, title: '', year: null, genres: [], moods: [], watchedOn: [], note: '', ratingHalfSteps: 18, createdAt: '', updatedAt: '', ...p }) as DiaryEntry;

const items = [
  item({ id: 'dots', title: 'Descendants of the Sun', titleKo: '태양의 후예', year: 2016 }),
  item({ id: 'old', title: 'Remake', year: 2010 }),
  item({ id: 'new', title: 'Remake', year: 2020 }),
  item({ id: 'mov', type: 'movie', title: 'Parasite', titleKo: '기생충', year: 2019 }),
];
const m = nameMap(items);

describe('linking hand-typed titles to the title list', () => {
  it('matches the Korean title to the same show', () => {
    expect(findCatalogMatch(entry({ title: '태양의 후예' }), m)?.id).toBe('dots');
  });
  it('matches the English title ignoring case and spacing', () => {
    expect(findCatalogMatch(entry({ title: '  descendants of the  sun ' }), m)?.id).toBe('dots');
  });
  it('needs the same type', () => {
    expect(findCatalogMatch(entry({ title: '기생충' }), m)).toBeNull();
    expect(findCatalogMatch(entry({ title: '기생충', contentType: 'movie' }), m)?.id).toBe('mov');
  });
  it('uses the year to pick between same-name titles, else leaves it alone', () => {
    expect(findCatalogMatch(entry({ title: 'Remake' }), m)).toBeNull();
    expect(findCatalogMatch(entry({ title: 'Remake', year: 2020 }), m)?.id).toBe('new');
  });
});
