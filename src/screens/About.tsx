import { useMemo } from 'react';
import { useCatalog } from '../state/catalog';
import { BackBar } from './EntryForm';
import { CONTENT_TYPE_LABEL, CONTENT_TYPES } from '../domain/types';
import catalogMeta from '../../catalog/config.json';

export function About() {
  const { index } = useCatalog();
  const stats = useMemo(() => {
    if (!index) return null;
    const items = index.all();
    const byType = Object.fromEntries(CONTENT_TYPES.map((t) => [t, 0])) as Record<string, number>;
    const publishers = new Map<string, number>();
    let last = '';
    for (const it of items) {
      byType[it.type]++;
      for (const s of it.sources) {
        const p = s.publisher ?? new URL(s.url).hostname;
        publishers.set(p, (publishers.get(p) ?? 0) + 1);
        if (s.checkedAt > last) last = s.checkedAt;
      }
    }
    return { total: items.length, byType, publishers: [...publishers.entries()].sort((a, b) => b[1] - a[1]), last };
  }, [index]);
  const cfg = catalogMeta as { scopeStartYear: number; scopeEndYear: number; researchDate: string; cutoffNote?: string };

  return (
    <div className="page narrow prose">
      <BackBar title="About & data sources" />
      <h2>Kimchi Rating — My K-Content Diary</h2>
      <p>A personal diary for the Korean dramas, movies, TV shows and YouTube channels you watch. Your Kimchi Ratings are your own: this app does not show IMDb, TMDB or any other outside ratings.</p>

      <h3>Title list</h3>
      <p>
        The title list helps you find titles quickly. It covers titles from {cfg.scopeStartYear} to {cfg.scopeEndYear} that we could check in a public source, as of {cfg.researchDate}. It is <strong>not a complete list</strong> of Korean content. If a title is missing, use “Add this title manually”.
      </p>
      {stats && (
        <>
          <p>
            {stats.total.toLocaleString()} titles:{' '}
            {CONTENT_TYPES.map((t) => `${CONTENT_TYPE_LABEL[t]} ${stats.byType[t].toLocaleString()}`).join(', ')}.
          </p>
          <p>Each title keeps the web page it came from and the date it was checked (open a title in your diary and look under “Title information sources”).</p>
          <h4>Sources used</h4>
          <ul>
            {stats.publishers.map(([p, n]) => (
              <li key={p}>{p} — used for {n.toLocaleString()} titles</li>
            ))}
          </ul>
        </>
      )}
      <h4>Known gaps</h4>
      <ul>
        <li>Only titles with an English or Korean Wikipedia article or list entry are included, so some smaller titles may still be missing.</li>
        <li>K-YouTube Channels: only Korean channels with a Wikipedia article (English or Korean) and an official channel ID on Wikidata.</li>
        <li>Genres are filled in only where a source listed them. Award, format and “independent film” tags are not filled in yet.</li>
        <li>Current YouTube subscriber counts are not included until they are checked with the official YouTube API.</li>
      </ul>
      <p>Titles that looked uncertain (for example, two different years for the same work) were kept out of the list and put in a review list instead of being guessed.</p>

      <h3>Where can I watch?</h3>
      <p>
        Streaming services change often and differ by country. We only show a service when we have checked it, together with the date it was checked. Otherwise you will see “Availability not verified” and links to search. “Where did I watch?” in your diary is only your own record and is never used as availability.
      </p>
      <p className="subtle">If streaming information from TMDB is added in the future, it is provided by JustWatch and will be credited here. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>

      <h3>Text and data licences</h3>
      <p className="subtle">Title facts (names and years) are facts, not copied text. Wikipedia text is available under CC BY-SA; we do not copy article text.</p>
      <p className="subtle">Korean titles for some dramas come from Wikidata (CC0), from the item linked to the title's English Wikipedia article.</p>
      <p className="subtle">App version 1.0.0 · title list {cfg.researchDate}</p>
    </div>
  );
}
