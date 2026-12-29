import { describe, expect, it } from 'vitest';
import { ActorIndex } from '../../src/domain/actorIndex';
import castFile from '../../src/generated/cast.json';
import catalog from '../../src/generated/catalog.json';
// @ts-expect-error plain script without types
import { castLinks } from '../../scripts/catalog/cast-parse.mjs';

describe('search by actor', () => {
  const ix = new ActorIndex({
    ids: ['a', 'b', 'c'],
    people: [
      { id: 'Q1', en: 'Kim Soo-hyun', ko: '김수현', in: [0, 1] },
      { id: 'Q2', en: 'Kim Soo-hyun', ko: '김수현', in: [2] },
      { id: 'Q3', en: 'Lee Ji-eun', ko: '이지은', aka: ['IU', '아이유'], in: [1] },
      { id: 'Q4', en: 'Kim Sun', in: [0] },
      { id: 'Q5', en: 'Kim Sun-a', ko: '김선아', in: [2] },
    ],
  });
  it('finds one actor by English, Korean, stage name, spacing and name order', () => {
    for (const q of ['Lee Ji-eun', 'lee jieun', 'Ji-eun Lee', '이지은', 'IU', '아이유']) expect(ix.search(q).actor?.id).toBe('Q3');
    expect(ix.search('IU').actor?.titleIds).toEqual(['b']);
  });
  it('lets the user choose between namesakes, busiest first', () => {
    const r = ix.search('김수현');
    expect(r.actor).toBeNull();
    expect(r.others.map((a) => a.id)).toEqual(['Q1', 'Q2']);
    expect(ix.search('Kim Soo-hyun', 'Q2').actor?.id).toBe('Q2');
  });
  it('keeps longer names in reach, forgives a typo, and matches nothing on empty text', () => {
    const r = ix.search('Kim Sun');
    expect(r.actor?.id).toBe('Q4');
    expect(r.others.map((a) => a.id)).toEqual(['Q5']);
    expect(ix.search('Lee Ji-eum').actor?.id).toBe('Q3');
    expect(ix.search('  ')).toEqual({ actor: null, others: [] });
    expect(ix.search('zzzzzzz')).toEqual({ actor: null, others: [] });
  });
});

describe('cast list parser', () => {
  it('takes actors, not characters, crew or prose', () => {
    expect(castLinks([
      '{{Infobox television', '| starring = {{ubl|[[Gong Yoo]]|[[Kim Go-eun]]}}', '| composer = [[Nam Hye-seung]]', '}}',
      '==Cast==', '===Main===', '* [[Gong Yoo]] as Kim Shin / [[Goblin]]<ref>[[The Korea Herald]]</ref>', ': likes [[IU]]',
      '* {{ill|Han Seo-jin|ko|한서진 (2008년)|lt=x}} as young [[Eun-tak]]', '==Production==', '* [[Lee Eung-bok]]',
    ].join('\n'), 'en')).toEqual(['en|Gong Yoo', 'en|Kim Go-eun', 'ko|한서진 (2008년)']);
    expect(castLinks([
      '== 등장인물 ==', '* [[공유 (배우)|공유]]: [[김신]] 역 - 무신', '* [[김고은]]: 지은탁 역(아역: [[한서진]]) - 신부', '* 저승사자 : [[이동욱]]',
      '== 제작진 ==', '* [[이응복]]',
    ].join('\n'), 'ko')).toEqual(['ko|공유 (배우)', 'ko|김고은', 'ko|한서진', 'ko|이동욱']);
  });
});

describe('published cast data', () => {
  const titles = new Map((catalog as unknown as { items: { id: string; title: string }[] }).items.map((i) => [i.id, i.title]));
  const ix = new ActorIndex(castFile);
  it('points only at published titles', () => {
    expect(castFile.ids.filter((id) => !titles.has(id))).toEqual([]);
  });
  it('knows well-known filmographies in both languages', () => {
    for (const [q, want] of [['Gong Yoo', 'Train to Busan'], ['공유', 'Train to Busan'], ['Song Kang-ho', 'Parasite'], ['Son Ye-jin', 'Crash Landing on You']]) {
      const r = ix.search(q);
      const a = r.actor ?? r.others[0];
      expect(a.titleIds.map((id) => titles.get(id))).toContain(want);
    }
  });
});
