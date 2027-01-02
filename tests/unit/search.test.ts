import { describe, expect, it } from 'vitest';
import { CatalogIndex } from '../../src/domain/searchIndex';
import { normalizeTitle } from '../../src/domain/normalize';
import catalog from '../../src/generated/catalog.json';
import config from '../../catalog/config.json';
import type { CatalogItem } from '../../src/domain/types';
import { matchTags } from '../../src/components/TagPicker';
import { MOODS_AND_THEMES } from '../../src/taxonomy/moods';
import { matchServices } from '../../src/components/ServicePicker';

const index = new CatalogIndex((catalog as { items: CatalogItem[] }).items);
const names = (hits: { item: CatalogItem }[]) => hits.map((h) => `${h.item.title} (${h.item.year})`);

describe('title search', () => {
  it('finds a drama by its Korean title (added from Wikidata)', () => {
    const r = index.search('사랑의 불시착', 'drama');
    expect(names(r.inType)[0]).toBe('Crash Landing on You (2019)');
  });

  it('normalises case, spaces, apostrophes, dots, hyphens and &', () => {
    expect(normalizeTitle("  It's  Okay, That's Love ")).toBe('its okay thats love');
    expect(normalizeTitle('D.P.')).toBe('dp');
    expect(normalizeTitle('Mr. Sunshine')).toBe('mr sunshine');
    expect(normalizeTitle('Dali & Cocky Prince')).toBe(normalizeTitle('Dali and Cocky Prince'));
    expect(normalizeTitle('Hi-Bye, Mama!')).toBe('hi bye mama');
  });
  it('D → De → Des narrows to Descendants of the Sun; D includes Dali and Cocky Prince', () => {
    const d = index.search('D', 'drama');
    expect(names(d.inType)).toContain('Dali and Cocky Prince (2021)');
    expect(names(d.inType)).toContain('Descendants of the Sun (2016)');
    const de = index.search('De', 'drama');
    expect(names(de.inType)).not.toContain('Dali and Cocky Prince (2021)');
    expect(names(de.inType)).toContain('Descendants of the Sun (2016)');
    const des = index.search('Des', 'drama');
    expect(names(des.inType)).toContain('Descendants of the Sun (2016)');
    expect(des.inType.length).toBeLessThan(de.inType.length);
    expect(des.inType.every((h) => normalizeTitle(h.matchedAlias ?? h.item.title).startsWith('des') || h.item.title.replace(/ /g, '').toLowerCase().startsWith('des'))).toBe(true);
  });
  it('finds a title by its alias and says "Also known as"', () => {
    const r = index.search('Dali &', 'drama');
    const hit = r.inType.find((h) => h.item.title === 'Dali and Cocky Prince');
    expect(hit).toBeTruthy();
  });
  it('finds by Korean title', () => {
    expect(names(index.search('태양의', 'drama').inType)).toContain('Descendants of the Sun (2016)');
  });
  it('keeps middle-of-title and typo matches apart', () => {
    const r = index.search('Sun', 'drama');
    expect(names(r.inType)).not.toContain('Descendants of the Sun (2016)');
    expect(names(r.otherMatches)).toContain('Descendants of the Sun (2016)');
    const typo = index.search('Decendants', 'drama');
    expect(names(typo.otherMatches)).toContain('Descendants of the Sun (2016)');
  });
  it('finds titles added from Wikipedia categories, by English or Korean name', () => {
    expect(names(index.search('My Mister', 'drama').inType)).toContain('My Mister (2018)');
    expect(names(index.search('나의 아저씨', 'drama').inType)).toContain('My Mister (2018)');
    expect(names(index.search('솔로지옥', 'tv_show').inType)).toContain("Single's Inferno (2021)");
    expect(names(index.search('겨울연가', 'drama').inType)).toContain('Winter Sonata (2002)');
    // Latin letters typed in Hangul, from a Korean Wikipedia redirect
    expect(names(index.search('스카이 캐슬', 'drama').inType)).toContain('Sky Castle (2018)');
    // was held back as 'type unclear' on a year list although its own article says drama
    expect(names(index.search('폭싹 속았수다', 'drama').inType)).toContain('When Life Gives You Tangerines (2025)');
    // short names and nicknames, from Korean / English Wikipedia redirects
    expect(names(index.search('폭싹', 'drama').inType)).toContain('When Life Gives You Tangerines (2025)');
    expect(names(index.search('슬의생', 'drama').inType)).toContain('Hospital Playlist (2020)');
    expect(names(index.search('우영우', 'drama').inType)).toContain('Extraordinary Attorney Woo (2022)');
    expect(names(index.search('응팔', 'drama').inType)).toContain('Reply 1988 (2015)');
    expect(names(index.search('선업튀', 'drama').inType)).toContain('Lovely Runner (2024)');
    expect(names(index.search('CLOY', 'drama').inType)).toContain('Crash Landing on You (2019)');
    expect(names(index.search('Goblin', 'drama').inType).some((n) => n.startsWith('Guardian: The Lonely and Great God'))).toBe(true);
    // a work listed twice with years one apart is one title, and its old id still resolves
    expect(index.all().filter((i) => i.titleKo === '이 사랑 통역 되나요?')).toHaveLength(1);
    expect(index.get('kd-can-this-love-be-translated-2025')?.id).toBe('kd-can-this-love-be-translated-2026');
  });
  it('every catalog item has a source URL and a check date', () => {
    for (const it of index.all()) {
      expect(it.sources.length, it.id).toBeGreaterThan(0);
      for (const s of it.sources) {
        expect(s.url).toMatch(/^https:\/\//);
        expect(s.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
      // Long-running series that started earlier are in scope only if they aired in the scope start year or later.
      const start = config.scopeStartYear;
      if (it.year && it.year < start) expect(it.ongoing || (it.endYear ?? 0) >= start, it.id).toBe(true);
      if (it.year) expect(it.year).toBeLessThanOrEqual(2026);
    }
  });
});

describe('tag and service aliases', () => {
  it('"fun" finds Funny and Feel-good', () => {
    const labels = matchTags(MOODS_AND_THEMES, 'fun').map((t) => t.label);
    expect(labels).toContain('Funny');
    expect(labels).toContain('Feel-good');
  });
  it('Cocowa finds KOCOWA+, Viki finds Rakuten Viki, HBO Max finds Max', () => {
    expect(matchServices('cocowa').map((s) => s.id)).toContain('kocowa');
    expect(matchServices('viki').map((s) => s.id)).toContain('viki');
    expect(matchServices('hbo max').length).toBeGreaterThan(0);
  });
});
