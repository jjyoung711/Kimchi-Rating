// Writes catalog/REPORT.md: verified counts by year and type, sources, review queue, known gaps.
import fs from 'node:fs';
import { CONFIG, OUT_CATALOG, OUT_REPORT, OUT_REVIEW } from './lib.mjs';

const cat = JSON.parse(fs.readFileSync(OUT_CATALOG, 'utf8'));
const review = JSON.parse(fs.readFileSync(OUT_REVIEW, 'utf8'));
const TYPES = ['drama', 'movie', 'tv_show', 'youtube'];
const LABEL = { drama: 'K-Drama', movie: 'K-Movie', tv_show: 'K-TV Show', youtube: 'K-YouTube Channel' };
const years = [];
for (let y = CONFIG.scopeStartYear; y <= CONFIG.scopeEndYear; y++) years.push(y);

const grid = new Map();
const add = (y, t) => grid.set(`${y}|${t}`, (grid.get(`${y}|${t}`) ?? 0) + 1);
for (const it of cat.items) add(it.year && it.year >= CONFIG.scopeStartYear ? it.year : it.year ? 'before' : 'none', it.type);

const pubs = new Map();
for (const it of cat.items) for (const s of it.sources) pubs.set(s.url, (pubs.get(s.url) ?? 0) + 1);
const reasons = new Map();
for (const r of review.items) reasons.set(r.reason, (reasons.get(r.reason) ?? 0) + 1);

const row = (label, key) => `| ${label} | ${TYPES.map((t) => grid.get(`${key}|${t}`) ?? 0).join(' | ')} | ${TYPES.reduce((n, t) => n + (grid.get(`${key}|${t}`) ?? 0), 0)} |`;
const totals = TYPES.map((t) => cat.items.filter((i) => i.type === t).length);
const md = `# Catalog report

Generated from \`catalog/catalog.json\` (research date ${CONFIG.researchDate}).
${CONFIG.cutoffNote}

Every published title has at least one source URL and a check date. Titles were **not** invented;
anything uncertain is held in \`catalog/review-queue.json\` instead of being published.
This list is **not complete** coverage of Korean content.

## Verified titles by year and type

| Year | ${TYPES.map((t) => LABEL[t]).join(' | ')} | Total |
|---|${TYPES.map(() => '---:').join('|')}|---:|
${years.map((y) => row(String(y), y)).join('\n')}
${row('Started before ' + CONFIG.scopeStartYear + ', aired in scope', 'before')}
${row('No year (channels)', 'none')}
| **Total** | ${totals.join(' | ')} | **${cat.items.length}** |

## Held for review (not published): ${review.count}

${[...reasons.entries()].sort((a, b) => b[1] - a[1]).map(([r, n]) => `- ${r}: ${n}`).join('\n')}

## Sources (titles per page)

${[...pubs.entries()].sort((a, b) => b[1] - a[1]).map(([u, n]) => `- ${u} — ${n}`).join('\n')}

## Known gaps

- Titles come from Wikipedia list pages plus English Wikipedia categories (TV series debuts by year, TV/film genres, variety/reality/music/talk shows, films by year) checked against Wikidata (\`collect-wikipedia-categories.mjs\`). Titles without a Wikipedia article or list entry are not included.
- TV articles whose categories do not say clearly whether they are a drama or a non-scripted show are left out (see \`skipped\` in \`scripts/catalog/raw/wikipedia-categories.json\`).
- Korean Wikipedia pass (\`collect-kowiki-categories.mjs\`): TV programmes by start year, dramas by network/genre, show genres, Korean films and Korean YouTubers. Kept only with an English title from the English Wikipedia article, the Wikidata English label or "영어: …" in the article; titles with no English title on any source are left out.
- K-YouTube Channels: Wikipedia's most-subscribed list plus Korean channels with a Wikipedia article and an official channel ID on Wikidata (\`collect-youtube-wikipedia.mjs\`).
- Genres come only from sources that list them; award, format and independent/commercial tags are not filled yet.
- "Where can I watch?" has no verified availability rows yet (\`catalog/availability/\`).

## How to add more (repeatable)

1. \`NODE_USE_ENV_PROXY=1 node scripts/catalog/collect-wikipedia-categories.mjs\` and \`collect-youtube-wikipedia.mjs\` (Wikipedia + Wikidata; no key needed).
1. \`TMDB_API_READ_TOKEN=... npm run catalog:collect:tmdb\` (writes raw files with source URLs and the date).
2. \`YOUTUBE_API_KEY=... npm run catalog:collect:youtube\`.
3. \`npm run catalog:build\` then \`npm run catalog:validate\` and \`npm run catalog:report\`.
4. Optional: \`npm run catalog:sql\` to refresh \`supabase/catalog_seed.sql\`.
`;
fs.writeFileSync(OUT_REPORT, md);
console.log(`report written: ${OUT_REPORT}`);
