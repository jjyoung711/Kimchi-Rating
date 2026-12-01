/**
 * Two-handle year slider (1990–2026). Drag either handle; put both on the same year for a single year.
 * value = [] means "any year"; otherwise the list of years in the chosen range.
 */
export const YEAR_MIN = 1990;
export const YEAR_MAX = 2026;

export function YearRange({ value, onChange }: { value: number[]; onChange: (years: number[]) => void }) {
  const from = value.length ? Math.max(YEAR_MIN, Math.min(...value)) : YEAR_MIN;
  const to = value.length ? Math.min(YEAR_MAX, Math.max(...value)) : YEAR_MAX;
  const set = (a: number, b: number) => {
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    onChange(lo === YEAR_MIN && hi === YEAR_MAX ? [] : Array.from({ length: hi - lo + 1 }, (_, i) => lo + i));
  };
  const pct = (y: number) => ((y - YEAR_MIN) / (YEAR_MAX - YEAR_MIN)) * 100;
  return (
    <div className="year-range">
      <p className="year-range-value" aria-live="polite">
        {from === to ? from : `${from} – ${to}`}
      </p>
      <div className="year-range-track">
        <div className="year-range-fill" style={{ left: `${pct(from)}%`, right: `${100 - pct(to)}%` }} />
        <input
          type="range"
          min={YEAR_MIN}
          max={YEAR_MAX}
          step={1}
          value={from}
          aria-label="From year"
          onChange={(e) => set(Math.min(Number(e.target.value), to), to)}
        />
        <input
          type="range"
          min={YEAR_MIN}
          max={YEAR_MAX}
          step={1}
          value={to}
          aria-label="To year"
          onChange={(e) => set(from, Math.max(Number(e.target.value), from))}
        />
      </div>
      <div className="year-range-ends" aria-hidden="true">
        <span>{YEAR_MIN}</span>
        <span>{YEAR_MAX}</span>
      </div>
    </div>
  );
}
