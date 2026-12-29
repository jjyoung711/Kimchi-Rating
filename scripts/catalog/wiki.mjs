// Shared by the Wikipedia/Wikidata collectors: polite API calls, and "which articles belong to this title".
export const UA = 'KimchiRatingCatalog/1.0 (offline catalog build; low volume)';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// No maxlag: it makes Wikidata refuse plain reads whenever its query service lags, sometimes for hours.
export async function api(host, params) {
  const body = new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  for (let i = 0; i < 14; i++) {
    let wait = Math.min(90, 6 * (i + 1));
    try {
      const res = await fetch(`https://${host}/w/api.php`, { method: 'POST', body, headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' } });
      if (res.ok) {
        const j = await res.json();
        if (!j.error) return j;
        throw new Error(j.error.info);
      }
      process.stderr.write(`[HTTP ${res.status} ${host}] `);
      // Wait as long as the server asks, a little longer on each retry
      const asked = Number(res.headers.get('retry-after'));
      if (asked > 0) wait = Math.min(90, asked + i);
    } catch (e) {
      if (!/fetch failed/.test(e.message)) throw e;
    }
    await sleep(wait * 1000);
  }
  throw new Error('request failed: ' + host);
}

const LIST_PAGE = /\/wiki\/(List_of|Lists_of|\d{4}_in_South_Korean)/;

/** Wikipedia articles for each catalog item: Map of id -> { en?, ko? } (article titles). */
export async function articlesOf(candidates) {
  const art = new Map(); // id -> { en?, ko? }
  const byQid = new Map();
  for (const it of candidates) {
    const a = {};
    for (const s of it.sources) {
      const m = /^https:\/\/en\.wikipedia\.org\/wiki\/(.+)$/.exec(s.url);
      if (m && !LIST_PAGE.test(s.url)) a.en = decodeURIComponent(m[1]).replace(/_/g, ' ');
      const q = /wikidata\.org\/wiki\/(Q\d+)$/.exec(s.url)?.[1];
      if (q) byQid.set(q, [...(byQid.get(q) ?? []), it.id]); // two rows can be the same work
    }
    art.set(it.id, a);
  }
  const qids = [...byQid.keys()];
  for (let i = 0; i < qids.length; i += 50) {
    const j = await api('www.wikidata.org', { action: 'wbgetentities', ids: qids.slice(i, i + 50).join('|'), props: 'sitelinks', sitefilter: 'enwiki|kowiki' });
    for (const e of Object.values(j.entities ?? {})) {
      for (const id of byQid.get(e.id) ?? []) {
        const a = art.get(id);
        a.en ??= e.sitelinks?.enwiki?.title;
        a.ko ??= e.sitelinks?.kowiki?.title;
      }
    }
    process.stdout.write(`\rwikidata ${Math.min(i + 50, qids.length)}/${qids.length}  `);
    await sleep(1200);
  }
  console.log();

  // 1b. Titles that came only from list pages: find their own article by name, and accept it only if
  // Wikipedia files it under the same year ("2025 South Korean films" / "... television series debuts").
  const noArticle = candidates.filter((it) => it.type !== 'youtube' && !art.get(it.id).en && it.year);
  const variants = [];
  for (const it of noArticle) {
    const v = it.type === 'movie'
      ? [`${it.title} (${it.year} film)`, `${it.title} (South Korean film)`, `${it.title} (film)`, it.title]
      : [`${it.title} (${it.year} TV series)`, `${it.title} (South Korean TV series)`, `${it.title} (TV series)`, `${it.title} (TV program)`, it.title];
    for (const t of v) variants.push([it, t]);
  }
  const okCat = (it, cats) => cats.some((c) => it.type === 'movie'
    ? c === `Category:${it.year} South Korean films`
    : [it.year - 1, it.year, it.year + 1].some((y) => c === `Category:${y} South Korean television series debuts`));
  for (let i = 0; i < variants.length; i += 50) {
    const batch = variants.slice(i, i + 50);
    const cats = new Map();
    let cont = {};
    let norm = new Map();
    while (cont) {
      const j = await api('en.wikipedia.org', { action: 'query', prop: 'categories', clshow: '!hidden', cllimit: 'max', redirects: '1', titles: batch.map(([, t]) => t).join('|'), ...cont });
      for (const n of [...(j.query.normalized ?? []), ...(j.query.redirects ?? [])]) norm.set(n.from, n.to);
      for (const p of j.query.pages ?? []) if (!p.missing) cats.set(p.title, [...(cats.get(p.title) ?? []), ...(p.categories ?? []).map((c) => c.title)]);
      cont = j.continue?.clcontinue ? j.continue : null;
      await sleep(500);
    }
    for (const [it, t] of batch) {
      let x = t;
      for (let k = 0; k < 3 && norm.has(x); k++) x = norm.get(x);
      const a = art.get(it.id);
      if (!a.en && okCat(it, cats.get(x) ?? [])) a.en = x;
    }
    process.stdout.write(`\rarticle lookup ${Math.min(i + 50, variants.length)}/${variants.length}  `);
  }
  console.log();
  return art;
}
