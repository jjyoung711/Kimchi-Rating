/** Ratings are stored as integer half-steps 0..20, or null for "Not rated". */
export const MAX_HALF_STEPS = 20;

export function isValidHalfSteps(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_HALF_STEPS;
}

export function clampHalfSteps(v: number): number {
  return Math.max(0, Math.min(MAX_HALF_STEPS, Math.round(v)));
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

/** Fill state per kimchi icon (10 icons): 1 = full, 0.5 = half, 0 = empty. */
export function kimchiFills(v: number | null): number[] {
  const out: number[] = [];
  const hs = v ?? 0;
  for (let i = 0; i < 10; i++) {
    const remaining = hs - i * 2;
    out.push(remaining >= 2 ? 1 : remaining === 1 ? 0.5 : 0);
  }
  return out;
}

/** Community average helpers (average computed from raw half-steps, displayed to one decimal). */
export function formatAverage(avgScore: number): string {
  return avgScore.toFixed(1);
}
