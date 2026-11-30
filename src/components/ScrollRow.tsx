import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IconBack, IconChevronRight } from './Icons';

/**
 * A row that scrolls sideways, with small light-grey ‹ › arrows that show there is more.
 * Each arrow only appears when there is more in that direction, and tapping it scrolls the row.
 */
export function ScrollRow({ className, label, children }: { className: string; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const left = el.scrollLeft > 4;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      setEdges((p) => (p.left === left && p.right === right ? p : { left, right }));
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    ro?.observe(el);
    window.addEventListener('resize', update);
    return () => {
      el.removeEventListener('scroll', update);
      ro?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, []);
  const by = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.7, behavior: 'smooth' });
  return (
    <div className="scroll-row">
      <div ref={ref} className={className} role="group" aria-label={label}>
        {children}
      </div>
      {edges.left && (
        <button type="button" className="scroll-arrow is-left" onClick={() => by(-1)} aria-label={`Scroll ${label} left`}>
          <IconBack />
        </button>
      )}
      {edges.right && (
        <button type="button" className="scroll-arrow is-right" onClick={() => by(1)} aria-label={`Scroll ${label} right`}>
          <IconChevronRight />
        </button>
      )}
    </div>
  );
}
