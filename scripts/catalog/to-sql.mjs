// Writes supabase/catalog_seed.sql: copies catalog titles into public.catalog_items.
// It only inserts or updates catalog rows. It never touches users' diary data.
import fs from 'node:fs';
import path from 'node:path';
import { OUT_CATALOG, ROOT } from './lib.mjs';

const cat = JSON.parse(fs.readFileSync(OUT_CATALOG, 'utf8'));
const q = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const arr = (a) => `array[${(a ?? []).map(q).join(',')}]::text[]`;
const rows = cat.items.map((it) => `(${q(it.id)}, ${q(it.type)}, ${q(it.title)}, ${q(it.titleKo)}, ${it.year ?? 'null'}, ${arr(it.genres)}, ${q(it.sources[0]?.url)}, ${q(it.sources[0]?.checkedAt)})`);
const chunks = [];
for (let i = 0; i < rows.length; i += 500) chunks.push(rows.slice(i, i + 500));
const sql = `-- Kimchi Rating catalog seed (${cat.items.length} titles, checked ${cat.generatedAt}).
-- Optional. Run AFTER schema.sql in Supabase > SQL Editor. Safe to run again (upsert).
-- Only public.catalog_items is changed. Diary entries are never touched.
${chunks
  .map(
    (c) => `insert into public.catalog_items (id, content_type, title, title_ko, year, genres, source_url, checked_at) values
${c.join(',\n')}
on conflict (id) do update set content_type = excluded.content_type, title = excluded.title, title_ko = excluded.title_ko,
  year = excluded.year, genres = excluded.genres, source_url = excluded.source_url, checked_at = excluded.checked_at;`,
  )
  .join('\n\n')}
`;
fs.writeFileSync(path.join(ROOT, 'supabase', 'catalog_seed.sql'), sql);
console.log(`supabase/catalog_seed.sql written (${cat.items.length} rows)`);
