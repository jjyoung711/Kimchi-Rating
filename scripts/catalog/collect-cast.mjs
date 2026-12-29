#!/usr/bin/env node
// Who acted in each title, for "search by actor".
// Read from the cast section and infobox of the title's own English and Korean Wikipedia articles, plus the
// cast list (P161) of its Wikidata item. Only linked names count: each one is resolved to a Wikidata person,
// who must be human and work as a performer. That drops characters, crew and historical figures, and joins the
// English and Korean spellings of one actor.
// Output: scripts/catalog/raw/cast.json, keyed by catalog id, read by build.mjs.
//
//   NODE_USE_ENV_PROXY=1 node scripts/catalog/collect-cast.mjs          titles that were never looked up (new ones)
//   NODE_USE_ENV_PROXY=1 node scripts/catalog/collect-cast.mjs --all    everything again
//
import fs from 'node:fs';
import path from 'node:path';
import { OUT_CATALOG, RAW_DIR, hasHangul } from './lib.mjs';
import { api, articlesOf, sleep } from './wiki.mjs';
import { castLinks } from './cast-parse.mjs';

const OUT = path.join(RAW_DIR, 'cast.json');
const today = new Date().toISOString().slice(0, 10);
const old = !process.argv.includes('--all') && fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { people: {}, titles: {} };

const { items } = JSON.parse(fs.readFileSync(OUT_CATALOG, 'utf8'));
const todo = items.filter((it) => it.type !== 'youtube' && !old.titles[it.id]);
console.log('titles to look up:', todo.length);
if (!todo.length) process.exit(0);

const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const HOST = { en: 'en.wikipedia.org', ko: 'ko.wikipedia.org' };
/** Asks a wiki about many pages; yields [asked title, page] with redirects followed. */
async function pages(wiki, titles, params, size = 50) {
  const out = new Map();
  let done = 0;
  for (const batch of chunks([...new Set(titles)], size)) {
    const got = new Map();
    const norm = new Map();
    let cont = {};
    while (cont) {
      const j = await api(HOST[wiki], { action: 'query', redirects: '1', titles: batch.join('|'), ...params, ...cont });
      for (const n of [...(j.query?.normalized ?? []), ...(j.query?.redirects ?? [])]) norm.set(n.from, n.to);
      for (const p of j.query?.pages ?? []) got.set(p.title, { ...(got.get(p.title) ?? {}), ...p });
      cont = j.continue ?? null;
      await sleep(400);
    }
    for (const t of batch) {
      let x = t;
      for (let k = 0; k < 3 && norm.has(x); k++) x = norm.get(x);
      const p = got.get(x);
      if (p && !p.missing) out.set(t, p);
    }
    done += batch.length;
    process.stdout.write(`\r${wiki} ${params.prop} ${done}/${titles.length}  `);
  }
  console.log();
  return out;
}

