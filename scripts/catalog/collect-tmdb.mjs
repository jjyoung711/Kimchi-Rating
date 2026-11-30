// Collects Korean-origin movies and TV series from TMDB into scripts/catalog/raw/tmdb-*.json.
// Run on your computer (never in the app build):  TMDB_API_READ_TOKEN=xxxx npm run catalog:collect:tmdb -- 2024
// The token stays in your shell. It is never written to the app or to the ZIP.
// Results are raw candidates: build.mjs only publishes rows with a title, year and source URL.
// Watch providers (Where can I watch?) come from JustWatch via TMDB and must be credited.
import fs from 'node:fs';
import path from 'node:path';
import { RAW_DIR } from './lib.mjs';

const token = process.env.TMDB_API_READ_TOKEN;
if (!token) {
  console.error('Set TMDB_API_READ_TOKEN (TMDB > Settings > API > API Read Access Token).');
  process.exit(1);
}
const years = process.argv.slice(2).map(Number).filter(Boolean);
if (!years.length) {
  console.error('Give one or more years, e.g. npm run catalog:collect:tmdb -- 2024 2025');
  process.exit(1);
}
const today = new Date().toISOString().slice(0, 10);
const get = async (url) => {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}`, accept: 'application/json' } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
};
for (const year of years) {
  for (const kind of ['movie', 'tv']) {
    const out = [];
    for (let page = 1; page <= 50; page++) {
      const dateKey = kind === 'movie' ? 'primary_release_year' : 'first_air_date_year';
      const url = `https://api.themoviedb.org/3/discover/${kind}?with_origin_country=KR&${dateKey}=${year}&language=en-US&sort_by=popularity.desc&page=${page}`;
      const data = await get(url);
      for (const r of data.results) {
        const date = kind === 'movie' ? r.release_date : r.first_air_date;
        if (!date || date > today) continue; // not released yet
        out.push({
          tmdbId: r.id,
          kind,
          title: kind === 'movie' ? r.title : r.name,
          originalTitle: kind === 'movie' ? r.original_title : r.original_name,
          date,
          genreIds: r.genre_ids,
          source: `https://www.themoviedb.org/${kind}/${r.id}`,
          checkedAt: today,
        });
      }
      if (page >= data.total_pages) break;
      await new Promise((res) => setTimeout(res, 120));
    }
    const file = path.join(RAW_DIR, `tmdb-${kind}-${year}.json`);
    fs.writeFileSync(file, JSON.stringify(out, null, 1));
    console.log(`${file}: ${out.length} candidates (TV rows still need drama vs show type check)`);
  }
}
