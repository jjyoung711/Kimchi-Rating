#!/usr/bin/env node
// Hangul spellings of Korean titles that mix in Latin letters ("SKY 캐슬" -> "스카이 캐슬"), taken from
// the redirects Korean Wikipedia keeps to that title's article. build.mjs adds them as searchable names.
// Output: scripts/catalog/raw/kowiki-redirects.json ({ Korean title: [redirect names] }). Re-runnable.
//
//   NODE_USE_ENV_PROXY=1 node scripts/catalog/collect-kowiki-redirects.mjs
//
import fs from 'node:fs';
import path from 'node:path';
import { OUT_CATALOG, RAW_DIR } from './lib.mjs';

const UA = 'KimchiRatingCatalog/1.0 (offline catalog build; low volume)';
const OUT = path.join(RAW_DIR, 'kowiki-redirects.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(params) {
  const body = new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params });
  for (let i = 0; i < 16; i++) {
    try {
      const res = await fetch('https://ko.wikipedia.org/w/api.php', { method: 'POST', body, headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' } });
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

const mixed = (s) => /[A-Za-z]/.test(s ?? '') && /[가-힣]/.test(s ?? '');
const titles = [...new Set(JSON.parse(fs.readFileSync(OUT_CATALOG, 'utf8')).items.filter((i) => mixed(i.titleKo)).map((i) => i.titleKo))];
const out = {};
for (let i = 0; i < titles.length; i += 20) {
  const batch = titles.slice(i, i + 20);
  const j = await api({ action: 'query', titles: batch.join('|'), redirects: '1', prop: 'redirects|pageprops', rdnamespace: '0', rdlimit: 'max', rdprop: 'title|fragment', ppprop: 'disambiguation' });
  const norm = new Map([...(j.query.normalized ?? []), ...(j.query.redirects ?? [])].map((n) => [n.from, n.to]));
  const byTitle = new Map((j.query.pages ?? []).map((p) => [p.title, p]));
  for (const t of batch) {
    let x = t;
    for (let k = 0; k < 3 && norm.has(x); k++) x = norm.get(x);
    const p = byTitle.get(x);
    if (!p || p.missing || p.pageprops?.disambiguation !== undefined) continue;
    // only all-Hangul spellings: the point is to find the title when the Latin part is typed in Korean
    const names = (p.redirects ?? []).filter((r) => !r.fragment).map((r) => r.title.replace(/\s*\([^)]*\)\s*$/, '').trim()).filter((n) => /[가-힣]/.test(n) && !/[A-Za-z]/.test(n));
    if (names.length) out[t] = [...new Set(names)].slice(0, 6);
  }
  await sleep(700);
}
fs.writeFileSync(OUT, JSON.stringify({ checkedAt: new Date().toISOString().slice(0, 10), names: out }, null, 1) + '\n');
console.log('titles with Hangul spellings:', Object.keys(out).length, 'of', titles.length);
