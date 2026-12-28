#!/usr/bin/env node
// Second pass over Korean Wikipedia, to catch titles that have no English Wikipedia article.
//
// 1. Collect article titles from Korean Wikipedia categories: TV programmes by start year
//    ("2023년 시작한 대한민국의 텔레비전 프로그램"), dramas by network and genre, variety / reality /
//    game / talk / food / travel shows, Korean films ("대한민국의 영화 작품", "2023년 영화"), Korean YouTubers.
// 2. Read each article's categories (Korean Wikipedia) and its Wikidata item.
// 3. Keep a title only when it is a South Korean work (a "대한민국의 …" category, or Wikidata country
//    of origin = South Korea; never when Wikidata names other countries only), its type is clear from its
//    categories, its year is in scope, and it has an English title from one of:
//      the linked English Wikipedia article, the Wikidata English label, or "영어: …" in the article's
//    first paragraph. YouTube channels also need an official channel id (Wikidata P2397).
// Output: scripts/catalog/raw/kowiki-categories.json, read by build.mjs. Re-runnable (cached).
//
//   NODE_USE_ENV_PROXY=1 node scripts/catalog/collect-kowiki-categories.mjs
//
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { CONFIG, RAW_DIR, hasHangul } from './lib.mjs';

const UA = 'KimchiRatingCatalog/1.0 (offline catalog build; low volume)';
const OUT = path.join(RAW_DIR, 'kowiki-categories.json');
const CHECKED = new Date().toISOString().slice(0, 10);
const START = CONFIG.scopeStartYear;
const THIS_YEAR = Number(CHECKED.slice(0, 4));
const SOUTH_KOREA = 'Q884';
const KO = 'ko.wikipedia.org';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(host, params) {
  const body = new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params });
  for (let i = 0; i < 16; i++) {
    try {
      const res = await fetch(`https://${host}/w/api.php`, { method: 'POST', body, headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' } });
      if (res.ok) {
        const j = await res.json();
        if (!j.error) return j;
        if (j.error.code !== 'maxlag') throw new Error(j.error.info);
      } else process.stderr.write(`[HTTP ${res.status} ${host}] `);
    } catch (e) {
      if (!/fetch failed/.test(e.message)) throw e;
    }
    await sleep(Math.min(90000, 6000 * (i + 1)));
  }
  throw new Error('request failed: ' + host + ' ' + JSON.stringify(params).slice(0, 160));
}

async function members(cat, type) {
  const out = [];
  let cont = {};
  while (cont) {
    const j = await api(KO, { action: 'query', list: 'categorymembers', cmtitle: '분류:' + cat, cmtype: type, cmnamespace: type === 'page' ? '0' : '14', cmlimit: '500', ...cont });
    out.push(...j.query.categorymembers.map((m) => m.title.replace(/^분류:/, '')));
    cont = j.continue ?? null;
    await sleep(600);
  }
  return out;
}

const CACHE = process.env.CATALOG_CACHE_KO || path.join(os.tmpdir(), 'kimchi-kowiki-cache.json');
const cache = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, 'utf8')) : {};
const saveCache = () => fs.writeFileSync(CACHE, JSON.stringify(cache));

// ---------- 1. Category crawl ----------
const SEEDS = [];
for (let y = START; y <= THIS_YEAR; y++) {
  SEEDS.push({ cat: `${y}년 시작한 대한민국의 텔레비전 프로그램`, depth: 0 });
  SEEDS.push({ cat: `${y}년 영화`, depth: 1 });
}
for (const c of ['네트워크별 대한민국의 텔레비전 드라마', '대한민국의 장르별 텔레비전 드라마']) SEEDS.push({ cat: c, depth: 2, subcatsOnly: true });
for (const c of [
  '대한민국의 텔레비전 드라마', '대한민국의 텔레비전 미니시리즈', '대한민국의 텔레비전 시트콤', '대한민국의 웹드라마',
  '대한민국의 텔레비전 버라이어티 쇼', '대한민국의 리얼리티 텔레비전 프로그램', '대한민국의 텔레비전 게임 쇼', '대한민국의 텔레비전 토크 쇼',
  '대한민국의 음식 텔레비전 프로그램', '대한민국의 여행 텔레비전 프로그램', '대한민국의 육아 텔레비전 프로그램', '대한민국의 코미디 텔레비전 프로그램',
  '대한민국의 영화 작품', '대한민국의 독립 영화 작품',
]) SEEDS.push({ cat: c, depth: 0 });
SEEDS.push({ cat: '대한민국의 유튜버', depth: 1 });

