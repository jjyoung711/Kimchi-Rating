import { useEffect, useRef, useState } from 'react';
import { KimchiIcon } from './KimchiIcon';

const TRIGGER = 72;
const MAX = 110;

/**
 * In-app pull-to-refresh for list screens. Pull down at the top of the page:
 * a kimchi spins in, and on release onRefresh runs (no page reload).
 */
export function PullToRefresh({ onRefresh }: { onRefresh: () => Promise<unknown> }) {
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ y: number; x: number } | null>(null);
  const pullRef = useRef(0);
  const busyRef = useRef(false);
  const refreshRef = useRef(onRefresh);
  refreshRef.current = onRefresh;

  useEffect(() => {
    const onStart = (e: TouchEvent) => {
      const el = e.target as HTMLElement;
      if (busyRef.current || e.touches.length !== 1 || window.scrollY > 0 || document.querySelector('.sheet')) return;
      if (el.closest('.wheel, .kimchi-range, .year-range, input, textarea, select')) return;
      start.current = { y: e.touches[0].clientY, x: e.touches[0].clientX };
    };
    const onMove = (e: TouchEvent) => {
      if (!start.current) return;
      const dy = e.touches[0].clientY - start.current.y;
      const dx = Math.abs(e.touches[0].clientX - start.current.x);
      if (dy <= 0 || window.scrollY > 0 || dx > dy) {
        if (pullRef.current) setPull((pullRef.current = 0));
        if (dy < 0 || dx > dy) start.current = null;
        return;
      }
      if (e.cancelable) e.preventDefault();
      const p = Math.min(MAX, dy * 0.5);
      setDragging(true);
      pullRef.current = p;
      setPull(p);
    };
    const onEnd = async () => {
      if (!start.current) return;
      start.current = null;
      setDragging(false);
      const p = pullRef.current;
      if (p >= TRIGGER) {
        busyRef.current = true;
        setBusy(true);
        setPull(TRIGGER);
        pullRef.current = TRIGGER;
        const t0 = Date.now();
        try {
          await refreshRef.current();
        } finally {
          // Let the kimchi spin at least a moment so it feels like something happened.
          await new Promise((r) => setTimeout(r, Math.max(0, 600 - (Date.now() - t0))));
          busyRef.current = false;
          setBusy(false);
          setPull((pullRef.current = 0));
        }
      } else {
        setPull((pullRef.current = 0));
      }
    };
    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd);
    document.addEventListener('touchcancel', onEnd);
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  const shown = pull > 0 || busy;
  const ready = pull >= TRIGGER;
  return (
    <div
      className={`ptr${shown ? ' is-shown' : ''}${busy ? ' is-busy' : ''}${dragging ? ' is-dragging' : ''}`}
      style={{ height: pull }}
      aria-hidden={!busy}
      role={busy ? 'status' : undefined}
      aria-label={busy ? 'Refreshing' : undefined}
    >
      <span className="ptr-kimchi" style={{ transform: busy ? undefined : `rotate(${pull * 4}deg) scale(${0.5 + Math.min(1, pull / TRIGGER) * 0.5})`, opacity: Math.min(1, pull / 40) }}>
        <KimchiIcon size={40} fill={ready || busy ? 1 : 0.6} />
      </span>
    </div>
  );
}
