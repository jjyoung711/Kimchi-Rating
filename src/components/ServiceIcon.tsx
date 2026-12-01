/**
 * Small badge for a watching service: a coloured rounded square with a letter or two.
 * Simple original marks in each service's general colour, not copies of any logo.
 * Ways of watching (live TV, cinema, disc...) get plain line icons.
 */
const MARKS: Record<string, { bg: string; fg?: string; t: string }> = {
  kocowa: { bg: '#4b2bd6', t: 'K+' },
  viki: { bg: '#1aa1e0', t: 'V' },
  netflix: { bg: '#111', fg: '#e50914', t: 'N' },
  hulu: { bg: '#1ce783', fg: '#0b0c0f', t: 'h' },
  disney_plus: { bg: '#0e2a6b', t: 'D+' },
  prime_video: { bg: '#00a8e1', t: 'P' },
  apple_tv: { bg: '#111', t: 'tv' },
  youtube: { bg: '#ff0033', t: '▶' },
  ondemandkorea: { bg: '#e4352b', t: 'OD' },
  tving: { bg: '#ff153c', t: 'T' },
  wavve: { bg: '#1351f9', t: 'W' },
  coupang_play: { bg: '#111', t: 'C' },
  viu: { bg: '#f5b800', fg: '#111', t: 'V' },
  iqiyi: { bg: '#00c25a', t: 'iQ' },
  wetv: { bg: '#ff6a00', t: 'We' },
  rakuten_tv: { bg: '#bf0000', t: 'R' },
  hbo_max: { bg: '#2a1cf2', t: 'M' },
  paramount_plus: { bg: '#0064ff', t: 'P+' },
  peacock: { bg: '#111', t: 'P' },
  tubi: { bg: '#7408ff', t: 'T' },
  pluto_tv: { bg: '#111', fg: '#fff200', t: 'P' },
  roku_channel: { bg: '#6c3c97', t: 'R' },
  asiancrush: { bg: '#d6001c', t: 'AC' },
  mubi: { bg: '#111', t: 'M' },
  criterion: { bg: '#111', t: 'C' },
  kanopy: { bg: '#e0462e', t: 'K' },
  hoopla: { bg: '#2d73b9', t: 'h' },
  kbs_world: { bg: '#1d4fa3', t: 'K' },
};

const line = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
const METHODS: Record<string, JSX.Element> = {
  live: <svg {...line}><circle cx="12" cy="12" r="2.5" /><path d="M7.8 7.8a6 6 0 000 8.4M16.2 7.8a6 6 0 010 8.4M5 5a10 10 0 000 14M19 5a10 10 0 010 14" /></svg>,
  broadcast_tv: <svg {...line}><rect x="3" y="6" width="18" height="12" rx="2.5" /><path d="M8 3l4 3 4-3" /></svg>,
  cinema: <svg {...line}><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M7 4v16M17 4v16M3 12h18" /></svg>,
  dvd_bluray: <svg {...line}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="2.5" /></svg>,
  other: <svg {...line}><circle cx="6" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="18" cy="12" r="1.2" /></svg>,
};

export function ServiceIcon({ id }: { id: string }) {
  const m = MARKS[id];
  if (m)
    return (
      <span className="svc-icon" style={{ background: m.bg, color: m.fg ?? '#fff' }} aria-hidden="true">
        {m.t}
      </span>
    );
  return (
    <span className="svc-icon svc-method" aria-hidden="true">
      {METHODS[id] ?? METHODS.other}
    </span>
  );
}
