#!/usr/bin/env node
// Catalog pipeline: read raw source files -> normalise -> de-duplicate -> validate -> publish.
// Re-runnable. Never touches anyone's diary. Item ids are kept stable in catalog/id-map.json
// so diary entries keep pointing at the same title after a catalog update.
//
//   node scripts/catalog/build.mjs
//
import fs from 'node:fs';
import path from 'node:path';
import {
  CONFIG, ITEMS_DIR, OUT_APP, OUT_CATALOG, OUT_REVIEW, RAW_DIR, ROOT,
  hasHangul, mapGenres, normalizeTitle, readTsv, slug, writeJson, yearOf,
} from './lib.mjs';

const RESEARCH_DATE = CONFIG.researchDate;
const START = CONFIG.scopeStartYear;
const END = Math.min(CONFIG.scopeEndYear, Number(RESEARCH_DATE.slice(0, 4)));
const ID_MAP_FILE = path.join(ROOT, 'catalog', 'id-map.json');
const idMap = fs.existsSync(ID_MAP_FILE) ? JSON.parse(fs.readFileSync(ID_MAP_FILE, 'utf8')) : {};

const review = []; // items that failed a check; never shown in the app catalog
const candidates = [];

function src(sourceKey, url, supports) {
  const cfg = CONFIG.sources[sourceKey] ?? {};
  return { url, checkedAt: cfg.checkedAt ?? RESEARCH_DATE, supports, publisher: cfg.publisher ?? sourceKey };
}

function cleanTitle(t) {
  return String(t || '').replace(/\s+/g, ' ').trim();
}

function add(c, file) {
  c.title = cleanTitle(c.title);
  c.file = file;
  if (!c.title) return review.push({ ...c, reason: 'missing English title' });
  candidates.push(c);
}

