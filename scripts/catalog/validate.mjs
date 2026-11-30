// Fails (exit 1) if any published catalog item breaks the accuracy rules.
import fs from 'node:fs';
import { CONFIG, OUT_CATALOG, normalizeTitle } from './lib.mjs';

const cat = JSON.parse(fs.readFileSync(OUT_CATALOG, 'utf8'));
const TYPES = new Set(['drama', 'movie', 'tv_show', 'youtube']);
const problems = [];
const ids = new Set();
const keys = new Map();
for (const it of cat.items) {
  const p = (m) => problems.push(`${it.id}: ${m}`);
  if (ids.has(it.id)) p('duplicate id');
  ids.add(it.id);
  if (!TYPES.has(it.type)) p('unknown type');
  if (!it.title?.trim()) p('missing title');
  if (it.type !== 'youtube' && !it.year) p('missing year');
  if (it.year && it.year > CONFIG.scopeEndYear) p('year after scope');
  if (it.year && it.year < CONFIG.scopeStartYear && !(it.ongoing || (it.endYear ?? 0) >= CONFIG.scopeStartYear)) p('before scope');
  if (it.releaseDate && it.releaseDate > CONFIG.researchDate) p('released after the research date');
  if (!it.sources?.length) p('no source');
  for (const s of it.sources ?? []) {
    if (!/^https:\/\//.test(s.url)) p(`bad source url ${s.url}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.checkedAt) || s.checkedAt > CONFIG.researchDate) p('bad check date');
  }
  if (it.youtube?.subscribers && !it.youtube.subscribers.asOf) p('subscriber count without date');
  const k = `${it.type}|${normalizeTitle(it.title)}|${it.year ?? ''}`;
  if (keys.has(k)) p(`same title/year as ${keys.get(k)}`);
  keys.set(k, it.id);
  if (it.parentId && !cat.items.some((x) => x.id === it.parentId)) p('parent series missing');
}
if (problems.length) {
  console.error(`catalog validation failed (${problems.length}):\n` + problems.slice(0, 100).join('\n'));
  process.exit(1);
}
console.log(`catalog valid: ${cat.items.length} items, all with source URL and check date`);