const SKIP_SUBCAT = /목록|틀|감독|각본가|배우|인물|출연자|진행자|에피소드|시즌|등장인물|음반|노래|사운드트랙|단편|어린이|애니메이션|뉴스|라디오/;
// REFRESH=1 crawls the categories again (to pick up new titles); only new articles are read below.
const pages = new Set(cache.pages ?? []);
if (!cache.pages || process.env.REFRESH) {
  const seen = new Set();
  const crawl = async (cat, depth, subcatsOnly) => {
    if (seen.has(cat)) return;
    seen.add(cat);
    if (!subcatsOnly) for (const p of await members(cat, 'page')) pages.add(p);
    if (depth > 0) for (const s of await members(cat, 'subcat')) if (!SKIP_SUBCAT.test(s)) await crawl(s, depth - 1, false);
    process.stdout.write(`\rcategories ${seen.size}, articles ${pages.size}   `);
  };
  for (const s of SEEDS) await crawl(s.cat, s.depth, s.subcatsOnly);
  cache.pages = [...pages];
  saveCache();
}
console.log('\narticles', pages.size);

// ---------- 2. Article categories ----------
const titles = [...pages].filter((t) => !/목록|에피소드|\(시즌 ?\d+\)|^\d{4}년 (대한민국의 )?(영화|텔레비전)/.test(t)).sort();
const catsOf = new Map(Object.entries(cache.catsOf ?? {}));
cache.catsTried ??= Object.keys(cache.catsOf ?? {});
const tried = new Set(cache.catsTried);
const catTodo = titles.filter((t) => !tried.has(t) && !catsOf.has(t));
if (catTodo.length) {
  for (let i = 0; i < catTodo.length; i += 50) {
    const batch = catTodo.slice(i, i + 50);
    cache.catsTried.push(...batch);
    let cont = {};
    while (cont) {
      const j = await api(KO, { action: 'query', titles: batch.join('|'), prop: 'categories', clshow: '!hidden', cllimit: 'max', redirects: '1', ...cont });
      for (const p of j.query.pages ?? []) {
        if (p.missing) continue;
        catsOf.set(p.title, [...(catsOf.get(p.title) ?? []), ...(p.categories ?? []).map((c) => c.title.replace(/^분류:/, ''))]);
      }
      cont = j.continue?.clcontinue ? j.continue : null;
      await sleep(500);
    }
    process.stdout.write(`\rcategories read ${Math.min(i + 50, catTodo.length)}/${catTodo.length}   `);
  }
  cache.catsOf = Object.fromEntries(catsOf);
  saveCache();
}
console.log();

// ---------- 3. Wikidata ----------
// Only articles that Korean Wikipedia files under a South Korean category (the year categories also hold
// films from every other country).
const articles = [...catsOf.keys()].filter((a) => !/목록|^\d{4}년 (대한민국의 )?(영화|텔레비전)/.test(a) && catsOf.get(a).some((c) => /대한민국|유튜버/.test(c)));
console.log('South Korean articles', articles.length);
const wd = new Map(Object.entries(cache.wd ?? {}));
cache.wdDone ??= [];
const done = new Set(cache.wdDone);
const todo = articles.filter((a) => !done.has(a));
for (let i = 0; i < todo.length; i += 25) {
  const batch = todo.slice(i, i + 25);
  const j = await api('www.wikidata.org', { action: 'wbgetentities', sites: 'kowiki', titles: batch.join('|'), props: 'labels|claims|sitelinks', languages: 'ko|en', sitefilter: 'kowiki|enwiki' });
  for (const e of Object.values(j.entities ?? {})) {
    const t = e.sitelinks?.kowiki?.title;
    if (t && e.id) wd.set(t, { id: e.id, labels: e.labels, sitelinks: e.sitelinks, claims: Object.fromEntries(['P31', 'P495', 'P577', 'P580', 'P582', 'P2397'].map((p) => [p, e.claims?.[p] ?? []])) });
  }
  cache.wdDone.push(...batch);
  if ((i / 25) % 8 === 0) { cache.wd = Object.fromEntries(wd); saveCache(); }
  process.stdout.write(`\rwikidata ${Math.min(i + 25, todo.length)}/${todo.length}   `);
  await sleep(1500);
}
cache.wd = Object.fromEntries(wd);
saveCache();
console.log();

