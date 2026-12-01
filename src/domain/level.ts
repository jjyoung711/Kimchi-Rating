/** Kimchi level: grows with the number of titles in Mine. */
export const LEVELS = [
  { level: 1, name: 'Baby Kimchi', key: 'baby', from: 0 },
  { level: 2, name: 'Kid Kimchi', key: 'child', from: 50 },
  { level: 3, name: 'Teen Kimchi', key: 'teen', from: 100 },
  { level: 4, name: 'Grown-up Kimchi', key: 'adult', from: 150 },
  { level: 5, name: 'Elder Kimchi', key: 'elder', from: 200 },
  { level: 6, name: 'Kimchi Sage', key: 'sage', from: 250 },
] as const;

export type LevelKey = (typeof LEVELS)[number]['key'];

export function levelFor(count: number) {
  let i = 0;
  while (i + 1 < LEVELS.length && count >= LEVELS[i + 1].from) i++;
  const cur = LEVELS[i];
  const next = LEVELS[i + 1] ?? null;
  const progress = next ? (count - cur.from) / (next.from - cur.from) : 1;
  return { ...cur, next, count, progress: Math.max(0, Math.min(1, progress)), toNext: next ? next.from - count : 0 };
}
