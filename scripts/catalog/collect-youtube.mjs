// Checks YouTube channels with the official YouTube Data API and writes catalog/items/youtube-channels.json.
// Run on your computer:  YOUTUBE_API_KEY=xxxx npm run catalog:collect:youtube -- @handle1 @handle2
// The key stays in your shell; it is never put in the app.
import fs from 'node:fs';
import path from 'node:path';
import { ITEMS_DIR } from './lib.mjs';

const key = process.env.YOUTUBE_API_KEY;
const handles = process.argv.slice(2);
if (!key || !handles.length) {
  console.error('Usage: YOUTUBE_API_KEY=... npm run catalog:collect:youtube -- @handle [@handle...]');
  process.exit(1);
}
const today = new Date().toISOString().slice(0, 10);
const out = [];
for (const h of handles) {
  const url = `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&forHandle=${encodeURIComponent(h)}&key=${key}`;
  const r = await fetch(url);
  if (!r.ok) {
    console.error(`skip ${h}: ${r.status}`);
    continue;
  }
  const ch = (await r.json()).items?.[0];
  if (!ch) {
    console.error(`skip ${h}: not found`);
    continue;
  }
  const subs = ch.statistics?.hiddenSubscriberCount ? undefined : Number(ch.statistics?.subscriberCount);
  out.push({
    type: 'youtube',
    title: ch.snippet.title,
    year: Number(ch.snippet.publishedAt?.slice(0, 4)) || undefined,
    genres: [],
    youtube: {
      channelId: ch.id,
      handle: h,
      url: `https://www.youtube.com/channel/${ch.id}`,
      origin: 'korean_creator', // check and change by hand: korean_broadcaster_or_brand / foreign_creator_korean_culture
      ...(subs ? { subscribers: { count: subs, asOf: today, source: 'YouTube Data API' } } : {}),
    },
    sources: [{ url: `https://www.youtube.com/channel/${ch.id}`, checkedAt: today, supports: ['title', 'type', 'channel_id'], publisher: 'YouTube' }],
  });
}
fs.mkdirSync(ITEMS_DIR, { recursive: true });
const file = path.join(ITEMS_DIR, 'youtube-channels.json');
fs.writeFileSync(file, JSON.stringify(out, null, 1));
console.log(`${file}: ${out.length} channels. Review "origin" for each, then npm run catalog:build.`);