// ---------- 4. Decide type / year ----------
const ids = (e, p) => (e?.claims?.[p] ?? []).map((c) => c.mainsnak?.datavalue?.value?.id ?? c.mainsnak?.datavalue?.value).filter(Boolean);
const times = (e, p) => (e?.claims?.[p] ?? []).map((c) => c.mainsnak?.datavalue?.value?.time).filter(Boolean)
  .map((t) => t.replace(/^\+/, '').slice(0, 10).replace(/-00/g, '-01')).sort();
const yearsIn = (cats, re) => cats.map((c) => re.exec(c)?.[1]).filter(Boolean).map(Number);
const EXCLUDE = /애니메이션|어린이|뉴스|시사교양|다큐멘터리|교육 텔레비전|라디오|단편 영화|텔레비전 영화|시상식|특집/;
const SHOW = /예능|버라이어티|리얼리티|게임 쇼|토크 쇼|음식 텔레비전|여행 텔레비전|육아 텔레비전|코미디 텔레비전 프로그램|오디션|서바이벌 프로그램|음악 프로그램|스포츠 텔레비전 프로그램/;
const DRAMA = /드라마|시트콤|미니시리즈/;
const stripKo = (t) => t.replace(/\s*\([^)]*\)\s*$/, '').trim();
const stripEn = (t) => t.replace(/\s*\((?:[^()]*\b(?:TV|television|film|series|program|programme|show|drama|variety|web|South Korean|Korean|\d{4})\b[^()]*)\)\s*$/i, '').trim();

const picked = [];
const reasons = {};
const why = (r) => (reasons[r] = (reasons[r] ?? 0) + 1);
for (const article of articles) {
  const cats = catsOf.get(article) ?? [];
  const e = wd.get(article);
  const countries = ids(e, 'P495');
  const skCat = cats.some((c) => /대한민국/.test(c));
  const youtube = cats.some((c) => /유튜버/.test(c));
  let type;
  if (youtube) {
    type = 'youtube';
    if (!skCat && !['P495', 'P17', 'P27'].some((p) => ids(e, p).includes(SOUTH_KOREA))) { why('not Korean'); continue; }
  } else {
    if (countries.length ? !countries.includes(SOUTH_KOREA) : !skCat) { why('not a South Korean work'); continue; }
    if (cats.some((c) => EXCLUDE.test(c))) { why('animation / children / news / documentary / short'); continue; }
    const filmYears = yearsIn(cats, /^(\d{4})년 영화$/);
    const isFilm = filmYears.length > 0 || cats.some((c) => /영화 작품$|대한민국의 .*영화$/.test(c));
    const isTv = cats.some((c) => /텔레비전|드라마|예능|시트콤|웹드라마/.test(c) && !/영화$/.test(c));
    if (isFilm && !isTv) type = 'movie';
    else if (isTv && !isFilm) {
      const show = cats.some((c) => SHOW.test(c));
      const drama = cats.some((c) => DRAMA.test(c) && !SHOW.test(c) && !/영화$/.test(c));
      if (show && !drama) type = 'tv_show';
      else if (drama && !show) type = 'drama';
      else if (drama && show) type = cats.some((c) => /의 텔레비전 드라마$/.test(c)) ? 'drama' : 'tv_show';
      else { why('TV type unclear'); continue; }
    } else { why(isFilm ? 'both film and TV' : 'not a film or TV programme'); continue; }
  }

  let year, endYear, releaseDate;
  if (type !== 'youtube') {
    const start = times(e, 'P580')[0] ?? times(e, 'P577')[0];
    const end = times(e, 'P582').at(-1);
    const catYear = type === 'movie' ? yearsIn(cats, /^(\d{4})년 영화$/) : yearsIn(cats, /^(\d{4})년 시작한 대한민국의 텔레비전 프로그램$/);
    year = catYear.length ? Math.min(...catYear) : start ? Number(start.slice(0, 4)) : undefined;
    if (start && Number(start.slice(0, 4)) === year && !/-01-01$/.test(start)) releaseDate = start;
    if (type !== 'movie') {
      const ends = yearsIn(cats, /^(\d{4})년 종료한 대한민국의 텔레비전 프로그램$/);
      endYear = ends.length ? Math.max(...ends) : end ? Number(end.slice(0, 4)) : undefined;
    }
    if (!year) { why('no year'); continue; }
    if (year > THIS_YEAR || (releaseDate && releaseDate > CHECKED)) { why('not released yet'); continue; }
    if (year < START && !((endYear ?? 0) >= START)) { why('before scope start'); continue; }
  }

  const channelId = ids(e, 'P2397').find((x) => typeof x === 'string' && /^UC[\w-]{22}$/.test(x));
  if (type === 'youtube' && !channelId) { why('YouTube channel id not on Wikidata'); continue; }

  const koLabel = e?.labels?.ko?.value;
  const titleKo = stripKo(hasHangul(koLabel) ? koLabel : article);
  const enWiki = e?.sitelinks?.enwiki?.title;
  const enLabel = e?.labels?.en?.value;
  let title, titleSource;
  const stripAny = (t) => (type === 'youtube' ? t.replace(/\s*\([^)]*\)\s*$/, '').trim() : stripEn(t));
  if (enWiki) { title = stripAny(enWiki); titleSource = 'https://en.wikipedia.org/wiki/' + encodeURIComponent(enWiki.replace(/ /g, '_')); }
  else if (enLabel && !hasHangul(enLabel)) { title = stripEn(enLabel); titleSource = e && 'https://www.wikidata.org/wiki/' + e.id; if (type === 'youtube') title = stripAny(enLabel); }
  picked.push({ article, type, title, titleSource, titleKo, year, endYear, releaseDate, channelId, origin: ids(e, 'P31').includes('Q5') ? 'korean_creator' : 'korean_broadcaster_or_brand', wikidata: e?.id });
}