// ---------- 1. Collect from raw files ----------
for (const f of fs.readdirSync(RAW_DIR).filter((f) => f.endsWith('.tsv')).sort()) {
  const full = path.join(RAW_DIR, f);
  const { source, rows } = readTsv(full);
  if (!source) continue;
  let m;
  if ((m = /^wikipedia-films-(\d{4})\.tsv$/.exec(f))) {
    const fileYear = Number(m[1]);
    for (const [title, ko, date, genre] of rows) {
      const year = yearOf(date) ?? fileYear;
      add({
        type: 'movie', title, titleKo: hasHangul(ko) ? ko : undefined, year, releaseDate: date,
        genres: mapGenres(genre), sources: [src('wikipedia-films', source.url, ['title', 'year', 'type', 'korean_title'])],
        flags: [
          ...(hasHangul(ko) ? [] : ['no-korean-title']),
          ...(year !== fileYear ? ['year-differs-from-list'] : []),
          ...(/\(/.test(title) ? ['title-has-note'] : []),
        ],
      }, f);
    }
  } else if ((m = /^wikipedia-tv-(\d{4})\.tsv$/.exec(f))) {
    const fileYear = Number(m[1]);
    for (const [kind, title, ko, network, date] of rows) {
      const year = yearOf(date) ?? fileYear;
      add({
        type: kind === 'D' ? 'drama' : kind === 'S' ? 'tv_show' : 'unknown',
        title, titleKo: hasHangul(ko) ? ko : undefined, year, releaseDate: /^\d{4}/.test(date || '') ? date : undefined,
        network: network || undefined, genres: [],
        sources: [src('wikipedia-tv', source.url, kind === 'U' ? ['title', 'year'] : ['title', 'year', 'type'])],
        flags: [...(kind === 'U' ? ['type-unclear'] : []), ...(date ? [] : ['no-date'])],
      }, f);
    }
  } else if (/^wikipedia-korean-dramas-index/.test(f)) {
    for (const [title, first, last, network] of rows) {
      const year = Number(first) || null;
      const endYear = Number(last) || undefined;
      if (!year) continue;
      if (year < START && !(endYear && endYear >= START)) continue; // out of scope
      add({
        type: 'drama', title, year, endYear, network: network || undefined, genres: [],
        sources: [src('wikipedia-korean-dramas-index', source.url, ['title', 'year', 'type'])], flags: [],
      }, f);
    }
  } else if (/^wikipedia-tv-shows-articles/.test(f)) {
    for (const [url, title, ko, genre, network, first, last, scripted, country] of rows) {
      if (title === 'FAILED' || !first) continue;
      if (country && !/korea/i.test(country)) {
        review.push({ title, reason: `country of origin is "${country}"`, file: f });
        continue;
      }
      const year = yearOf(first);
      const ongoing = /present/i.test(last || '');
      const endYear = yearOf(last) ?? undefined;
      if (!year) continue;
      if (year < START && !(ongoing || (endYear && endYear >= START))) continue;
      const coProduction = country && /[;,]/.test(country);
      add({
        type: /^yes/i.test(scripted) ? 'drama' : 'tv_show',
        // Wikipedia article titles carry disambiguation like "(TV program)"; drop it.
        title: title.replace(/\s*\((?:[^)]*\b(?:TV|television|program|programme|series|show|game show)\b[^)]*)\)\s*$/i, ''),
        notes: coProduction ? `Co-production (${country}); included because South Korea is a country of origin on the source.` : undefined,
        titleKo: hasHangul(ko) ? ko : undefined,
        year, endYear, ongoing, releaseDate: first, network: network || undefined, genres: mapGenres(genre),
        sources: [src('wikipedia-tv-shows-articles', url, ['title', 'year', 'type', 'korean_title', 'network'])], flags: [],
      }, f);
    }
  } else if (/^wikipedia-youtube-most-subscribed/.test(f)) {
    const asOf = source.note || '';
    for (const [name, subsM, lang, category, url] of rows) {
      const count = Math.round(parseFloat(subsM) * 1_000_000);
      const latin = (name.match(/[A-Za-z][A-Za-z0-9 .&'-]*/g) || []).join(' ').trim();
      add({
        type: 'youtube', title: name,
        altTitles: hasHangul(name) && latin ? [latin] : [],
        genres: mapGenres(category),
        youtube: {
          channelId: null, url: url || '', origin: 'unclassified',
          subscribers: Number.isFinite(count) ? { count, asOf: asOf.replace(/^as of /i, ''), source: source.url } : undefined,
          language: lang, category,
        },
        sources: [src('wikipedia-youtube-most-subscribed', source.url, ['channel_name', 'subscribers', 'country'])], flags: [],
      }, f);
    }
  } else if (/^viki-examples/.test(f)) {
    for (const [url, title, year, country, genres, eps, engsubs, ko] of rows) {
      if (title === 'FAILED') continue;
      const s = src('viki-examples', url, ['title', 'year', 'type', 'genres', 'english_subtitles']);
      add({
        type: 'drama', title, titleKo: hasHangul(ko) ? ko : undefined, year: Number(year), genres: mapGenres(genres),
        externalIds: { viki: url.split('/tv/')[1] ?? url }, sources: [s], flags: [],
        facts: engsubs === 'yes' ? { englishSubtitlesOrOverseas: s } : undefined,
        preferredTitle: true,
      }, f);
    }
  }
}

// TMDB raw files from collect-tmdb.mjs (only present after you run it with your own token).
// TMDB genre ids: 10764 Reality, 10767 Talk, 10763 News -> K-TV Show; 18 Drama, 10766 Soap -> K-Drama.
const TMDB_GENRE = { 28: 'action', 12: 'adventure', 16: 'animation', 35: 'comedy', 80: 'crime', 99: 'documentary', 18: 'drama', 10751: 'family',
  14: 'fantasy', 36: 'historical', 27: 'horror', 10402: 'music', 9648: 'mystery', 10749: 'romance', 878: 'sci_fi', 53: 'thriller', 10752: 'war',
  10759: 'action', 10765: 'fantasy', 10768: 'war', 10764: 'reality', 10767: 'talk_show' };
for (const f of fs.readdirSync(RAW_DIR).filter((x) => /^tmdb-(movie|tv)-\d{4}\.json$/.test(x)).sort()) {
  for (const r of JSON.parse(fs.readFileSync(path.join(RAW_DIR, f), 'utf8'))) {
    const g = r.genreIds ?? [];
    const type = r.kind === 'movie' ? 'movie' : g.some((x) => [10764, 10767, 10763].includes(x)) ? 'tv_show' : g.some((x) => [18, 10766].includes(x)) ? 'drama' : 'unknown';
    add({
      type, title: r.title, titleKo: hasHangul(r.originalTitle) ? r.originalTitle : undefined, year: yearOf(r.date), releaseDate: r.date,
      genres: [...new Set(g.map((x) => TMDB_GENRE[x]).filter(Boolean))], externalIds: { tmdb: `${r.kind}/${r.tmdbId}` },
      sources: [{ url: r.source, checkedAt: r.checkedAt, supports: type === 'unknown' ? ['title', 'year'] : ['title', 'year', 'type'], publisher: 'TMDB' }],
      flags: [...(type === 'unknown' ? ['type-unclear'] : []), ...(hasHangul(r.originalTitle) ? [] : ['no-korean-title'])],
    }, f);
  }
}

// Korean YouTube channels with an official channel id on Wikidata (collect-youtube-wikipedia.mjs).
const YT_FILE = path.join(RAW_DIR, 'youtube-wikipedia.json');
if (fs.existsSync(YT_FILE)) {
  const yt = JSON.parse(fs.readFileSync(YT_FILE, 'utf8'));
  for (const c of yt.items) {
    const s1 = { url: c.wikipedia, checkedAt: yt.checkedAt, supports: ['channel_name', 'country'], publisher: 'Wikipedia' };
    const s2 = { url: c.wikidata, checkedAt: yt.checkedAt, supports: ['youtube_channel_id', ...(c.titleKo ? ['korean_title'] : [])], publisher: 'Wikidata' };
    add({
      type: 'youtube', title: c.title, titleKo: c.titleKo, genres: [],
      youtube: { channelId: c.channelId, url: `https://www.youtube.com/channel/${c.channelId}`, origin: c.origin },
      sources: [s1, s2], flags: [],
    }, path.basename(YT_FILE));
  }
}

// Hand-curated items (catalog/items/*.json), each already in CatalogItem shape with sources.
if (fs.existsSync(ITEMS_DIR)) {
  for (const f of fs.readdirSync(ITEMS_DIR).filter((x) => x.endsWith('.json'))) {
    for (const it of JSON.parse(fs.readFileSync(path.join(ITEMS_DIR, f), 'utf8'))) add({ flags: [], ...it }, f);
  }
}

// ---------- 2. Resolve unclear types using another independent source ----------
const keyOf = (type, title, year) => `${type}|${normalizeTitle(title)}|${year ?? ''}`;
const known = new Map();
for (const c of candidates) if (c.type !== 'unknown') known.set(keyOf(c.type, c.title, c.year), c.type);
for (const c of candidates.filter((x) => x.type === 'unknown')) {
  const asDrama = known.get(keyOf('drama', c.title, c.year));
  const asShow = known.get(keyOf('tv_show', c.title, c.year));
  if (asDrama && !asShow) { c.type = 'drama'; c.flags = c.flags.filter((x) => x !== 'type-unclear'); }
  else if (asShow && !asDrama) { c.type = 'tv_show'; c.flags = c.flags.filter((x) => x !== 'type-unclear'); }
}

// ---------- 3. De-duplicate (same type + normalised title + year = same work) ----------
const merged = new Map();
for (const c of candidates) {
  const k = keyOf(c.type, c.title, c.year);
  const cur = merged.get(k);
  if (!cur) { merged.set(k, { ...c, files: [c.file], sources: [...c.sources], altTitles: [...(c.altTitles ?? [])] }); continue; }
  cur.files.push(c.file);
  for (const s of c.sources) if (!cur.sources.some((x) => x.url === s.url)) cur.sources.push(s);
  if (c.preferredTitle && c.title !== cur.title) { cur.altTitles.push(cur.title); cur.title = c.title; cur.preferredTitle = true; }
  else if (c.title !== cur.title && !cur.altTitles.includes(c.title)) cur.altTitles.push(c.title);
  for (const a of c.altTitles ?? []) if (!cur.altTitles.includes(a) && a !== cur.title) cur.altTitles.push(a);
  cur.titleKo ??= c.titleKo;
  cur.network ??= c.network;
  cur.releaseDate ??= c.releaseDate;
  cur.endYear = Math.max(cur.endYear ?? 0, c.endYear ?? 0) || undefined;
  cur.ongoing = cur.ongoing || c.ongoing;
  if (!cur.genres.length) cur.genres = c.genres;
  cur.externalIds = { ...(cur.externalIds ?? {}), ...(c.externalIds ?? {}) };
  cur.facts = { ...(cur.facts ?? {}), ...(c.facts ?? {}) };
  if (c.youtube && !cur.youtube?.channelId) cur.youtube = { ...(cur.youtube ?? {}), ...c.youtube, subscribers: cur.youtube?.subscribers ?? c.youtube.subscribers };
  // a second independent listing clears "type unclear"
  cur.flags = cur.flags.filter((f) => c.flags.includes(f));
}

// ---------- 4. Cross-year conflicts: the same work listed with two different first years ----------
const byTitle = new Map();
for (const it of merged.values()) {
  const k = `${it.type}|${normalizeTitle(it.title)}`;
  if (!byTitle.has(k)) byTitle.set(k, []);
  byTitle.get(k).push(it);
}
for (const group of byTitle.values()) {
  if (group.length < 2) continue;
  for (let i = 0; i < group.length; i++) {
    for (let j = i + 1; j < group.length; j++) {
      const a = group[i], b = group[j];
      const sameKo = a.titleKo && a.titleKo === b.titleKo;
      const sameNetwork = a.network && b.network && a.network.split(/[ /]/)[0] === b.network.split(/[ /]/)[0];
      if (!(sameKo || sameNetwork)) continue; // different works that share a title (remakes, etc.)
      const sa = new Set(a.files).size, sb = new Set(b.files).size;
      if (sa === sb) { a.conflict = b.conflict = true; }
      else (sa < sb ? a : b).conflict = true;
    }
  }
}

// ---------- 4b. Korean titles from Wikidata, for works our English sources list without one ----------
// Applied after the conflict check so it never changes which titles are published.
// (scripts/catalog/collect-korean-titles.mjs checks country of origin = South Korea and the year first.)
const KO_FILE = path.join(RAW_DIR, 'korean-titles.json');
if (fs.existsSync(KO_FILE)) {
  const ko = JSON.parse(fs.readFileSync(KO_FILE, 'utf8'));
  const byCurrent = new Map([...merged.values()].map((m) => [keyOf(m.type, m.title, m.year), m]));
  for (const k of ko.items) {
    const cur = byCurrent.get(keyOf(k.type, k.title, k.year ?? undefined));
    if (!cur || cur.titleKo || !hasHangul(k.titleKo)) continue;
    cur.titleKo = k.titleKo;
    const s = { url: k.wikidata, checkedAt: ko.checkedAt, supports: ['korean_title'], publisher: 'Wikidata' };
    cur.facts = { ...(cur.facts ?? {}), koreanTitle: s };
    cur.sources.push(s);
    cur.flags = (cur.flags ?? []).filter((f) => f !== 'no-korean-title');
  }
}

// ---------- 4c. More titles from Wikipedia categories + Wikidata ----------
// collect-wikipedia-categories.mjs (English Wikipedia) and collect-kowiki-categories.mjs (Korean Wikipedia).
// A title already in the catalog (same Wikidata item, or same English or Korean name with the year within
// one) is never added twice; it only gains a missing Korean title / an alternative English title.
{
  const byName = new Map(); // normalised name -> items
  const index = (name, it) => {
    const k = normalizeTitle(name ?? '');
    if (!k) return;
    if (!byName.has(k)) byName.set(k, []);
    if (!byName.get(k).includes(it)) byName.get(k).push(it);
  };
  const indexItem = (it) => [it.title, it.titleKo, ...(it.altTitles ?? [])].forEach((n) => index(n, it));
  for (const it of merged.values()) indexItem(it);
  const near = (a, b) => a.year && b.year && Math.abs(a.year - b.year) <= 1;
  const seenWd = new Set();
  for (const it of merged.values()) for (const s of it.sources) if (/wikidata\.org\/wiki\/Q\d+$/.test(s.url)) seenWd.add(s.url);
  const channels = new Set([...merged.values()].map((it) => it.youtube?.channelId).filter(Boolean));
  for (const file of ['wikipedia-categories.json', 'kowiki-categories.json']) {
    const full = path.join(RAW_DIR, file);
    if (!fs.existsSync(full)) continue;
    const extra = JSON.parse(fs.readFileSync(full, 'utf8'));
    let added = 0, enriched = 0, typed = 0;
    for (const x of extra.items) {
      if (x.wikidata && seenWd.has(x.wikidata)) continue;
      if (x.wikidata) seenWd.add(x.wikidata);
      const wdSrc = x.wikidata && { url: x.wikidata, checkedAt: extra.checkedAt, supports: ['korean_title', 'country'], publisher: 'Wikidata' };
      if (x.type === 'youtube') {
        if (!x.channelId || channels.has(x.channelId)) continue;
        if ((byName.get(normalizeTitle(x.title)) ?? []).some((it) => it.type === 'youtube')) continue;
        channels.add(x.channelId);
        const it = {
          type: 'youtube', title: x.title, titleKo: x.titleKo, genres: [], altTitles: [],
          youtube: { channelId: x.channelId, url: `https://www.youtube.com/channel/${x.channelId}`, origin: x.origin },
          sources: [
            { url: x.kowiki, checkedAt: extra.checkedAt, supports: ['channel_name', 'korean_title', 'country'], publisher: 'Wikipedia (Korean)' },
            ...(wdSrc ? [{ ...wdSrc, supports: ['youtube_channel_id'] }] : []),
          ],
          files: [file], flags: [],
        };
        merged.set(keyOf('youtube', it.title, undefined), it);
        indexItem(it);
        added++;
        continue;
      }
      const same = [x.title, ...(x.altTitles ?? []), x.titleKo]
        .flatMap((n) => byName.get(normalizeTitle(n ?? '')) ?? [])
        .filter((it) => it.type !== 'youtube' && near(it, x) && (it.type === x.type || it.type === 'unknown' || (x.type !== 'movie' && it.type !== 'movie')));
      if (same.length) {
        const cur = same[0];
        // An unclear-type row from a list page gets its type from this article-level source.
        if (cur.type === 'unknown') {
          merged.delete(keyOf(cur.type, cur.title, cur.year));
          cur.type = x.type;
          cur.flags = (cur.flags ?? []).filter((f) => f !== 'type-unclear');
          const typeSrc = x.kowiki
            ? { url: x.kowiki, checkedAt: extra.checkedAt, supports: ['type'], publisher: 'Wikipedia (Korean)' }
            : { url: x.wikipedia, checkedAt: extra.checkedAt, supports: ['title', 'year', 'type'], publisher: 'Wikipedia' };
          if (!cur.sources.some((s) => s.url === typeSrc.url)) cur.sources.push(typeSrc);
          const k = keyOf(cur.type, cur.title, cur.year);
          if (merged.has(k)) { indexItem(merged.get(k)); continue; } // already there under this type
          merged.set(k, cur);
          typed++;
        }
        const koSrc = wdSrc ?? (x.kowiki && { url: x.kowiki, checkedAt: extra.checkedAt, supports: ['korean_title'], publisher: 'Wikipedia (Korean)' });
        if (!cur.titleKo && x.titleKo && koSrc) {
          cur.titleKo = x.titleKo;
          cur.facts = { ...(cur.facts ?? {}), koreanTitle: koSrc };
          cur.sources.push(koSrc);
          cur.flags = (cur.flags ?? []).filter((f) => f !== 'no-korean-title');
          enriched++;
        }
        for (const a of [x.title, ...(x.altTitles ?? [])]) {
          if (normalizeTitle(a) !== normalizeTitle(cur.title) && !(cur.altTitles ?? []).some((b) => normalizeTitle(b) === normalizeTitle(a))) (cur.altTitles ??= []).push(a);
        }
        indexItem(cur);
        continue;
      }
      const sources = x.kowiki
        ? [
            { url: x.kowiki, checkedAt: extra.checkedAt, supports: ['korean_title', 'year', 'type', 'country'], publisher: 'Wikipedia (Korean)' },
            ...(x.englishTitleSource && x.englishTitleSource !== x.kowiki
              ? [{ url: x.englishTitleSource, checkedAt: extra.checkedAt, supports: ['title'], publisher: /wikidata/.test(x.englishTitleSource) ? 'Wikidata' : 'Wikipedia' }]
              : []),
            ...(wdSrc && x.englishTitleSource !== x.wikidata ? [wdSrc] : []),
          ]
        : [{ url: x.wikipedia, checkedAt: extra.checkedAt, supports: ['title', 'year', 'type'], publisher: 'Wikipedia' }, ...(wdSrc ? [wdSrc] : [])];
      if (x.kowiki && x.englishTitleSource === x.kowiki) sources[0].supports.unshift('title');
      const it = {
        type: x.type, title: x.title, altTitles: x.altTitles ?? [], titleKo: x.titleKo, year: x.year, endYear: x.endYear,
        releaseDate: x.releaseDate, genres: [], sources,
        facts: x.titleKo ? { koreanTitle: x.kowiki ? sources[0] : wdSrc } : undefined, files: [file], flags: [],
      };
      const k = keyOf(it.type, it.title, it.year);
      if (merged.has(k)) continue;
      merged.set(k, it);
      indexItem(it);
      added++;
    }
    console.log(`${file}: ${added} added, ${typed} unclear-type titles confirmed, ${enriched} existing titles got a Korean title`);
  }
}

// ---------- 4d. Korean Wikipedia article name as an extra searchable name (collect-kowiki-names.mjs) ----------
const KN_FILE = path.join(RAW_DIR, 'kowiki-names.json');
if (fs.existsSync(KN_FILE)) {
  const kn = JSON.parse(fs.readFileSync(KN_FILE, 'utf8'));
  let n = 0;
  for (const it of merged.values()) {
    const fromKo = it.sources.find((s) => /^https:\/\/ko\.wikipedia\.org\/wiki\//.test(s.url));
    const article = fromKo ? decodeURIComponent(fromKo.url.split('/wiki/')[1]).replace(/_/g, ' ') : it.sources.map((s) => kn.names[s.url]).find(Boolean);
    if (!article) continue;
    const name = article.replace(/\s*\([^)]*\)\s*$/, '').trim();
    if (!hasHangul(name) || [it.title, it.titleKo, ...(it.altTitles ?? [])].some((a) => normalizeTitle(a ?? '') === normalizeTitle(name))) continue;
    if (!it.titleKo) it.titleKo = name;
    else (it.altTitles ??= []).push(name);
    const url = 'https://ko.wikipedia.org/wiki/' + encodeURIComponent(article.replace(/ /g, '_'));
    if (!it.sources.some((s) => s.url === url)) it.sources.push({ url, checkedAt: kn.checkedAt, supports: ['korean_title'], publisher: 'Wikipedia (Korean)' });
    n++;
  }
  console.log(`korean article names: ${n} titles got an extra Korean name`);
}
// Other names people search by (abbreviations like "슬의생", spellings like "스카이 캐슬", other English
// titles), from the redirects Korean and English Wikipedia keep to each work's article.
for (const [file, keyOfItem] of [['kowiki-redirects.json', (it) => it.titleKo], ['enwiki-redirects.json', (it) => it.title]]) {
  const RD_FILE = path.join(RAW_DIR, file);
  if (!fs.existsSync(RD_FILE)) continue;
  const rd = JSON.parse(fs.readFileSync(RD_FILE, 'utf8')).names;
  for (const it of merged.values())
    for (const n of rd[keyOfItem(it)] ?? [])
      if (![it.title, it.titleKo, ...(it.altTitles ?? [])].some((a) => normalizeTitle(a ?? '') === normalizeTitle(n))) (it.altTitles ??= []).push(n);
}
// Korean titles written as "series - name" / "name: subtitle" are also searchable by each part ("도깨비").
for (const it of merged.values()) {
  if (!it.titleKo) continue;
  for (const part of it.titleKo.split(/\s+[-–—]\s+|:\s+/).map((x) => x.trim())) {
    if (part.length < 2 || !hasHangul(part) || part === it.titleKo) continue;
    if (![it.title, it.titleKo, ...(it.altTitles ?? [])].some((a) => normalizeTitle(a ?? '') === normalizeTitle(part))) (it.altTitles ??= []).push(part);
  }
}

// ---------- 5. Validate ----------
const published = [];
for (const it of merged.values()) {
  const reasons = [];
  if (!['drama', 'movie', 'tv_show', 'youtube'].includes(it.type)) reasons.push('content type not confirmed by a source');
  if (it.type !== 'youtube') {
    if (!it.year) reasons.push('year not confirmed');
    else if (it.year > END) reasons.push('outside collection range');
    else if (it.year < START && !(it.ongoing || (it.endYear ?? 0) >= START)) reasons.push(`before ${START} and not airing in ${START}+`);
  }
  if (it.releaseDate && /^\d{4}-\d{2}-\d{2}$/.test(it.releaseDate) && it.releaseDate > RESEARCH_DATE) reasons.push('release date is after the research date');
  if (!it.sources.length || it.sources.some((s) => !s.url || !s.checkedAt)) reasons.push('missing source URL or check date');
  if (it.conflict) reasons.push('same work listed with different years; needs manual check');
  if (it.flags.includes('no-korean-title')) reasons.push('no Korean title on the source; Korean production not confirmed');
  if (it.flags.includes('title-has-note')) reasons.push('title contains an editorial note');
  if (it.flags.includes('type-unclear')) reasons.push('content type not confirmed by a source');
  if (reasons.length) { review.push({ title: it.title, year: it.year, type: it.type, reason: [...new Set(reasons)].join('; '), sources: it.sources.map((s) => s.url) }); continue; }
  published.push(it);
}

// ---------- 5b. Same work listed twice with first years one apart (sources disagree on the year) ----------
// Same type + same Korean title + year within one + English titles that differ by at most a typo
// (never when they differ in a number, so seasons stay apart). The copy with more sources stays;
// the other's id is kept as a former id so diary entries saved under it still resolve.
const editDistance = (a, b) => {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
  }
  return d[b.length];
};
const yearDupes = []; // [kept, dropped, kept's original key]
{
  const koKey = (it) => normalizeTitle(it.titleKo ?? (hasHangul(it.title) ? it.title : '')).replace(/\s/g, '');
  const byKo = new Map();
  for (const it of published) if (koKey(it) && it.year) {
    const k = `${it.type}|${koKey(it)}`;
    byKo.set(k, [...(byKo.get(k) ?? []), it]);
  }
  const dated = (it) => !!it.releaseDate && it.releaseDate.startsWith(String(it.year));
  // 2 = its own English Wikipedia article, 1 = an English Wikipedia list, 0 = neither
  const enWiki = (it) => Math.max(0, ...it.sources.filter((x) => x.url.startsWith('https://en.wikipedia.org/wiki/')).map((x) => (/\/wiki\/(List_of|\d{4}_in)/.test(x.url) ? 1 : 2)));
  const better = (a, b) => dated(a) !== dated(b) ? dated(a) : a.sources.length !== b.sources.length ? a.sources.length > b.sources.length : a.year < b.year;
  const dropped = new Set();
  for (const group of byKo.values()) for (const a of group) for (const b of group) {
    if (a === b || dropped.has(a) || dropped.has(b) || Math.abs(a.year - b.year) > 1) continue;
    const ta = normalizeTitle(a.title).replace(/\s/g, ''), tb = normalizeTitle(b.title).replace(/\s/g, '');
    const marks = (s) => s.replace(/[^0-9ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]/g, '');
    if (marks(a.title) !== marks(b.title)) continue;
    if (!(hasHangul(a.title) || hasHangul(b.title) || editDistance(ta, tb) <= 2)) continue;
    const [keep, drop] = better(a, b) ? [a, b] : [b, a];
    const origKey = keyOf(keep.type, keep.title, keep.year);
    dropped.add(drop);
    yearDupes.push([keep, drop, origKey]);
    // English title: prefer Latin letters, then the copy with its own English Wikipedia article.
    if ((hasHangul(keep.title) && !hasHangul(drop.title)) || (!hasHangul(drop.title) && enWiki(drop) > enWiki(keep))) [keep.title, drop.title] = [drop.title, keep.title];
    for (const s of drop.sources) if (!keep.sources.some((x) => x.url === s.url)) keep.sources.push(s);
    keep.titleKo ??= drop.titleKo ?? (hasHangul(drop.title) ? drop.title : undefined);
    for (const t of [drop.title, ...(drop.altTitles ?? [])]) if (normalizeTitle(t) !== normalizeTitle(keep.title) && !(keep.altTitles ??= []).includes(t)) keep.altTitles.push(t);
  }
  for (let i = published.length - 1; i >= 0; i--) if (dropped.has(published[i])) published.splice(i, 1);
  if (yearDupes.length) console.log(`merged ${yearDupes.length} works listed twice with years one apart`);
}

// ---------- 6. Stable ids + season links ----------
const PREFIX = { drama: 'kd', movie: 'km', tv_show: 'ks', youtube: 'ky' };
const usedIds = new Set(Object.values(idMap));
for (const it of published) {
  const k = keyOf(it.type, it.title, it.year);
  let id = idMap[k];
  if (!id) {
    const base = `${PREFIX[it.type]}-${slug(it.title)}${it.year ? '-' + it.year : ''}`;
    id = base;
    for (let n = 2; usedIds.has(id); n++) id = `${base}-${n}`;
    idMap[k] = id;
    usedIds.add(id);
  }
  it.id = id;
}
// Short names of well-known titles that Wikipedia keeps no redirect for ("선업튀"), checked by hand on
// Korean Wikipedia (see the file's note). Keyed by catalog id.
{
  const AB_FILE = path.join(RAW_DIR, 'kowiki-abbreviations.json');
  const ab = fs.existsSync(AB_FILE) ? JSON.parse(fs.readFileSync(AB_FILE, 'utf8')).names : {};
  for (const it of published)
    for (const n of ab[it.id] ?? [])
      if (![it.title, it.titleKo, ...(it.altTitles ?? [])].some((a) => normalizeTitle(a ?? '') === normalizeTitle(n))) (it.altTitles ??= []).push(n);
}
// Ids of merged duplicates keep pointing at the copy that stayed (diary entries may use them).
for (const [keep, drop, origKey] of yearDupes) {
  // drop.title may have been swapped with keep's, so look up both of the copies' original keys.
  for (const k of [origKey, keyOf(drop.type, drop.title, drop.year), keyOf(drop.type, keep.title, drop.year)]) {
    const former = idMap[k];
    if (former && former !== keep.id && !(keep.formerIds ?? []).includes(former)) (keep.formerIds ??= []).push(former);
  }
}
const byNorm = new Map();
for (const it of published) if (it.type === 'drama' || it.type === 'tv_show') {
  const k = `${it.type}|${normalizeTitle(it.title)}`;
  if (!byNorm.has(k)) byNorm.set(k, []);
  byNorm.get(k).push(it);
}
for (const it of published) {
  if (it.type !== 'drama' && it.type !== 'tv_show') continue;
  const m = /^(.*\S)\s+(?:season\s+)?(\d{1,2})$/i.exec(it.title);
  if (!m || Number(m[2]) < 2) continue;
  const parents = (byNorm.get(`${it.type}|${normalizeTitle(m[1])}`) ?? []).filter((p) => (p.year ?? 0) <= (it.year ?? 0));
  if (parents.length !== 1) continue;
  const parent = parents[0];
  parent.seasons ??= [];
  parent.seasons.push({ id: it.id, number: Number(m[2]), title: it.title, year: it.year });
  it.parentId = parent.id;
}

// ---------- 7. Publish ----------
const out = published
  .map((it) => {
    const englishTitleSource = it.sources.find((s) => s.supports.includes('title') || s.supports.includes('channel_name'));
    const item = {
      id: it.id, type: it.type, title: it.title,
      ...(it.titleKo ? { titleKo: it.titleKo } : {}),
      ...(it.altTitles?.length ? { altTitles: [...new Set(it.altTitles)].filter((a) => a !== it.title) } : {}),
      ...(it.year ? { year: it.year } : {}),
      ...(it.endYear && it.endYear !== it.year ? { endYear: it.endYear } : {}),
      ...(it.ongoing ? { ongoing: true } : {}),
      ...(it.releaseDate ? { releaseDate: it.releaseDate } : {}),
      ...(it.network ? { network: it.network } : {}),
      ...(it.notes ? { notes: it.notes } : {}),
      genres: it.genres ?? [],
      ...(it.seasons ? { seasons: it.seasons.sort((a, b) => a.number - b.number) } : {}),
      ...(it.parentId ? { parentId: it.parentId } : {}),
      ...(it.formerIds ? { formerIds: it.formerIds } : {}),
      ...(it.externalIds && Object.keys(it.externalIds).length ? { externalIds: it.externalIds } : {}),
      ...(it.youtube ? { youtube: it.youtube } : {}),
      facts: { englishTitle: englishTitleSource, ...(it.facts ?? {}) },
      sources: it.sources,
      verification: 'source-listed',
    };
    if (!item.altTitles?.length) delete item.altTitles;
    return item;
  })
  .sort((a, b) => a.type.localeCompare(b.type) || a.title.localeCompare(b.title) || (a.year ?? 0) - (b.year ?? 0));

writeJson(ID_MAP_FILE, Object.fromEntries(Object.entries(idMap).sort()));
writeJson(OUT_CATALOG, { generatedAt: RESEARCH_DATE, scope: `${START}-${END}`, count: out.length, items: out });
writeJson(OUT_REVIEW, { count: review.length, items: review });
// App copy: smaller (no per-source "supports" lists), loaded lazily and cached offline.
fs.mkdirSync(path.dirname(OUT_APP), { recursive: true });
// Kept small on purpose: every phone downloads this once per catalog version (then it is cached offline).
const appItems = out.map(({ facts, verification, genres, ...it }) => ({
  ...it,
  genres: genres ?? [],
  ...(facts?.englishSubtitlesOrOverseas ? { facts: { englishSubtitlesOrOverseas: facts.englishSubtitlesOrOverseas } } : {}),
}));
fs.writeFileSync(OUT_APP, JSON.stringify({ version: RESEARCH_DATE, items: appItems }));
console.log(`catalog: ${out.length} published, ${review.length} in review queue`);

// "Hot 100" lists (catalog/hot.json from collect-hot.mjs): only ids that are still published.
const HOT_FILE = path.join(ROOT, 'catalog', 'hot.json');
const publishedIds = new Set(out.map((i) => i.id));
const hot = fs.existsSync(HOT_FILE) ? JSON.parse(fs.readFileSync(HOT_FILE, 'utf8')) : { lists: {} };
for (const k of Object.keys(hot.lists)) hot.lists[k] = hot.lists[k].filter((x) => publishedIds.has(x.id));
fs.writeFileSync(path.join(path.dirname(OUT_APP), 'hot.json'), JSON.stringify(hot));

// Who acted in what (scripts/catalog/collect-cast.mjs), turned round to actor -> titles for the app.
const CAST_FILE = path.join(RAW_DIR, 'cast.json');
const rawCast = fs.existsSync(CAST_FILE) ? JSON.parse(fs.readFileSync(CAST_FILE, 'utf8')) : { people: {}, titles: {} };
const castIds = out.map((i) => i.id).filter((id) => rawCast.titles[id]?.cast.length);
const inTitles = new Map();
castIds.forEach((id, i) => rawCast.titles[id].cast.forEach((q) => inTitles.set(q, [...(inTitles.get(q) ?? []), i])));
const castPeople = [...inTitles].map(([id, list]) => ({ id, ...rawCast.people[id], in: list }));
for (const p of castPeople) if (!p.aka?.length) delete p.aka;
fs.writeFileSync(path.join(path.dirname(OUT_APP), 'cast.json'), JSON.stringify({ ids: castIds, people: castPeople }));
const noCast = out.filter((i) => i.type !== 'youtube' && !rawCast.titles[i.id]).length;
console.log(`cast: ${castPeople.length} actors in ${castIds.length} titles${noCast ? `; ${noCast} titles never looked up, run collect-cast.mjs` : ''}`);

// ---- "Where can I watch?" data (separate from the catalog) ----
// Each file in catalog/availability/ is a JSON array of rows:
// { catalogId, country, serviceId, offer, link?, source, sourceUrl, checkedAt, englishSubtitles? }
const AVAIL_DIR = path.join(ROOT, 'catalog', 'availability');
const OFFERS = new Set(['subscription', 'free', 'free_with_ads', 'rent', 'buy']);
const ids = new Set(out.map((i) => i.id));
const avail = [];
let availRejected = 0;
if (fs.existsSync(AVAIL_DIR)) {
  for (const f of fs.readdirSync(AVAIL_DIR).filter((x) => x.endsWith('.json')).sort()) {
    for (const r of JSON.parse(fs.readFileSync(path.join(AVAIL_DIR, f), 'utf8'))) {
      const ok =
        ids.has(r.catalogId) && /^[A-Z]{2}$/.test(r.country ?? '') && r.serviceId && OFFERS.has(r.offer) &&
        /^https:\/\//.test(r.sourceUrl ?? '') && /^\d{4}-\d{2}-\d{2}$/.test(r.checkedAt ?? '') && r.checkedAt <= RESEARCH_DATE &&
        (!r.link || /^https:\/\//.test(r.link));
      if (ok) avail.push(r);
      else availRejected++;
    }
  }
}
fs.writeFileSync(path.join(path.dirname(OUT_APP), 'availability.json'), JSON.stringify({ version: RESEARCH_DATE, items: avail }));
console.log(`availability: ${avail.length} rows${availRejected ? `, ${availRejected} rejected (missing source, date or catalog id)` : ''}`);
