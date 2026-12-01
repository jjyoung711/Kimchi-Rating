#!/usr/bin/env node
// Widens the catalog beyond the Wikipedia list pages, using English Wikipedia categories + Wikidata.
//
// 1. Collect article titles from English Wikipedia categories for South Korean TV series (by debut
//    year and by genre), variety / reality / music / talk shows, Korean-language TV shows, and
//    South Korean films (by year and by genre).
// 2. For each article read its (non-hidden) categories from Wikipedia and its Wikidata item.
// 3. Keep a title only when
//      - it is a South Korean work (Wikidata country of origin = South Korea, or a "South Korean …"
//        category on Wikipedia when Wikidata gives no country; never when Wikidata names other countries only),
//      - its type is clear from its Wikipedia categories / Wikidata class (drama, variety/reality show, film),
//      - its first year is the scope start (catalog/config.json) or later (or it started earlier and was still airing then), and it has
//        already started by the research date.
//    Korean titles come from the Wikidata Korean label or the linked Korean Wikipedia article.
// Output: scripts/catalog/raw/wikipedia-categories.json, read by build.mjs. Re-runnable.
//
//   NODE_USE_ENV_PROXY=1 node scripts/catalog/collect-wikipedia-categories.mjs
//
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { CONFIG, RAW_DIR, hasHangul } from './lib.mjs';

const UA = 'KimchiRatingCatalog/1.0 (offline catalog build; low volume)';
const OUT = path.join(RAW_DIR, 'wikipedia-categories.json');
const CHECKED = new Date().toISOString().slice(0, 10);
const START = CONFIG.scopeStartYear;
const END_DATE = CHECKED;
const SOUTH_KOREA = 'Q884';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(host, params) {
  const body = new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params });
  for (let i = 0; i < 14; i++) {
    let res;
    try {
      res = await fetch(`https://${host}/w/api.php`, { method: 'POST', body, headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' } });
    } catch (e) {
      console.warn('network error, retrying:', e.cause?.code ?? e.message);
      await sleep(5000 * (i + 1));
      continue;
    }
    if (res.ok) {
      const j = await res.json();
      if (!j.error) return j;
      if (j.error.code !== 'maxlag') throw new Error(j.error.info);
    } else process.stderr.write(`[HTTP ${res.status} ${host}] `);
    await sleep(Math.min(90000, 6000 * (i + 1)));
  }
  throw new Error('request failed: ' + JSON.stringify(params).slice(0, 200));
}

async function members(cat, type) {
  const out = [];
  let cont = {};
  while (cont) {
    const j = await api('en.wikipedia.org', { action: 'query', list: 'categorymembers', cmtitle: 'Category:' + cat, cmtype: type, cmnamespace: type === 'page' ? '0' : '14', cmlimit: '500', ...cont });
    out.push(...j.query.categorymembers.map((m) => m.title.replace(/^Category:/, '')));
    cont = j.continue ?? null;
    await sleep(600);
  }
  return out;
}

const SKIP_SUBCAT = /posters|logos|title cards|video covers|images|episodes|characters|^lists|lists of|stubs|seasons|remade|non-south korean|based on non|spinoffs|by studio|by production location|by network|original programming|by decade|by century|works by|people|actors|hosts|winners|contestants|members|albums|songs|soundtracks|music videos|templates|wikiproject/i;
const SEEDS = [];
for (let y = START; y <= Number(CHECKED.slice(0, 4)); y++) {
  SEEDS.push({ cat: `${y} South Korean television series debuts`, depth: 0 });
  SEEDS.push({ cat: `${y} South Korean films`, depth: 0 });
}
for (const c of ['South Korean television series by genre', 'South Korean films by genre']) SEEDS.push({ cat: c, depth: 2, subcatsOnly: true });
for (const c of [
  'South Korean variety television shows', 'South Korean music television shows', 'South Korean television talk shows',
  'Korean-language television shows', 'South Korean pre-produced television series', 'South Korean independent films', 'South Korean reality television series', 'South Korean game shows', 'South Korean cooking television series', 'South Korean travel television series',
]) SEEDS.push({ cat: c, depth: 0 });

// Intermediate results are cached so an interrupted run (rate limits) can resume.
const CACHE = process.env.CATALOG_CACHE || path.join(os.tmpdir(), 'kimchi-catalog-cache.json');
const cache = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, 'utf8')) : {};
const saveCache = () => fs.writeFileSync(CACHE, JSON.stringify(cache));

// ---------- 1. Category crawl ----------
const pages = new Set(cache.pages ?? []);
const seenCats = new Set();
async function crawl(cat, depth, subcatsOnly) {
  if (seenCats.has(cat)) return;
  seenCats.add(cat);
  if (!subcatsOnly) for (const p of await members(cat, 'page')) pages.add(p);
  if (depth > 0) {
    for (const s of await members(cat, 'subcat')) {
      if (SKIP_SUBCAT.test(s)) continue;
      if (/animated|children|news|anime/i.test(s)) continue;
      await crawl(s, depth - 1, false);
    }
  }
  process.stdout.write(`\rcategories ${seenCats.size}, articles ${pages.size}   `);
}
if (!cache.pages) {
  for (const s of SEEDS) await crawl(s.cat, s.depth, s.subcatsOnly);
  cache.pages = [...pages];
  saveCache();
}
console.log('articles', pages.size);

