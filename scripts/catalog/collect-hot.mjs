#!/usr/bin/env node
// "Hot 100" per content type, from Wikipedia page views (not our own guess).
// Popularity = page views of the title's English + Korean Wikipedia articles over the last 30 days
// (MediaWiki PageViewInfo API, the same numbers as https://pageviews.wmcloud.org).
// Candidates are recent titles: dramas and films from the last two calendar years, TV shows from the
// last two years or still running (no end year), and every YouTube channel.
// Output: catalog/hot.json (read by build.mjs). Re-runnable; run it again to refresh the lists.
//
//   NODE_USE_ENV_PROXY=1 node scripts/catalog/collect-hot.mjs
//
import fs from 'node:fs';
import path from 'node:path';
import { OUT_CATALOG, ROOT } from './lib.mjs';

const UA = 'KimchiRatingCatalog/1.0 (offline catalog build; low volume)';
const OUT = path.join(ROOT, 'catalog', 'hot.json');
const DAYS = 30;
const TOP = 100;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// No maxlag: it makes Wikidata refuse plain reads whenever its query service lags, sometimes for hours.
async function api(host, params) {
  const body = new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  for (let i = 0; i < 14; i++) {
    let wait = Math.min(90, 6 * (i + 1));
    try {
      const res = await fetch(`https://${host}/w/api.php`, { method: 'POST', body, headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' } });
      if (res.ok) {
        const j = await res.json();
        if (!j.error) return j;
        throw new Error(j.error.info);
      }
      process.stderr.write(`[HTTP ${res.status} ${host}] `);
      // Wait as long as the server asks, a little longer on each retry
      const asked = Number(res.headers.get('retry-after'));
      if (asked > 0) wait = Math.min(90, asked + i);
    } catch (e) {
      if (!/fetch failed/.test(e.message)) throw e;
    }
    await sleep(wait * 1000);
  }
  throw new Error('request failed: ' + host);
}

const { items } = JSON.parse(fs.readFileSync(OUT_CATALOG, 'utf8'));
const thisYear = new Date().getUTCFullYear();
const recent = (it) =>
  it.type === 'youtube' ? true
  : it.type === 'tv_show' ? (it.year ?? 0) >= thisYear - 1 || !it.endYear || it.endYear >= thisYear
  : (it.year ?? 0) >= thisYear - 1;
const candidates = items.filter(recent);

// 1. Which Wikipedia articles belong to each title
const LIST_PAGE = /\/wiki\/(List_of|Lists_of|\d{4}_in_South_Korean)/;
const art = new Map(); // id -> { en?, ko? }
const byQid = new Map();
for (const it of candidates) {
  const a = {};
  for (const s of it.sources) {
    const m = /^https:\/\/en\.wikipedia\.org\/wiki\/(.+)$/.exec(s.url);
    if (m && !LIST_PAGE.test(s.url)) a.en = decodeURIComponent(m[1]).replace(/_/g, ' ');
    const q = /wikidata\.org\/wiki\/(Q\d+)$/.exec(s.url)?.[1];
    if (q) byQid.set(q, it.id);
  }
  art.set(it.id, a);
}
const qids = [...byQid.keys()];
for (let i = 0; i < qids.length; i += 50) {
  const j = await api('www.wikidata.org', { action: 'wbgetentities', ids: qids.slice(i, i + 50).join('|'), props: 'sitelinks', sitefilter: 'enwiki|kowiki' });
  for (const e of Object.values(j.entities ?? {})) {
    const a = art.get(byQid.get(e.id));
    if (!a) continue;
    a.en ??= e.sitelinks?.enwiki?.title;
    a.ko ??= e.sitelinks?.kowiki?.title;
  }
  process.stdout.write(`\rwikidata ${Math.min(i + 50, qids.length)}/${qids.length}  `);
  await sleep(1200);
}
console.log();

// 1b. Titles that came only from list pages: find their own article by name, and accept it only if
// Wikipedia files it under the same year ("2025 South Korean films" / "... television series debuts").
const noArticle = candidates.filter((it) => it.type !== 'youtube' && !art.get(it.id).en && it.year);
const variants = [];
for (const it of noArticle) {
  const v = it.type === 'movie'
    ? [`${it.title} (${it.year} film)`, `${it.title} (South Korean film)`, `${it.title} (film)`, it.title]
    : [`${it.title} (${it.year} TV series)`, `${it.title} (South Korean TV series)`, `${it.title} (TV series)`, `${it.title} (TV program)`, it.title];
  for (const t of v) variants.push([it, t]);
}
const okCat = (it, cats) => cats.some((c) => it.type === 'movie'
  ? c === `Category:${it.year} South Korean films`
  : [it.year - 1, it.year, it.year + 1].some((y) => c === `Category:${y} South Korean television series debuts`));
for (let i = 0; i < variants.length; i += 50) {
  const batch = variants.slice(i, i + 50);
  const cats = new Map();
  let cont = {};
  let norm = new Map();
  while (cont) {
    const j = await api('en.wikipedia.org', { action: 'query', prop: 'categories', clshow: '!hidden', cllimit: 'max', redirects: '1', titles: batch.map(([, t]) => t).join('|'), ...cont });
    for (const n of [...(j.query.normalized ?? []), ...(j.query.redirects ?? [])]) norm.set(n.from, n.to);
    for (const p of j.query.pages ?? []) if (!p.missing) cats.set(p.title, [...(cats.get(p.title) ?? []), ...(p.categories ?? []).map((c) => c.title)]);
    cont = j.continue?.clcontinue ? j.continue : null;
    await sleep(500);
  }
  for (const [it, t] of batch) {
    let x = t;
    for (let k = 0; k < 3 && norm.has(x); k++) x = norm.get(x);
    const a = art.get(it.id);
    if (!a.en && okCat(it, cats.get(x) ?? [])) a.en = x;
  }
  process.stdout.write(`\rarticle lookup ${Math.min(i + 50, variants.length)}/${variants.length}  `);
}
console.log();

// 2. Page views
const views = new Map(); // id -> { en, ko }
let lastDay = '';
for (const [wiki, key] of [['en.wikipedia.org', 'en'], ['ko.wikipedia.org', 'ko']]) {
  const want = [...art.entries()].filter(([, a]) => a[key]);
  // Wikipedia leaves out numbers it has not cached yet, so ask again for just those titles,
  // until three rounds in a row bring nothing new.
  let left = want;
  for (let round = 1, idle = 0; left.length && idle < 3 && round <= 40; round++) {
    const again = [];
    for (let i = 0; i < left.length; i += 50) {
      const batch = left.slice(i, i + 50);
      const j = await api(wiki, { action: 'query', prop: 'pageviews', pvipdays: String(DAYS), titles: batch.map(([, a]) => a[key]).join('|'), redirects: '1' });
      const norm = new Map();
      for (const n of [...(j.query.normalized ?? []), ...(j.query.redirects ?? [])]) norm.set(n.from, n.to);
      const resolve = (t) => { let x = t; for (let k = 0; k < 3 && norm.has(x); k++) x = norm.get(x); return x; };
      const byTitle = new Map((j.query.pages ?? []).map((p) => [p.title, p]));
      for (const entry of batch) {
        const [id, a] = entry;
        const p = byTitle.get(resolve(a[key]));
        if (p?.missing) continue;
        if (!Object.values(p?.pageviews ?? {}).some((v) => v !== null)) { again.push(entry); continue; }
        const days = Object.keys(p.pageviews).sort();
        if (days.at(-1) > lastDay) lastDay = days.at(-1);
        const n = Object.values(p.pageviews).reduce((s, v) => s + (v || 0), 0);
        views.set(id, { ...(views.get(id) ?? {}), [key]: n });
      }
      await sleep(700);
    }
    console.log(`${key} views round ${round}: ${left.length - again.length}/${left.length}`);
    idle = again.length < left.length ? 0 : idle + 1;
    left = again;
    if (left.length) await sleep(3000);
  }
  // A list with holes would drop popular titles, so publish nothing instead.
  if (left.length > want.length * 0.05) throw new Error(`${left.length} of ${want.length} ${key} articles have no page views; hot.json not written`);
  if (left.length) console.log(`no ${key} numbers:`, left.map(([, a]) => a[key]).join(', '));
}

// 3. Rank
const lists = {};
for (const type of ['drama', 'movie', 'tv_show', 'youtube']) {
  lists[type] = candidates
    .filter((it) => it.type === type && views.has(it.id))
    .map((it) => ({ id: it.id, views: (views.get(it.id).en ?? 0) + (views.get(it.id).ko ?? 0) }))
    .filter((x) => x.views > 0)
    .sort((a, b) => b.views - a.views)
    // two catalog rows that point at the same article (e.g. a short and a long title) count once
    .filter((x, i, all) => all.findIndex((y) => art.get(y.id).en && art.get(y.id).en === art.get(x.id).en) === (art.get(x.id).en ? i : -1) || !art.get(x.id).en)
    .slice(0, TOP);
}
const first = new Date(Date.parse(lastDay) - (DAYS - 1) * 86400000).toISOString().slice(0, 10);
fs.writeFileSync(OUT, JSON.stringify({
  measure: `English + Korean Wikipedia page views, ${first} to ${lastDay}`,
  source: 'https://pageviews.wmcloud.org',
  checkedAt: new Date().toISOString().slice(0, 10),
  from: first, to: lastDay, lists,
}, null, 1) + '\n');
console.log('hot lists:', Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, v.length])));
