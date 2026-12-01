#!/usr/bin/env node
// Fills in Korean titles for dramas / TV shows that our English sources list without one.
// For each title: find its English Wikipedia article (from the "List of Korean dramas" links,
// or an article with the same name), then read the linked Wikidata item. A Korean title is kept only if
//   - the item links to a Korean Wikipedia article or has a Korean label written in Hangul,
//   - the item is a South Korean work (country of origin = South Korea), and
//   - its start year is within one year of ours (when Wikidata has one).
// Output: scripts/catalog/raw/korean-titles.json, read by build.mjs. Re-runnable.
//
//   node scripts/catalog/collect-korean-titles.mjs
//
import fs from 'node:fs';
import path from 'node:path';
import { OUT_CATALOG, RAW_DIR, hasHangul, normalizeTitle } from './lib.mjs';

const UA = 'KimchiRatingCatalog/1.0 (offline catalog build; low volume)';
const OUT = path.join(RAW_DIR, 'korean-titles.json');
const LIST_PAGES = ['List_of_Korean_dramas'];
const SOUTH_KOREA = 'Q884';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(host, params) {
  const url = `https://${host}/w/api.php`;
  const body = new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params });
  for (let i = 0; i < 6; i++) {
    let res;
    try {
      res = await fetch(url, { method: 'POST', body, headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' } });
    } catch (e) {
      console.warn('\nnetwork error, retrying:', e.cause?.code ?? e.message);
      await sleep(3000 * (i + 1));
      continue;
    }
    if (!res.ok) console.warn('\nHTTP', res.status, 'retrying');
    if (res.ok) {
      const j = await res.json();
      if (!j.error) return j;
      if (j.error.code !== 'maxlag') throw new Error(j.error.info);
    }
    await sleep(2000 * (i + 1));
  }
  throw new Error('request failed: ' + url + ' ' + String(params.titles ?? params.ids ?? '').slice(0, 80));
}

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

// 1. Link text -> article, from the list pages.
const linkByText = new Map();
for (const page of LIST_PAGES) {
  const j = await api('en.wikipedia.org', { action: 'parse', page, prop: 'text', redirects: '1' });
  const html = j.parse.text;
  for (const m of html.matchAll(/<a href="\/wiki\/([^"#?]+)"[^>]*>([^<]+)<\/a>/g)) {
    const article = decodeURIComponent(m[1]).replace(/_/g, ' ');
    if (/^(File|Category|Help|Wikipedia|Template|Special|Portal|Talk):/.test(article)) continue;
    const k = normalizeTitle(decode(m[2]));
    if (k && !linkByText.has(k)) linkByText.set(k, article);
  }
  await sleep(1000);
}
console.log('list links:', linkByText.size);

// 2. Titles that need a Korean title.
const cat = JSON.parse(fs.readFileSync(OUT_CATALOG, 'utf8'));
const todo = cat.items.filter((it) => !it.titleKo && (it.type === 'drama' || it.type === 'tv_show'));
const articleOf = (it) => linkByText.get(normalizeTitle(it.title)) ?? it.title;
console.log('missing Korean title:', todo.length);

// 3. Wikidata, 50 articles per request.
const byArticle = new Map();
const articles = [...new Set(todo.map(articleOf))];
for (let i = 0; i < articles.length; i += 25) {
  const batch = articles.slice(i, i + 25);
  const j = await api('www.wikidata.org', {
    action: 'wbgetentities', sites: 'enwiki', titles: batch.join('|'), redirects: 'yes',
    props: 'labels|sitelinks|claims', languages: 'ko|en', sitefilter: 'kowiki|enwiki',
  });
  for (const e of Object.values(j.entities ?? {})) {
    if (!e.id || e.missing !== undefined) continue;
    const en = e.sitelinks?.enwiki?.title;
    if (en) byArticle.set(en, e);
  }
  // Redirected or normalised titles: map the asked name to the item too.
  for (const a of batch) if (!byArticle.has(a)) {
    const hit = Object.values(j.entities ?? {}).find((e) => e.sitelinks?.enwiki?.title?.toLowerCase() === a.toLowerCase());
    if (hit) byArticle.set(a, hit);
  }
  process.stdout.write(`\rwikidata ${Math.min(i + 25, articles.length)}/${articles.length}`);
  await sleep(800);
}
console.log();

// Redirects: resolve article names that Wikidata did not match directly.
const unresolved = articles.filter((a) => !byArticle.has(a));
for (let i = 0; i < unresolved.length; i += 50) {
  const batch = unresolved.slice(i, i + 50);
  const j = await api('en.wikipedia.org', { action: 'query', titles: batch.join('|'), redirects: '1', prop: 'pageprops', ppprop: 'wikibase_item' });
  const redirectTo = new Map((j.query.redirects ?? []).map((r) => [r.from, r.to]));
  const normalized = new Map((j.query.normalized ?? []).map((r) => [r.from, r.to]));
  const qidOf = new Map((j.query.pages ?? []).filter((p) => p.pageprops?.wikibase_item).map((p) => [p.title, p.pageprops.wikibase_item]));
  const want = new Map();
  for (const a of batch) {
    let t = normalized.get(a) ?? a;
    t = redirectTo.get(t) ?? t;
    if (qidOf.has(t)) want.set(qidOf.get(t), a);
  }
  if (want.size) {
    const w = await api('www.wikidata.org', { action: 'wbgetentities', ids: [...want.keys()].join('|'), props: 'labels|sitelinks|claims', languages: 'ko|en', sitefilter: 'kowiki|enwiki' });
    for (const e of Object.values(w.entities ?? {})) byArticle.set(want.get(e.id), e);
  }
  await sleep(800);
}

// 4. Check and keep.
const yearOfClaim = (e, p) => {
  const v = e.claims?.[p]?.[0]?.mainsnak?.datavalue?.value?.time;
  return v ? Number(v.slice(1, 5)) : null;
};
const out = [];
const rejected = { notFound: 0, noKorean: 0, notKorean: 0, yearMismatch: 0 };
for (const it of todo) {
  const e = byArticle.get(articleOf(it));
  if (!e) { rejected.notFound++; continue; }
  const countries = (e.claims?.P495 ?? []).map((c) => c.mainsnak?.datavalue?.value?.id);
  if (!countries.includes(SOUTH_KOREA)) { rejected.notKorean++; continue; }
  const y = yearOfClaim(e, 'P580') ?? yearOfClaim(e, 'P577');
  if (y && it.year && Math.abs(y - it.year) > 1) { rejected.yearMismatch++; continue; }
  const kowiki = e.sitelinks?.kowiki?.title?.replace(/\s*\([^)]*\)\s*$/, '').trim();
  const label = e.labels?.ko?.value?.trim();
  const ko = [kowiki, label].find((x) => x && hasHangul(x));
  if (!ko) { rejected.noKorean++; continue; }
  out.push({ type: it.type, title: it.title, year: it.year ?? null, titleKo: ko, wikidata: `https://www.wikidata.org/wiki/${e.id}`, enwiki: e.sitelinks?.enwiki?.title ?? null });
}
fs.writeFileSync(OUT, JSON.stringify({ checkedAt: new Date().toISOString().slice(0, 10), items: out }, null, 1) + '\n');
console.log('found:', out.length, 'rejected:', rejected);