// ---------- 2. Article categories (Wikipedia) ----------
const titles = [...pages].filter((t) => !/^List of|^Lists of|\(season \d+\)|season \d+\)$|episodes\)?$/i.test(t)).sort();
const catsOf = new Map(Object.entries(cache.catsOf ?? {})); // article (after redirects) -> categories
const canonical = new Map(); // crawled title -> article title
for (let i = 0; i < titles.length && !cache.catsOf; i += 50) {
  const batch = titles.slice(i, i + 50);
  let cont = {};
  while (cont) {
    const j = await api('en.wikipedia.org', { action: 'query', titles: batch.join('|'), prop: 'categories', clshow: '!hidden', cllimit: 'max', redirects: '1', ...cont });
    for (const r of j.query.redirects ?? []) canonical.set(r.from, r.to);
    for (const p of j.query.pages ?? []) {
      if (p.missing) continue;
      const cur = catsOf.get(p.title) ?? [];
      for (const c of p.categories ?? []) cur.push(c.title.replace(/^Category:/, ''));
      catsOf.set(p.title, cur);
    }
    cont = j.continue && j.continue.clcontinue ? j.continue : null;
    await sleep(500);
  }
  process.stdout.write(`\rcategories read ${Math.min(i + 50, titles.length)}/${titles.length}   `);
}
if (!cache.catsOf) { cache.catsOf = Object.fromEntries(catsOf); saveCache(); }
console.log();

// ---------- 3. Wikidata items ----------
const articles = [...catsOf.keys()];
const wd = new Map(Object.entries(cache.wd ?? {})); // article -> entity
cache.wdDone ??= [];
const done = new Set(cache.wdDone);
const todo = articles.filter((a) => !done.has(a));
for (let i = 0; i < todo.length; i += 25) {
  const batch = todo.slice(i, i + 25);
  const j = await api('www.wikidata.org', { action: 'wbgetentities', sites: 'enwiki', titles: batch.join('|'), props: 'labels|claims|sitelinks', languages: 'ko|en', sitefilter: 'kowiki|enwiki' });
  for (const e of Object.values(j.entities ?? {})) {
    const t = e.sitelinks?.enwiki?.title;
    if (t && e.id) wd.set(t, { id: e.id, labels: e.labels, sitelinks: e.sitelinks, claims: Object.fromEntries(['P31', 'P495', 'P577', 'P580', 'P582'].map((p) => [p, e.claims?.[p] ?? []])) });
  }
  cache.wdDone.push(...batch);
  if ((i / 25) % 8 === 0) { cache.wd = Object.fromEntries(wd); saveCache(); }
  process.stdout.write(`\rwikidata ${Math.min(i + 25, todo.length)}/${todo.length}   `);
  await sleep(1500);
}
cache.wd = Object.fromEntries(wd);
saveCache();
console.log();

// ---------- 4. Decide ----------
const ids = (e, p) => (e?.claims?.[p] ?? []).map((c) => c.mainsnak?.datavalue?.value?.id).filter(Boolean);
const times = (e, p) => (e?.claims?.[p] ?? []).map((c) => c.mainsnak?.datavalue?.value?.time).filter(Boolean)
  .map((t) => t.replace(/^\+/, '').slice(0, 10).replace(/-00/g, '-01')).sort();
const FILM_CLASSES = new Set(['Q11424', 'Q24869', 'Q202866', 'Q93204', 'Q229390', 'Q20650540', 'Q622548']);
const TV_EXCLUDE = /animated|children's television|television news|television specials|award ceremonies|television episodes|short films|music festivals|concert|radio/i;
const SHOW = /variety|reality|talk show|game show|talent show|competition|quiz|music television shows|music chart|television news/i;
const DRAMA = /television dramas$|drama television series|romance television series|romantic comedy television series|comedy-drama|melodrama|sitcom|thriller television|horror television|mystery television|fantasy television|crime television|legal television|medical television|historical television|political television|black comedy television|webtoons|action television series|revenge television|school television|workplace television|boys' love television|police procedural|espionage television|speculative fiction television|science fiction television|suspense television|anthology television|military television|prison television|adventure television|serial drama|television series based on (?:South Korean )?(?:novels|manhwa|webtoons|web novels)/i;
const LIGHT_SHOW = /cooking television|travel television|documentary television/i;
const strip = (t) => t.replace(/\s*\((?:[^()]*\b(?:TV|television|film|series|program|programme|show|drama|variety|web|South Korean|Korean|\d{4})\b[^()]*)\)\s*$/i, '').trim();

