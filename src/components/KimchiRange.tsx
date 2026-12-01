import { KimchiIcon } from './KimchiIcon';
import { primeTick, tick } from '../lib/tick';

const MAX = 20; // half-steps
const fmt = (h: number) => (h / 2).toFixed(1).replace(/\.0$/, '');
export const rangeLabel = (lo: number, hi: number) => (lo === hi ? fmt(lo) : `${fmt(lo)}–${fmt(hi)}`);

/** Kimchi Rating range: ten kimchis with two handles. Kimchis inside the range light up. Values in half-steps (0–20). */
export function KimchiRange({ min, max, onChange }: { min: number; max: number; onChange: (lo: number, hi: number) => void }) {
  const set = (lo: number, hi: number) => {
    if (lo !== min || hi !== max) tick();
    onChange(lo, hi);
  };
  const pct = (h: number) => (h / MAX) * 100;
  return (
    <div className="kimchi-range">
      <p className="kimchi-range-value" aria-live="polite">
        {min === 0 && max === MAX ? 'Any' : rangeLabel(min, max)}
      </p>
      <div className="kimchi-range-icons" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => {
          // Kimchi i covers scores i..i+1 (half-steps 2i..2i+2).
          const on = 2 * i + 2 > min && 2 * i < max;
          return <KimchiIcon key={i} size={30} fill={1} className={on ? 'is-on' : 'is-off'} />;
        })}
      </div>
      <div className="year-range-track kimchi-range-track" onPointerDown={primeTick} onTouchStart={primeTick}>
        <div className="year-range-fill" style={{ left: `${pct(min)}%`, right: `${100 - pct(max)}%` }} />
        <input type="range" min={0} max={MAX} step={1} value={min} aria-label="Lowest Kimchi Rating" onChange={(e) => set(Math.min(Number(e.target.value), max), max)} />
        <input type="range" min={0} max={MAX} step={1} value={max} aria-label="Highest Kimchi Rating" onChange={(e) => set(min, Math.max(Number(e.target.value), min))} />
      </div>
      <div className="year-range-ends" aria-hidden="true">
        <span>0</span>
        <span>10</span>
      </div>
    </div>
  );
}
