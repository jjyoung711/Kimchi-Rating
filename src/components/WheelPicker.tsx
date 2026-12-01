import { useEffect, useLayoutEffect, useRef } from 'react';
import { primeTick, tick } from '../lib/tick';

const ITEM = 46;
const VISIBLE = 5;

export interface WheelOption<T> {
  value: T;
  label: string;
}

/** Vertical picker wheel: scroll up and down, it clicks past each value and settles on the middle one. */
export function WheelPicker<T>({ options, value, onChange, label }: { options: WheelOption<T>[]; value: T; onChange: (v: T) => void; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const cur = useRef(idx);
  const settle = useRef(0);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const paint = () => {
    const el = ref.current;
    if (!el) return;
    const center = el.scrollTop / ITEM;
    el.querySelectorAll<HTMLElement>('.wheel-item').forEach((it, i) => {
      const d = Math.max(-2.6, Math.min(2.6, i - center));
      it.style.transform = `rotateX(${-d * 22}deg) scale(${1 - Math.abs(d) * 0.07})`;
      it.style.opacity = String(Math.max(0.18, 1 - Math.abs(d) * 0.32));
      it.classList.toggle('is-center', Math.abs(d) < 0.5);
    });
  };

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.scrollTop = idx * ITEM;
    cur.current = idx;
    paint();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Follow outside changes (e.g. "Clear all") without a sound.
  useEffect(() => {
    const el = ref.current;
    if (!el || cur.current === idx) return;
    cur.current = idx;
    el.scrollTo({ top: idx * ITEM, behavior: 'smooth' });
  }, [idx]);

  const onScroll = () => {
    const el = ref.current;
    if (!el) return;
    paint();
    const i = Math.max(0, Math.min(options.length - 1, Math.round(el.scrollTop / ITEM)));
    if (i !== cur.current) {
      cur.current = i;
      tick();
    }
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const o = options[cur.current];
      if (o && o.value !== value) onChangeRef.current(o.value);
    }, 140);
  };

  return (
    <div className="wheel" style={{ height: ITEM * VISIBLE }}>
      <div className="wheel-band" aria-hidden="true" style={{ top: ITEM * 2, height: ITEM }} />
      <div
        ref={ref}
        className="wheel-scroll"
        role="listbox"
        aria-label={label}
        tabIndex={0}
        onScroll={onScroll}
        onTouchStart={primeTick}
        onPointerDown={primeTick}
        onWheel={primeTick}
        onKeyDown={(e) => {
          const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
          if (!step) return;
          e.preventDefault();
          primeTick();
          const i = Math.max(0, Math.min(options.length - 1, cur.current + step));
          ref.current?.scrollTo({ top: i * ITEM, behavior: 'smooth' });
        }}
        style={{ paddingBlock: ITEM * 2 }}
      >
        {options.map((o, i) => (
          <button
            key={String(o.value)}
            type="button"
            role="option"
            aria-selected={i === idx}
            tabIndex={-1}
            className="wheel-item"
            style={{ height: ITEM }}
            onClick={() => {
              primeTick();
              ref.current?.scrollTo({ top: i * ITEM, behavior: 'smooth' });
              if (o.value !== value) onChangeRef.current(o.value);
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
