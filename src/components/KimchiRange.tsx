import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { KimchiIcon } from './KimchiIcon';
import { primeTick, tick } from '../lib/tick';

/**
 * Kimchi Rating range filter. Drag across the ten kimchis to light up a range:
 * kimchi n stands for score n, so lighting kimchis 4 to 7 means "rated 4 to 7".
 * Stored in half-steps: min = 2·from (0 when from is 1), max = just under 2·(to + 1), so 7 includes 7.9 (20 when to is 10).
 */
const toKimchis = (min: number, max: number): [number, number] => [
  min <= 0 ? 1 : Math.min(10, Math.max(1, Math.ceil(min / 2))),
  max >= 20 ? 10 : Math.max(1, Math.min(10, Math.floor(max / 2))),
];
const toHalfSteps = (a: number, b: number): [number, number] => [a <= 1 ? 0 : 2 * a, b >= 10 ? 20 : 2 * b + 1.99];

export const rangeLabel = (min: number, max: number) => {
  const [a, b] = toKimchis(min, max);
  return a === b ? String(a) : `${a}–${b}`;
};

export function KimchiRange({ min, max, onChange }: { min: number; max: number; onChange: (lo: number, hi: number) => void }) {
  const [from, to] = toKimchis(min, max);
  const any = from === 1 && to === 10;
  const rowRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ anchor: number; moved: boolean; start: number } | null>(null);
  const [live, setLive] = useState<[number, number] | null>(null);
  const [a, b] = live ?? [from, to];

  const at = (clientX: number) => {
    const r = rowRef.current!.getBoundingClientRect();
    return Math.max(1, Math.min(10, Math.floor(((clientX - r.left) / r.width) * 10) + 1));
  };
  const show = (x: number, y: number) => {
    const lo = Math.min(x, y);
    const hi = Math.max(x, y);
    setLive((cur) => {
      if (!cur || cur[0] !== lo || cur[1] !== hi) tick();
      return [lo, hi];
    });
  };
  const commit = (lo: number, hi: number) => {
    const [l, h] = toHalfSteps(lo, hi);
    onChange(l, h);
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    primeTick();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const k = at(e.clientX);
    // From "any", start a new range here. Otherwise move the nearer end and keep the other one.
    let anchor: number;
    if (any) anchor = k;
    else if (k <= from) anchor = to;
    else if (k >= to) anchor = from;
    else anchor = k - from < to - k ? to : from;
    drag.current = { anchor, moved: false, start: k };
    setLive([a, b]);
    show(anchor, k);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const k = at(e.clientX);
    if (k !== drag.current.start) drag.current.moved = true;
    show(drag.current.anchor, k);
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || !live) return setLive(null);
    // Tapping the only lit kimchi again clears the filter.
    if (!d.moved && !any && from === to && d.start === from) commit(1, 10);
    else commit(live[0], live[1]);
    setLive(null);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [from, Math.max(from, to - 1)],
      ArrowRight: [from, Math.min(10, to + 1)],
      ArrowDown: [Math.max(1, from - 1), to],
      ArrowUp: [Math.min(to, from + 1), to],
      Home: [1, 10],
    };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    tick();
    commit(m[0], m[1]);
  };

  return (
    <div className="kimchi-range">
      <p className="kimchi-range-value" aria-live="polite">
        {a === 1 && b === 10 ? 'Any' : a === b ? a : `${a}–${b}`}
      </p>
      <div
        ref={rowRef}
        className="kimchi-range-icons"
        role="slider"
        tabIndex={0}
        aria-label="Kimchi Rating range"
        aria-valuemin={1}
        aria-valuemax={10}
        aria-valuenow={a}
        aria-valuetext={a === 1 && b === 10 ? 'Any rating' : `${a} to ${b}`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
        data-testid="kimchi-range"
      >
        {Array.from({ length: 10 }, (_, i) => {
          const on = i + 1 >= a && i + 1 <= b;
          return (
            <span key={i} className={`kr-cell${on ? ' is-on' : ' is-off'}`}>
              <KimchiIcon size={32} fill={1} />
            </span>
          );
        })}
      </div>
    </div>
  );
}
