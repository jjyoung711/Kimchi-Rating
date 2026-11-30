// Shared helpers for the catalog pipeline (collect -> normalise -> de-duplicate -> validate -> publish).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const RAW_DIR = path.join(ROOT, 'scripts', 'catalog', 'raw');
export const ITEMS_DIR = path.join(ROOT, 'catalog', 'items');
export const OUT_CATALOG = path.join(ROOT, 'catalog', 'catalog.json');
export const OUT_APP = path.join(ROOT, 'src', 'generated', 'catalog.json');
export const OUT_REVIEW = path.join(ROOT, 'catalog', 'review-queue.json');
export const OUT_REPORT = path.join(ROOT, 'catalog', 'REPORT.md');
export const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog', 'config.json'), 'utf8'));

/** Same rules as src/domain/normalize.ts (kept in sync by tests). */
export function normalizeTitle(input) {
  return String(input)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‘’ʼ`´']/g, '')
    .replace(/&/g, ' and ')
    .replace(/[.·]/g, '')
    .replace(/[‐-―\-_/:;,!?()"“”«»[\]{}+*#~|\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function slug(input) {
  return normalizeTitle(input)
    .replace(/[^a-z0-9가-힣 ]/g, '')
    .trim()
    .replace(/ /g, '-')
    .slice(0, 60) || 'untitled';
}

export const hasHangul = (s) => /[가-힣]/.test(s || '');

export function readTsv(file) {
  const lines = fs.readFileSync(file, 'utf8').split('\n').map((l) => l.replace(/\r$/, ''));
  const rows = [];
  let source = null;
  for (const l of lines) {
    if (!l.trim() || l.startsWith('#')) continue;
    const cols = l.split('\t');
    if (cols[0] === 'SOURCE') {
      source = { url: cols[1], declaredRows: Number(cols[2]) || null, note: cols[3] || '' };
      continue;
    }
    if (cols[0] === 'FAILED' || cols[0] === 'COVERAGE') continue;
    rows.push(cols.map((c) => c.trim()));
  }
  return { source, rows };
}

export function yearOf(dateStr) {
  const m = /^(\d{4})/.exec(dateStr || '');
  return m ? Number(m[1]) : null;
}

/** Raw genre words (from source pages) -> app genre ids. Unknown words are dropped, never guessed. */
const GENRE_WORDS = [
  [/romantic comedy|rom-?com/i, ['romantic_comedy']],
  [/melodrama|melo\b/i, ['melodrama']],
  [/romance/i, ['romance']],
  [/comedy/i, ['comedy']],
  [/thriller/i, ['thriller']],
  [/horror/i, ['horror']],
  [/action/i, ['action']],
  [/adventure/i, ['adventure']],
  [/documentary/i, ['documentary']],
  [/animation|animated/i, ['animation']],
  [/fantasy/i, ['fantasy']],
  [/sci-?fi|science fiction/i, ['sci_fi']],
  [/war\b/i, ['war']],
  [/historical|period/i, ['historical']],
  [/crime|noir/i, ['crime']],
  [/mystery/i, ['mystery']],
  [/musical/i, ['musical']],
  [/medical/i, ['medical']],
  [/legal/i, ['legal']],
  [/family/i, ['family']],
  [/sports?\b/i, ['sports']],
  [/\bdrama\b/i, ['drama']],
  [/variety/i, ['variety']],
  [/reality/i, ['reality']],
  [/talk/i, ['talk_show']],
  [/cooking|food|culinary/i, ['food_cooking']],
  [/travel/i, ['travel']],
  [/music|singing|k-?pop/i, ['music']],
  [/audition|survival/i, ['survival']],
  [/competition|contest/i, ['competition']],
  [/quiz/i, ['quiz_show']],
  [/game show/i, ['game_show']],
  [/sketch|gag/i, ['comedy_sketch']],
  [/parenting|childcare/i, ['parenting']],
  [/dating/i, ['dating']],
];

export function mapGenres(raw) {
  if (!raw) return [];
  const out = new Set();
  for (const part of String(raw).split(/[,/;]+/)) {
    for (const [re, ids] of GENRE_WORDS) if (re.test(part)) ids.forEach((g) => out.add(g));
  }
  if (out.has('romantic_comedy')) {
    out.delete('romance');
    out.delete('comedy');
  }
  return [...out];
}

export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 1) + '\n');
}