const items = [];
const reasons = {};
const why = (r) => (reasons[r] = (reasons[r] ?? 0) + 1);
for (const article of articles) {
  const cats = catsOf.get(article) ?? [];
  const e = wd.get(article);
  const countries = ids(e, 'P495');
  const skCat = cats.some((c) => /South Korean/.test(c));
  if (countries.length ? !countries.includes(SOUTH_KOREA) : !skCat) { why('not a South Korean work'); continue; }
  const p31 = ids(e, 'P31');
  const filmCatYears = cats.map((c) => /^(\d{4}) South Korean films$/.exec(c)?.[1]).filter(Boolean).map(Number);
  const isFilm = p31.some((q) => FILM_CLASSES.has(q)) || filmCatYears.length > 0 || cats.some((c) => /South Korean .*films$/.test(c));
  const isTv = cats.some((c) => /television|TV series|web series/i.test(c) && !/television films/i.test(c));
  let type;
  if (isFilm && !isTv) type = 'movie';
  else if (isTv && !isFilm) {
    if (cats.some((c) => TV_EXCLUDE.test(c)) || p31.includes('Q581714') /* animated series */) { why('animated / children / news / special'); continue; }
    const show = cats.some((c) => SHOW.test(c));
    const drama = cats.some((c) => DRAMA.test(c) && !SHOW.test(c));
    const networkDrama = cats.some((c) => /television dramas$/i.test(c));
    if (show && (!drama || !networkDrama)) type = 'tv_show';
    else if (drama) type = 'drama';
    else if (cats.some((c) => LIGHT_SHOW.test(c))) type = 'tv_show';
    else { why(show ? 'both drama and show categories' : 'TV type unclear'); if (process.env.DEBUG_TYPES) console.log('UNCLEAR', article, '|', cats.filter((c) => SHOW.test(c) || DRAMA.test(c)).join('; ')); continue; }
  } else { why(isFilm ? 'both film and TV categories' : 'not a film or TV series'); continue; }
  if (p31.includes('Q24862') || cats.some((c) => /short films/i.test(c))) { why('short film'); continue; }

  // Years
  const debutYears = cats.map((c) => /^(\d{4}) South Korean television series debuts$/.exec(c)?.[1]).filter(Boolean).map(Number);
  const endYears = cats.map((c) => /^(\d{4}) South Korean television series endings$/.exec(c)?.[1]).filter(Boolean).map(Number);
  const start = times(e, 'P580')[0] ?? times(e, 'P577')[0];
  const end = times(e, 'P582').at(-1);
  let year, releaseDate, endYear;
  if (type === 'movie') {
    year = filmCatYears.length ? Math.min(...filmCatYears) : start ? Number(start.slice(0, 4)) : undefined;
    if (start && Number(start.slice(0, 4)) === year) releaseDate = start;
  } else {
    year = debutYears.length ? Math.min(...debutYears) : start ? Number(start.slice(0, 4)) : undefined;
    if (start && Number(start.slice(0, 4)) === year) releaseDate = start;
    endYear = endYears.length ? Math.max(...endYears) : end ? Number(end.slice(0, 4)) : undefined;
  }
  if (!year) { why('no year'); continue; }
  if (year > Number(END_DATE.slice(0, 4)) || (releaseDate && releaseDate > END_DATE)) { why('not released yet'); continue; }
  if (year < START && !((endYear ?? 0) >= START)) { why('before scope start'); continue; }
  if (releaseDate && !/^\d{4}-\d{2}-\d{2}$/.test(releaseDate)) releaseDate = undefined;
  if (releaseDate && /-01-01$/.test(releaseDate)) releaseDate = undefined; // year-only precision

  const title = strip(article);
  const enLabel = e?.labels?.en?.value;
  const koLabel = e?.labels?.ko?.value;
  const koWiki = e?.sitelinks?.kowiki?.title;
  const koRaw = hasHangul(koLabel) ? koLabel : hasHangul(koWiki) ? koWiki : undefined;
  const titleKo = koRaw ? koRaw.replace(/\s*\([^)]*\)\s*$/, '').trim() : undefined;
  const altTitles = [];
  if (enLabel && strip(enLabel).toLowerCase() !== title.toLowerCase() && !hasHangul(enLabel)) altTitles.push(strip(enLabel));
  items.push({
    type, title, ...(altTitles.length ? { altTitles } : {}), ...(titleKo ? { titleKo } : {}), year,
    ...(endYear && endYear !== year ? { endYear } : {}), ...(releaseDate ? { releaseDate } : {}),
    wikipedia: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(article.replace(/ /g, '_')).replace(/%2F/g, '/').replace(/%3A/g, ':'),
    ...(e?.id ? { wikidata: 'https://www.wikidata.org/wiki/' + e.id } : {}),
    basis: type === 'movie' ? (filmCatYears.length ? 'film-year-category' : 'film-class') : type === 'drama' ? 'drama-genre-category' : 'show-genre-category',
  });
}

fs.writeFileSync(OUT, JSON.stringify({ checkedAt: CHECKED, seeds: SEEDS.map((s) => s.cat), skipped: reasons, count: items.length, items }, null, 1) + '\n');
const byType = items.reduce((a, x) => ((a[x.type] = (a[x.type] ?? 0) + 1), a), {});
console.log('kept', items.length, byType, 'with Korean title', items.filter((x) => x.titleKo).length);
console.log('skipped', reasons);
