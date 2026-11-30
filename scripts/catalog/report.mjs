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

- "YYYY in South Korean television" pages for 2010–2015 and 2019 could not be read during research, and some other years were only partly readable. K-Drama coverage for those years is thin.
- The Wikipedia "List of Korean dramas" index could be read only up to titles starting with M; N–Z titles come only from the per-year pages.
- K-TV Show coverage is small (only article-confirmed shows). A list of 100+ non-scripted shows without verified years was not published.
- K-YouTube Channels: only channels on Wikipedia's most-subscribed list. Channel IDs are empty until checked with the YouTube Data API (\`npm run catalog:collect:youtube\`).
- Genres come only from sources that list them; award, format and independent/commercial tags are not filled yet.
- "Where can I watch?" has no verified availability rows yet (\`catalog/availability/\`).

## How to add more (repeatable)

1. \`TMDB_API_READ_TOKEN=... npm run catalog:collect:tmdb\` (writes raw files with source URLs and the date).
2. \`YOUTUBE_API_KEY=... npm run catalog:collect:youtube\`.
3. \`npm run catalog:build\` then \`npm run catalog:validate\` and \`npm run catalog:report\`.
4. Optional: \`npm run catalog:sql\` to refresh \`supabase/catalog_seed.sql\`.
`;
fs.writeFileSync(OUT_REPORT, md);
console.log(`report written: ${OUT_REPORT}`);
