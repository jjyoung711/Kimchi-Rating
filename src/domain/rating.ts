/**
 * Ratings are stored in half-kimchis, 0..20, or null for "Not rated". The score is half of that,
 * so one 0.1 step is 0.2 here (7.3 is stored as 14.6).
 */
export const MAX_HALF_STEPS = 20;
/** 0.1 of a kimchi, in half-kimchis. */
export const RATING_STEP = 0.2;

export function isValidHalfSteps(v: unknown): v is number {
  return typeof v === 'number' && v >= 0 && v <= MAX_HALF_STEPS && Math.abs(v * 5 - Math.round(v * 5)) < 1e-9;
}

export function clampHalfSteps(v: number): number {
  return Math.max(0, Math.min(MAX_HALF_STEPS, Math.round(v * 5) / 5));
}

export function halfStepsToScore(v: number): number {
  return v / 2;
}

/** "7.5", "9.0", "0.0", "10" (one decimal, except a perfect 10). */
export function formatScore(v: number | null): string {
  if (v === null) return 'Not rated';
  if (v === MAX_HALF_STEPS) return '10';
  return (v / 2).toFixed(1);
}

export function formatScoreOutOf10(v: number | null): string {
  if (v === null) return 'Not rated';
  return `${formatScore(v)} / 10`;
}

/** Screen reader wording, e.g. "7.5 out of 10 kimchis". */
export function ariaScore(v: number | null): string {
  if (v === null) return 'Not rated';
  const s = v / 2;
  return `${Number.isInteger(s) ? s.toFixed(0) : s.toFixed(1)} out of 10 kimchis`;
}

/** Fill state per kimchi icon (10 icons): 1 = full, 0 = empty, in between = partly filled. */
export function kimchiFills(v: number | null): number[] {
  const score = (v ?? 0) / 2;
  return Array.from({ length: 10 }, (_, i) => Math.max(0, Math.min(1, score - i)));
}

/** Community average helpers (average computed from raw half-steps, displayed to one decimal). */
export function formatAverage(avgScore: number): string {
  return avgScore.toFixed(1);
}