// ---------- 5. English title from the article's first paragraph ("영어: …") ----------
const needEn = picked.filter((p) => !p.title);
const lead = new Map(Object.entries(cache.lead ?? {}));
const leadTodo = needEn.map((p) => p.article).filter((a) => !lead.has(a));
for (let i = 0; i < leadTodo.length; i += 20) {
  const batch = leadTodo.slice(i, i + 20);
  const j = await api(KO, { action: 'query', prop: 'extracts', exintro: '1', explaintext: '1', exlimit: '20', exchars: '600', titles: batch.join('|') });
  for (const p of j.query.pages ?? []) lead.set(p.title, p.extract ?? '');
  for (const a of batch) if (!lead.has(a)) lead.set(a, '');
  if ((i / 20) % 10 === 0) { cache.lead = Object.fromEntries(lead); saveCache(); }
  process.stdout.write(`\rfirst paragraphs ${Math.min(i + 20, leadTodo.length)}/${leadTodo.length}   `);
  await sleep(700);
}
cache.lead = Object.fromEntries(lead);
saveCache();
console.log();
for (const p of needEn) {
  const m = /영어\s*[:：]\s*([A-Za-z0-9][^,;()\n《》「」]{0,80}?)\s*(?:[,;)\n]|$)/.exec(lead.get(p.article) ?? '');
  if (m && !hasHangul(m[1])) { p.title = m[1].replace(/[\s.]+$/, '').trim(); p.titleSource = 'https://ko.wikipedia.org/wiki/' + encodeURIComponent(p.article.replace(/ /g, '_')); }
}

const items = [];
for (const p of picked) {
  if (!p.title) {
    // No English title on any source: publish under its Korean title rather than leave it out or make one up.
    if (p.type !== 'youtube') why('published under its Korean title (no English title on a source)');
    p.title = p.titleKo;
    p.titleSource = 'https://ko.wikipedia.org/wiki/' + encodeURIComponent(p.article.replace(/ /g, '_'));
  }
  items.push({
    type: p.type, title: p.title, titleKo: p.titleKo !== p.title ? p.titleKo : undefined,
    year: p.year, endYear: p.endYear && p.endYear !== p.year ? p.endYear : undefined, releaseDate: p.releaseDate,
    kowiki: 'https://ko.wikipedia.org/wiki/' + encodeURIComponent(p.article.replace(/ /g, '_')),
    englishTitleSource: p.titleSource,
    ...(p.wikidata ? { wikidata: 'https://www.wikidata.org/wiki/' + p.wikidata } : {}),
    ...(p.type === 'youtube' ? { channelId: p.channelId, origin: p.origin } : {}),
  });
}
fs.writeFileSync(OUT, JSON.stringify({ checkedAt: CHECKED, seeds: SEEDS.map((s) => s.cat), skipped: reasons, count: items.length, items }, null, 1) + '\n');
console.log('kept', items.length, items.reduce((a, x) => ((a[x.type] = (a[x.type] ?? 0) + 1), a), {}));
console.log('skipped', reasons);
