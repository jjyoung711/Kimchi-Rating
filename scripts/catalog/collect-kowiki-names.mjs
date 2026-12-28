#!/usr/bin/env node
// Korean Wikipedia article names for catalog titles.
// The Wikidata Korean label is often the decorated official title ("쓸쓸하고 찬란하神 - 도깨비"),
// while the Korean Wikipedia article uses the name people search for ("도깨비"). build.mjs adds the
// article name as an extra searchable name. Found through each title's English Wikipedia article
// (its link to the Korean article); titles sourced from Korean Wikipedia already have it.
// Output: scripts/catalog/raw/kowiki-names.json ({ English article URL: Korean article title }). Re-runnable.
//
//   NODE_USE_ENV_PROXY=1 node scripts/catalog/collect-kowiki-names.mjs
//
import fs from 'node:fs';
import path from 'node:path';
import { OUT_CATALOG, RAW_DIR } from './lib.mjs';

const UA = 'KimchiRatingCatalog/1.0 (offline catalog build; low volume)';
const OUT = path.join(RAW_DIR, 'kowiki-names.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(params) {
  const body = new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params });
  for (let i = 0; i < 16; i++) {
    try {
      const res = await fetch('https://en.wikipedia.org/w/api.php', { method: 'POST', body, headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' } });
      if (res.ok) {
        const j = await res.json();
        if (!j.error) return j;
        if (j.error.code !== 'maxlag') throw new Error(j.error.info);
      } else process.stderr.write(`[HTTP ${res.status}] `);
    } catch (e) {
      if (!/fetch failed/.test(e.message)) throw e;
    }
    await sleep(Math.min(90000, 6000 * (i + 1)));
  }
  throw new Error('request failed');
}

const LIST = /\/wiki\/(List_of|Lists_of|\d{4}_in_South_Korean)/;
const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')).names : {};
const names = { ...prev };
const save = () => fs.writeFileSync(OUT, JSON.stringify({ checkedAt: new Date().toISOString().slice(0, 10), names }) + '\n');
const urls = new Set();
for (const it of JSON.parse(fs.readFileSync(OUT_CATALOG, 'utf8')).items)
  for (const s of it.sources) if (/^https:\/\/en\.wikipedia\.org\/wiki\//.test(s.url) && !LIST.test(s.url) && !(s.url in prev)) urls.add(s.url);
const todo = [...urls];
const articleOf = (u) => decodeURIComponent(u.split('/wiki/')[1]).replace(/_/g, ' ');
for (let i = 0; i < todo.length; i += 50) {
  const batch = todo.slice(i, i + 50);
  const j = await api({ action: 'query', prop: 'langlinks', lllang: 'ko', lllimit: 'max', redirects: '1', titles: batch.map(articleOf).join('|') });
  const norm = new Map([...(j.query.normalized ?? []), ...(j.query.redirects ?? [])].map((n) => [n.from, n.to]));
  const byTitle = new Map((j.query.pages ?? []).map((p) => [p.title, p.langlinks?.[0]?.title ?? null]));
  for (const u of batch) {
    let t = articleOf(u);
    for (let k = 0; k < 3 && norm.has(t); k++) t = norm.get(t);
    names[u] = byTitle.get(t) ?? null;
  }
  if ((i / 50) % 10 === 0) save(); // resumable: a rate-limited run keeps what it got
  process.stdout.write(`\rarticles ${Math.min(i + 50, todo.length)}/${todo.length}  `);
  await sleep(800);
}
save();
console.log('\nkorean article names:', Object.values(names).filter(Boolean).length);
