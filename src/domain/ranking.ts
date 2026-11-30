/**
 * Ranking with shared ("competition") ranks: 9.5, 9.0, 9.0, 8.5 -> 1, =2, =2, 4.
 * Ranks are computed on the full set for the current content type BEFORE any
 * search or filter is applied, so a filtered row keeps its real rank.
 * Not rated rows go last with no rank ("—"). A real 0 is ranked normally.
 */
export interface Rankable {
  id: string;
  title: string;
  /** Score used for ranking. null = not rated. For community rows this is the raw average. */
  score: number | null;
}

export interface RankInfo {
  /** 1-based rank, or null for not rated. */
  rank: number | null;
  /** True when another row shares this rank. */
  tied: boolean;
}

export function compareForRanking(a: Rankable, b: Rankable): number {
  if (a.score === null && b.score !== null) return 1;
  if (b.score === null && a.score !== null) return -1;
  if (a.score !== null && b.score !== null && a.score !== b.score) return b.score - a.score;
  const t = a.title.localeCompare(b.title, 'en', { sensitivity: 'base' });
  if (t !== 0) return t;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function computeRanks<T extends Rankable>(rows: T[]): { sorted: T[]; ranks: Map<string, RankInfo> } {
  const sorted = [...rows].sort(compareForRanking);
  const ranks = new Map<string, RankInfo>();
  // count of each score to know ties
  const counts = new Map<number, number>();
  for (const r of sorted) if (r.score !== null) counts.set(r.score, (counts.get(r.score) ?? 0) + 1);
  let position = 0;
  let lastScore: number | null = null;
  let lastRank = 0;
  for (const r of sorted) {
    if (r.score === null) {
      ranks.set(r.id, { rank: null, tied: false });
      continue;
    }
    position += 1;
    if (lastScore === null || r.score !== lastScore) {
      lastRank = position;
      lastScore = r.score;
    }
    ranks.set(r.id, { rank: lastRank, tied: (counts.get(r.score) ?? 0) > 1 });
  }
  return { sorted, ranks };
}

export function formatRank(info: RankInfo | undefined): string {
  if (!info || info.rank === null) return '—';
  return info.tied ? `=${info.rank}` : String(info.rank);
}
