import { tapFeel } from '../lib/native';
import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { KimchiIcon } from './KimchiIcon';
import { ariaScore, clampHalfSteps, formatScore, kimchiFills, MAX_HALF_STEPS, RATING_STEP } from '../domain/rating';

/**
 * 0–10 kimchi rating in 0.1 steps. One kimchi = 1 point.
 * One wide slider (tap or drag anywhere on it), big −0.1 / +0.1 buttons,
 * keyboard arrows, and "Clear rating". Starts as "Not rated" (null).
 */
export function KimchiRatingInput({ value, onChange, labelId, allowClear = false }: { value: number | null; onChange: (v: number | null) => void; labelId: string; allowClear?: boolean }) {
  // A light tap on the phone each time the score changes (iPhone app only).
  const change = (v: number | null) => {
    if (v !== value) void tapFeel();
    onChange(v);
  };
  const trackRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const fromPointer = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    // The outer 1.5% on each side snaps to 0 and 10, so both ends are easy to hit.
    change(clampHalfSteps((ratio * 1.03 - 0.015) * MAX_HALF_STEPS));
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    fromPointer(e.clientX);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging.current) fromPointer(e.clientX);
  };
  const onPointerUp = () => {
    dragging.current = false;
  };

  const step = (delta: number) => {
    if (value === null) change(delta > 0 ? clampHalfSteps(delta) : 0);
    else change(clampHalfSteps(value + delta));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, () => void> = {
      ArrowRight: () => step(RATING_STEP),
      ArrowUp: () => step(RATING_STEP),
      ArrowLeft: () => step(-RATING_STEP),
      ArrowDown: () => step(-RATING_STEP),
      PageUp: () => step(2),
      PageDown: () => step(-2),
      Home: () => change(0),
      End: () => change(MAX_HALF_STEPS),
    };
    const fn = keys[e.key];
    if (fn) {
      e.preventDefault();
      fn();
    }
  };

  const fills = kimchiFills(value);
  const last = fills.reduce((acc, f, i) => (f > 0 ? i : acc), -1);
  return (
    <div className="rating-input">
      <div className="rating-readout" aria-hidden="true">
        {value === null ? <span className="rating-none">Not rated yet</span> : <><strong>{formatScore(value)}</strong><span className="of"> / 10</span></>}
      </div>
      <div
        ref={trackRef}
        className={`rating-track${value === null ? ' is-unrated' : ''}`}
        role="slider"
        tabIndex={0}
        aria-labelledby={labelId}
        aria-valuemin={0}
        aria-valuemax={10}
        aria-valuenow={value === null ? undefined : value / 2}
        aria-valuetext={ariaScore(value)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        data-testid="rating-slider"
      >
        {fills.map((f, i) => (
          <span className={`rating-cell${i === last ? ' is-last' : ''}`} key={i}>
            <KimchiIcon size={44} fill={f} />
          </span>
        ))}
      </div>
      <div className="rating-scale" aria-hidden="true">
        <span>0</span>
        <span>5</span>
        <span>10</span>
      </div>
      <div className="rating-buttons">
        <button type="button" className="btn btn-big" onClick={() => step(-RATING_STEP)} disabled={value === 0} aria-label="Minus 0.1">
          − 0.1
        </button>
        <button type="button" className="btn btn-big" onClick={() => step(RATING_STEP)} disabled={value === MAX_HALF_STEPS} aria-label="Plus 0.1">
          + 0.1
        </button>
        {allowClear && value !== null && (
          <button type="button" className="btn btn-quiet" onClick={() => change(null)}>
            Clear rating
          </button>
        )}
      </div>
    </div>
  );
}

/** Compact score for lists: one kimchi + "9.5 / 10". */
export function ScoreBadge({ value, label }: { value: number | null; label?: string }) {
  return (
    <span className="score-badge" aria-label={label ?? ariaScore(value)}>
      {value === null ? (
        <span className="score-none" aria-hidden="true">Not rated</span>
      ) : (
        <>
          <KimchiIcon size={30} fill={1} />
          <span aria-hidden="true">
            <strong>{formatScore(value)}</strong>
            <span className="score-max"> / 10</span>
          </span>
        </>
      )}
    </span>
  );
}

/** Read-only row of ten kimchis (detail screen). */
export function KimchiRow({ value }: { value: number | null }) {
  return (
    <span className="kimchi-row" role="img" aria-label={ariaScore(value)}>
      {kimchiFills(value).map((f, i) => (
        <KimchiIcon key={i} size={28} fill={f} />
      ))}
    </span>
  );
}

/**
 * Big kimchi gauge for detail screens: ten kimchis across the full width, filled up to the score.
 * score is 0–10 (an average can land between halves; the last kimchi fills partly).
 */
export function KimchiGauge({ score, label, caption, count }: { score: number; label: string; caption?: string; count?: string }) {
  const s = Math.max(0, Math.min(10, score));
  return (
    <div className="kimchi-gauge" role="img" aria-label={label}>
      <div className="kimchi-gauge-row" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <KimchiIcon key={i} size={32} fill={Math.max(0, Math.min(1, s - i))} />
        ))}
      </div>
      {(caption || count) && (
        <div className="kimchi-gauge-foot" aria-hidden="true">
          {caption && <p className="kimchi-gauge-caption">{caption}</p>}
          {count && <span className="kimchi-gauge-count">{count}</span>}
        </div>
      )}
    </div>
  );
}

/**
 * The big score used in ranking rows: one large kimchi that fills up like a gauge (10 = full),
 * with the number underneath. value is 0–10, or null for "not rated".
 */
export function KimchiScore({ value, size = 56, sub, label }: { value: number | null; size?: number; sub?: string; label: string }) {
  return (
    <span className="kimchi-score" role="img" aria-label={label}>
      <KimchiIcon size={size} fill={value === null ? 0 : value / 10} />
      <strong aria-hidden="true">{value === null ? '–' : Number.isInteger(value) ? String(value) : value.toFixed(1)}</strong>
      {sub && <small aria-hidden="true">{sub}</small>}
    </span>
  );
}
