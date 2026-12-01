import { useEffect, useRef, type ReactNode } from 'react';
import { IconClose } from './Icons';

/** Accessible modal sheet (no browser alert/confirm dialogs). Esc, the Close button and the phone's Back button close it. */
export function Sheet({ title, onClose, children, footer, confirm = false }: { title: string; onClose: () => void; children?: ReactNode; footer?: ReactNode; confirm?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const prevFocus = useRef<Element | null>(null);
  // Keep the latest onClose without re-running the focus setup on every parent render.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    prevFocus.current = document.activeElement;
    const el = ref.current;
    el?.querySelector<HTMLElement>('[data-autofocus], button, input, select')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
      if (e.key === 'Tab' && el) {
        const f = [...el.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.hasAttribute('disabled'));
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) {
          e.preventDefault();
          f[f.length - 1].focus();
        } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
          e.preventDefault();
          f[0].focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('no-scroll');
    // The phone's Back button closes the sheet instead of leaving the screen:
    // add a history entry for the open sheet and close when it is popped.
    const mark = `sheet-${Math.random().toString(36).slice(2)}`;
    let popped = false;
    window.history.pushState({ ...(window.history.state ?? {}), sheet: mark }, '');
    const onPop = () => {
      popped = true;
      closeRef.current();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      // Closed some other way: drop our history entry, unless the app already moved to another screen.
      if (!popped && (window.history.state as { sheet?: string } | null)?.sheet === mark) window.history.back();
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('no-scroll');
      (prevFocus.current as HTMLElement | null)?.focus?.();
    };
  }, []);
  return (
    <div className="sheet-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`sheet${confirm ? ' sheet-confirm' : ''}`} role={confirm ? 'alertdialog' : 'dialog'} aria-modal="true" aria-labelledby="sheet-title" ref={ref}>
        <div className="sheet-head">
          <h2 id="sheet-title">{title}</h2>
          {!confirm && (
            <button type="button" className="icon-btn" onClick={onClose}>
              <IconClose />
              <span>Close</span>
            </button>
          )}
        </div>
        {children && <div className="sheet-body">{children}</div>}
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>
  );
}
