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
import { api, articlesOf, sleep } from './wiki.mjs';

const OUT = path.join(ROOT, 'catalog', 'hot.json');
const DAYS = 30;
const TOP = 100;

const { items } = JSON.parse(fs.readFileSync(OUT_CATALOG, 'utf8'));
const thisYear = new Date().getUTCFullYear();
const recent = (it) =>
  it.type === 'youtube' ? true
  : it.type === 'tv_show' ? (it.year ?? 0) >= thisYear - 1 || !it.endYear || it.endYear >= thisYear
  : (it.year ?? 0) >= thisYear - 1;
const candidates = items.filter(recent);

// 1. Which Wikipedia articles belong to each title
const art = await articlesOf(candidates);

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