// 1. Articles, and the Korean article + Wikidata item behind each English one
const art = await articlesOf(todo);
const qidOf = new Map();
for (const it of todo) {
  const q = it.sources.map((s) => /wikidata\.org\/wiki\/(Q\d+)$/.exec(s.url)?.[1]).find(Boolean);
  if (q) qidOf.set(it.id, q);
}
for (const it of todo) {
  const m = it.sources.map((s) => /^https:\/\/ko\.wikipedia\.org\/wiki\/([^#?]+)$/.exec(s.url)?.[1]).find(Boolean);
  if (m) art.get(it.id).ko ??= decodeURIComponent(m).replace(/_/g, ' ');
}
const bare = [...art].filter(([id, a]) => a.en && (!a.ko || !qidOf.has(id)));
const linked = await pages('en', bare.map(([, a]) => a.en), { prop: 'langlinks|pageprops', lllang: 'ko', lllimit: 'max', ppprop: 'wikibase_item' });
for (const [id, a] of bare) {
  const p = linked.get(a.en);
  a.ko ??= p?.langlinks?.[0]?.title;
  if (!qidOf.has(id) && p?.pageprops?.wikibase_item) qidOf.set(id, p.pageprops.wikibase_item);
}

// 2. Linked names in the cast lists
const names = new Map(todo.map((it) => [it.id, []])); // id -> ["en|Gong Yoo", "ko|공유 (배우)"], in billing order
for (const wiki of ['en', 'ko']) {
  const want = [...art].filter(([, a]) => a[wiki]);
  const text = await pages(wiki, want.map(([, a]) => a[wiki]), { prop: 'revisions', rvprop: 'content', rvslots: 'main' });
  for (const [id, a] of want) names.get(id).push(...castLinks(text.get(a[wiki])?.revisions?.[0]?.slots?.main?.content ?? '', wiki));
}

// 3. Names -> Wikidata people
const personOf = new Map(); // "en|Gong Yoo" -> Q…
for (const wiki of ['en', 'ko']) {
  const links = [...new Set([...names.values()].flat())].filter((n) => n.startsWith(wiki + '|')).map((n) => n.slice(3));
  for (const [t, p] of await pages(wiki, links, { prop: 'pageprops', ppprop: 'wikibase_item' })) {
    if (p.pageprops?.wikibase_item) personOf.set(`${wiki}|${t}`, p.pageprops.wikibase_item);
  }
}
const entity = new Map();
async function entities(ids, params, keep) {
  const list = [...new Set(ids)].filter((q) => !entity.has(q));
  let done = 0;
  for (const batch of chunks(list, 50)) {
    const j = await api('www.wikidata.org', { action: 'wbgetentities', ids: batch.join('|'), languages: 'en|ko|mul', ...params });
    for (const q of batch) entity.set(q, keep(j.entities?.[q]));
    process.stdout.write(`\rwikidata ${(done += batch.length)}/${list.length}  `);
    await sleep(400);
  }
  console.log();
}
const claim = (e, p) => (e?.claims?.[p] ?? []).filter((c) => c.rank !== 'deprecated').map((c) => c.mainsnak?.datavalue?.value).filter(Boolean);

const p161 = new Map();
for (const batch of chunks([...new Set(qidOf.values())], 50)) {
  const j = await api('www.wikidata.org', { action: 'wbgetentities', ids: batch.join('|'), props: 'claims' });
  for (const q of batch) p161.set(q, claim(j.entities?.[q], 'P161').map((v) => v.id));
  await sleep(400);
}

// actor, film / TV / stage / voice / child / musical-theatre actor, singer, model, comedian, presenter, rapper, idol, video jockey, TV personality …
const PERFORMER = new Set('Q1954956 Q6399436 Q138858 Q44508716 Q33999 Q10800557 Q10798782 Q2259451 Q2405480 Q970153 Q948329 Q177220 Q488205 Q2252262 Q4610556 Q3357567 Q245068 Q947873 Q2722764 Q639669 Q5716684'.split(' '));
await entities([...personOf.values(), ...[...p161.values()].flat()], {
  props: 'labels|aliases|claims',
}, (e) => e && {
  human: claim(e, 'P31').some((v) => v.id === 'Q5'),
  jobs: claim(e, 'P106').map((v) => v.id),
  born: Number(claim(e, 'P569')[0]?.time?.slice(1, 5)) || null,
  en: e.labels?.en?.value ?? e.labels?.mul?.value,
  ko: e.labels?.ko?.value,
  aka: [...(e.aliases?.en ?? []), ...(e.aliases?.ko ?? [])].map((x) => x.value),
});
const dropped = new Map();
const performer = (q) => {
  const e = entity.get(q);
  if (!e?.human || (e.born && e.born < 1880)) return false;
  // No occupation on record: a linked person in a cast list, so take the list's word for it.
  if (!e.jobs.length || e.jobs.some((j) => PERFORMER.has(j))) return !!(e.en || e.ko);
  for (const j of e.jobs) dropped.set(j, (dropped.get(j) ?? 0) + 1);
  return false;
};

// 4. Keep
const titles = { ...old.titles };
const people = { ...old.people };
for (const it of todo) {
  const cast = [...new Set([...names.get(it.id).map((n) => personOf.get(n)), ...(p161.get(qidOf.get(it.id)) ?? [])])].filter((q) => q && performer(q));
  const a = art.get(it.id);
  titles[it.id] = { checkedAt: today, ...(a.en ? { en: a.en } : {}), ...(a.ko ? { ko: a.ko } : {}), ...(qidOf.has(it.id) ? { wikidata: qidOf.get(it.id) } : {}), cast };
  for (const q of cast) {
    const e = entity.get(q);
    const latin = e.en && !hasHangul(e.en) ? e.en : undefined;
    const ko = hasHangul(e.ko) ? e.ko : hasHangul(e.en) ? e.en : undefined;
    people[q] = { ...(latin ? { en: latin } : {}), ...(ko ? { ko } : {}), ...(e.born ? { born: e.born } : {}), aka: [...new Set(e.aka)].filter((x) => x !== latin && x !== ko && (hasHangul(x) || /^[\x20-\u024f’]+$/.test(x))) };
  }
}
const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
// One line per title / person keeps the file small and its diffs readable
const lines = (o) => Object.entries(sorted(o)).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n');
fs.writeFileSync(OUT, `{"people":{\n${lines(people)}\n},"titles":{\n${lines(titles)}\n}}\n`);

const have = todo.filter((it) => titles[it.id].cast.length);
console.log(`cast found for ${have.length} of ${todo.length} titles; ${Object.keys(people).length} people in all`);
for (const t of ['drama', 'movie', 'tv_show']) console.log(` ${t}: ${have.filter((i) => i.type === t).length}/${todo.filter((i) => i.type === t).length}`);
console.log('left out by occupation:', [...dropped].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([q, n]) => `${q}×${n}`).join(' '));
