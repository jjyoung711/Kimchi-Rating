import { useLayoutEffect, useRef } from 'react';

/**
 * A title that shrinks its font until it fits on one line (from 2.2rem down to 1.1rem).
 * Very long titles that still do not fit at the smallest size wrap instead of being cut off.
 */
export function FitTitle({ text, className = 'detail-title' }: { text: string; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      let size = 2.2 * rem;
      const min = 1.1 * rem;
      el.style.whiteSpace = 'nowrap';
      el.style.fontSize = `${size}px`;
      while (el.scrollWidth > el.clientWidth && size > min) {
        size = Math.max(min, size - 1);
        el.style.fontSize = `${size}px`;
      }
      if (el.scrollWidth > el.clientWidth) el.style.whiteSpace = 'normal';
    };
    fit();
    const ro = new ResizeObserver(() => fit());
    ro.observe(el.parentElement ?? el);
    void document.fonts?.ready.then(fit);
    return () => ro.disconnect();
  }, [text]);
  return (
    <h2 ref={ref} className={className}>
      {text}
    </h2>
  );
}
