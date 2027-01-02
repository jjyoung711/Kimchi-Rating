#!/usr/bin/env node
// Other names people search by: the redirects Wikipedia keeps to each work's own article. Korean Wikipedia
// gives abbreviations and spellings ("슬의생", "스카이 캐슬"); English Wikipedia gives other English titles
// and romanisations. build.mjs adds them as searchable names. A name already used by another work is skipped.
// Output: scripts/catalog/raw/kowiki-redirects.json ({ Korean title: [names] }) and
// enwiki-redirects.json ({ English title: [names] }). Re-runnable.
//
//   NODE_USE_ENV_PROXY=1 node scripts/catalog/collect-kowiki-redirects.mjs
//
import fs from 'node:fs';
import path from 'node:path';
import { OUT_CATALOG, RAW_DIR } from './lib.mjs';

const UA = 'KimchiRatingCatalog/1.0 (offline catalog build; low volume)';
const OUT = path.join(RAW_DIR, 'kowiki-redirects.json');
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
      }
    } catch (e) {
      if (!/fetch failed/.test(e.message)) throw e;
    }
    await sleep(Math.min(90000, 6000 * (i + 1)));
  }
  throw new Error('request failed');
}

// Each work's own Wikipedia article (from its sources, or the Korean article linked from its English one),
// so a redirect never comes from a different work that shares the name.
const catalog = JSON.parse(fs.readFileSync(OUT_CATALOG, 'utf8')).items;
const koNames = fs.existsSync(path.join(RAW_DIR, 'kowiki-names.json')) ? JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'kowiki-names.json'), 'utf8')).names : {};
const articleOf = (url, host) => (url.startsWith(`https://${host}/wiki/`) ? decodeURIComponent(url.slice(`https://${host}/wiki/`.length)).replace(/_/g, ' ') : null);
const LIST = /^(List of|목록|\d{4} in |\d{4}년)|목록$| 목록|^백종원$/;
const jobs = { ko: new Map(), en: new Map() }; // article -> catalog key (titleKo / title)
for (const it of catalog) {
  for (const s of it.sources) {
    const ko = articleOf(s.url, 'ko.wikipedia.org') ?? koNames[s.url.split('#')[0]];
    if (ko && it.titleKo && !LIST.test(ko)) jobs.ko.set(ko, it.titleKo);
    const en = articleOf(s.url, 'en.wikipedia.org');
    if (en && !LIST.test(en)) jobs.en.set(en, it.title);
  }
}
// Works whose sources name no article of their own: try the Korean title as an article name (also with the
// usual "(드라마)" / "(2020년 영화)" suffixes). Accepted only when the article is filed under the work's year,
// so a different work with the same name is not used. Its English Wikipedia link then gives the English article.
const SUFFIX = ['', ' (드라마)', ' (텔레비전 드라마)', ' (영화)', ' (예능)', ' (텔레비전 프로그램)', ' ({y}년 드라마)', ' ({y}년 영화)'];
const need = catalog.filter((it) => it.titleKo && it.year && ![...jobs.ko.values()].includes(it.titleKo));
const guesses = new Map(); // candidate article -> item
for (const it of need) for (const sfx of SUFFIX) guesses.set(it.titleKo + sfx.replace('{y}', it.year), it);
const cands = [...guesses.keys()];
for (let i = 0; i < cands.length; i += 40) {
  const batch = cands.slice(i, i + 40);
  let cont = {};
  const pages = new Map(), norm = new Map();
  while (cont) {
    const j = await api('ko.wikipedia.org', { action: 'query', titles: batch.join('|'), redirects: '1', prop: 'categories|langlinks|pageprops', cllimit: 'max', clshow: '!hidden', lllang: 'en', ppprop: 'disambiguation', ...cont });
    for (const n of [...(j.query.normalized ?? []), ...(j.query.redirects ?? [])]) norm.set(n.from, n.to);
    for (const p of j.query.pages ?? []) { const c = pages.get(p.title); pages.set(p.title, c ? { ...c, ...p, categories: [...(c.categories ?? []), ...(p.categories ?? [])], langlinks: [...(c.langlinks ?? []), ...(p.langlinks ?? [])] } : p); }
    cont = j.continue ?? null;
  }
  for (const t of batch) {
    const it = guesses.get(t);
    if ([...jobs.ko.values()].includes(it.titleKo)) continue;
    let x = t;
    for (let k = 0; k < 3 && norm.has(x); k++) x = norm.get(x);
    const p = pages.get(x);
    if (!p || p.missing || p.pageprops?.disambiguation !== undefined) continue;
    const cats = (p.categories ?? []).map((c) => c.title);
    if (!cats.some((c) => [it.year - 1, it.year, it.year + 1].some((y) => c.includes(`${y}년`)))) continue;
    jobs.ko.set(p.title, it.titleKo);
    const en = p.langlinks?.[0]?.title;
    if (en && !LIST.test(en) && ![...jobs.en.values()].includes(it.title)) jobs.en.set(en, it.title);
  }
  process.stdout.write(`\rguess ${Math.min(i + 40, cands.length)} / ${cands.length}   `);
  await sleep(500);
}
const squash = (n) => n.replace(/\s/g, '').toLowerCase();
const takenBy = new Map(); // squashed name -> the catalog keys (titleKo / title) of works that use it
for (const i of catalog) for (const n of [i.title, i.titleKo].filter(Boolean)) takenBy.set(squash(n), new Set([...(takenBy.get(squash(n)) ?? []), i.titleKo, i.title]));
const keep = { ko: (n) => /[가-힣]/.test(n), en: (n) => /[A-Za-z]/.test(n) && !/[가-힣]/.test(n) };
const results = { ko: {}, en: {} };
for (const lang of ['ko', 'en']) {
  const host = `${lang}.wikipedia.org`;
  const arts = [...jobs[lang].keys()];
  for (let i = 0; i < arts.length; i += 40) {
    const batch = arts.slice(i, i + 40);
    const norm = new Map();
    const byTitle = new Map();
    let cont = {};
    while (cont) {
      const j = await api(host, { action: 'query', titles: batch.join('|'), redirects: '1', prop: 'redirects|pageprops', rdnamespace: '0', rdlimit: 'max', rdprop: 'title|fragment', ppprop: 'disambiguation', ...cont });
      for (const n of [...(j.query.normalized ?? []), ...(j.query.redirects ?? [])]) norm.set(n.from, n.to);
      for (const p of j.query.pages ?? []) {
        const cur = byTitle.get(p.title);
        byTitle.set(p.title, cur ? { ...cur, ...p, redirects: [...(cur.redirects ?? []), ...(p.redirects ?? [])] } : p);
      }
      cont = j.continue ?? null;
    }
    for (const t of batch) {
      let x = t;
      for (let k = 0; k < 3 && norm.has(x); k++) x = norm.get(x);
      const p = byTitle.get(x);
      if (!p || p.missing || p.pageprops?.disambiguation !== undefined) continue;
      const own = jobs[lang].get(t);
      const names = (p.redirects ?? []).filter((r) => !r.fragment)
        .map((r) => r.title.replace(/\s*\([^)]*\)\s*$/, '').trim())
        .filter((n) => n.length >= 2 && keep[lang](n) && !LIST.test(n) && !(takenBy.has(squash(n)) && !takenBy.get(squash(n)).has(own)));
      if (names.length) results[lang][own] = [...new Set([...(results[lang][own] ?? []), ...names])].slice(0, 8);
    }
    process.stdout.write(`\r${lang} ${Math.min(i + 40, arts.length)} / ${arts.length}   `);
    await sleep(600);
  }
}
const checkedAt = new Date().toISOString().slice(0, 10);
fs.writeFileSync(OUT, JSON.stringify({ checkedAt, names: results.ko }, null, 1) + '\n');
fs.writeFileSync(path.join(RAW_DIR, 'enwiki-redirects.json'), JSON.stringify({ checkedAt, names: results.en }, null, 1) + '\n');
console.log('\nKorean names for', Object.keys(results.ko).length, 'titles; English names for', Object.keys(results.en).length);
