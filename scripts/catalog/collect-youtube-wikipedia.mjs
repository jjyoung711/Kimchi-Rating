#!/usr/bin/env node
// Korean YouTube channels from English Wikipedia categories + Wikidata.
// Kept only when the Wikidata item has an official YouTube channel id (P2397), and the channel is
// Korean: listed under "South Korean YouTubers", or a Korean-language channel whose Wikidata item says
// South Korea (country of origin / country / citizenship).
// Output: scripts/catalog/raw/youtube-wikipedia.json, read by build.mjs. Re-runnable.
//
//   NODE_USE_ENV_PROXY=1 node scripts/catalog/collect-youtube-wikipedia.mjs
//
import fs from 'node:fs';
import path from 'node:path';
import { RAW_DIR, hasHangul } from './lib.mjs';

const UA = 'KimchiRatingCatalog/1.0 (offline catalog build; low volume)';
const OUT = path.join(RAW_DIR, 'youtube-wikipedia.json');
const CHECKED = new Date().toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(host, params) {
  const body = new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params });
  for (let i = 0; i < 14; i++) {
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
async function members(cat) {
  const out = [];
  let cont = {};
  while (cont) {
    const j = await api('en.wikipedia.org', { action: 'query', list: 'categorymembers', cmtitle: 'Category:' + cat, cmnamespace: '0', cmlimit: '500', ...cont });
    out.push(...j.query.categorymembers.map((m) => m.title));
    cont = j.continue ?? null;
    await sleep(800);
  }
  return out;
}

const SK_CATS = ['South Korean YouTubers', 'South Korean gaming YouTubers'];
const KO_CATS = ['Korean-language YouTube channels'];
const from = new Map();
for (const c of [...SK_CATS, ...KO_CATS]) for (const t of await members(c)) from.set(t, [...(from.get(t) ?? []), c]);

const titles = [...from.keys()];
const items = [];
for (let i = 0; i < titles.length; i += 50) {
  const batch = titles.slice(i, i + 50);
  const j = await api('www.wikidata.org', { action: 'wbgetentities', sites: 'enwiki', titles: batch.join('|'), props: 'labels|claims|sitelinks', languages: 'ko|en', sitefilter: 'enwiki|kowiki' });
  for (const e of Object.values(j.entities ?? {})) {
    const article = e.sitelinks?.enwiki?.title;
    if (!article || !from.has(article)) continue;
    const ids = (p) => (e.claims?.[p] ?? []).map((c) => c.mainsnak?.datavalue?.value?.id ?? c.mainsnak?.datavalue?.value).filter(Boolean);
    const channels = ids('P2397').filter((x) => typeof x === 'string' && /^UC[\w-]{22}$/.test(x));
    if (!channels.length) continue;
    const korean = from.get(article).some((c) => SK_CATS.includes(c)) || ['P495', 'P17', 'P27'].some((p) => ids(p).includes('Q884'));
    if (!korean) continue;
    const ko = e.labels?.ko?.value;
    const koWiki = e.sitelinks?.kowiki?.title;
    items.push({
      title: article.replace(/\s*\([^)]*\)\s*$/, ''),
      ...(hasHangul(ko) ? { titleKo: ko } : hasHangul(koWiki) ? { titleKo: koWiki.replace(/\s*\([^)]*\)\s*$/, '') } : {}),
      channelId: channels[0],
      origin: ids('P31').includes('Q5') ? 'korean_creator' : 'korean_broadcaster_or_brand',
      wikipedia: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(article.replace(/ /g, '_')),
      wikidata: 'https://www.wikidata.org/wiki/' + e.id,
    });
  }
  await sleep(1000);
}
fs.writeFileSync(OUT, JSON.stringify({ checkedAt: CHECKED, categories: [...SK_CATS, ...KO_CATS], count: items.length, items }, null, 1) + '\n');
console.log('youtube channels kept', items.length, 'of', titles.length);
