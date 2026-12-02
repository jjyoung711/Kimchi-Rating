/** Small line icons for the interface. Decorative: every button using one also has a text label. */
type P = { className?: string };
const base = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true, focusable: 'false' as const };

export const IconBack = (p: P) => (
  <svg {...base} {...p}><path d="M15 18l-6-6 6-6" /></svg>
);
export const IconClose = (p: P) => (
  <svg {...base} {...p}><path d="M18 6L6 18M6 6l12 12" /></svg>
);
export const IconSearch = (p: P) => (
  <svg {...base} {...p}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
);
export const IconChevronDown = (p: P) => (
  <svg {...base} {...p}><path d="M6 9l6 6 6-6" /></svg>
);
export const IconChevronRight = (p: P) => (
  <svg {...base} {...p}><path d="M9 6l6 6-6 6" /></svg>
);
export const IconSettings = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06A1.65 1.65 0 004.6 15a1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06A1.65 1.65 0 009 4.6a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z" />
  </svg>
);
export const IconShare = (p: P) => (
  <svg {...base} {...p}><path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 002 2h10a2 2 0 002-2v-5" /></svg>
);
export const IconEdit = (p: P) => (
  <svg {...base} {...p}><path d="M4 20h4L19 9a2.8 2.8 0 00-4-4L4 16v4z" /><path d="M13.5 6.5l4 4" /></svg>
);
export const IconDrama = (p: P) => (
  <svg {...base} {...p}><rect x="3" y="5" width="18" height="12" rx="2.5" /><path d="M8 21h8M12 17v4" /></svg>
);
export const IconMovie = (p: P) => (
  <svg {...base} {...p}><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" /></svg>
);
export const IconShow = (p: P) => (
  <svg {...base} {...p}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0014 0M12 18v3" /></svg>
);
export const IconYoutube = (p: P) => (
  <svg {...base} {...p}><rect x="2.5" y="5" width="19" height="14" rx="4" /><path d="M10 9.2v5.6l5-2.8-5-2.8z" fill="currentColor" /></svg>
);
/** Solid gold trophy for the Kimchi Board button. */
export const IconTrophy = (p: P) => (
  <svg width={34} height={34} viewBox="0 0 32 32" aria-hidden focusable="false" {...p}>
    <defs>
      <linearGradient id="trophy-gold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ffe38a" />
        <stop offset="0.55" stopColor="#f2b51d" />
        <stop offset="1" stopColor="#c88a06" />
      </linearGradient>
    </defs>
    <path d="M9 7.5H5.2a1 1 0 00-1 1.1c.4 4 2.6 6.6 6 7.2M23 7.5h3.8a1 1 0 011 1.1c-.4 4-2.6 6.6-6 7.2" fill="none" stroke="#d99a0b" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M8.5 4h15v7.5a7.5 7.5 0 01-15 0V4z" fill="url(#trophy-gold)" />
    <path d="M14 18.5h4l.6 5h-5.2l.6-5z" fill="#e0a512" />
    <rect x="9.5" y="23.5" width="13" height="4.5" rx="1.6" fill="url(#trophy-gold)" />
    <path d="M12 6.5v4.5a4 4 0 002 3.4" fill="none" stroke="#fff6d0" strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />
  </svg>
);
