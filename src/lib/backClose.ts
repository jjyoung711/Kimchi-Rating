import { useEffect, useRef } from 'react';

/**
 * While `open`, the phone's Back button calls `close` instead of leaving the screen.
 * Adds one history entry when opened; removes it again if closed some other way.
 */
export function useBackClose(open: boolean, close: () => void) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return;
    const mark = `layer-${Math.random().toString(36).slice(2)}`;
    let popped = false;
    window.history.pushState({ ...(window.history.state ?? {}), layer: mark }, '');
    const onPop = () => {
      popped = true;
      closeRef.current();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (!popped && (window.history.state as { layer?: string } | null)?.layer === mark) window.history.back();
    };
  }, [open]);
}
