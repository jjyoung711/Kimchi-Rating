import { useId, useMemo, useState } from 'react';
import type { WatchedOn } from '../domain/types';
import { SERVICES, SERVICE_BY_ID } from '../taxonomy/services';
import { normalizeTitle } from '../domain/normalize';

export function matchServices(q: string) {
  const n = normalizeTitle(q);
  if (!n) return SERVICES;
  return SERVICES.filter((s) => normalizeTitle(s.label).includes(n) || (s.aliases ?? []).some((a) => normalizeTitle(a).includes(n)));
}

/** "Where did I watch?" — your own viewing history, not a list of where titles are available. */
export function ServicePicker({ value, onChange, usage, bare }: { value: WatchedOn[]; onChange: (v: WatchedOn[]) => void; usage: Record<string, number>; bare?: boolean }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const searchId = useId();
  const selectedIds = value.map((v) => v.id);

  // Most-used first, then the standard first row.
  const quick = useMemo(() => {
    const primary = SERVICES.filter((s) => s.primary).map((s) => s.id);
    const used = Object.entries(usage)
      .filter(([id, n]) => n > 0 && SERVICE_BY_ID[id])
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => id);
    const methods = ['live', 'broadcast_tv', 'cinema', 'other'];
    return [...new Set([...used, ...primary, ...methods])].slice(0, 12);
  }, [usage]);

  const list = open ? matchServices(q).map((s) => s.id) : [...new Set([...quick, ...selectedIds])];

  const toggle = (id: string) => {
    if (selectedIds.includes(id)) onChange(value.filter((v) => v.id !== id));
    else onChange([...value, { id }]);
  };
  const setDetail = (id: string, detail: string) => onChange(value.map((v) => (v.id === id ? { ...v, detail: detail.slice(0, 60) } : v)));

  return (
    <fieldset className="tag-picker">
      <legend className={bare ? 'sr-only' : undefined}>Where did I watch?</legend>
      {!bare && <p className="hint">Pick all that apply. This is your own history only.</p>}
      <div className="chips" role="group" aria-label="Where did I watch?">
        {list.map((id) => {
          const s = SERVICE_BY_ID[id];
          if (!s) return null;
          const on = selectedIds.includes(id);
          return (
            <button key={id} type="button" className={`chip${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => toggle(id)}>
              <span className="chip-check" aria-hidden="true">{on ? '✓' : '+'}</span>
              {s.label}
            </button>
          );
        })}
      </div>
      {value
        .filter((v) => SERVICE_BY_ID[v.id]?.detailPrompt)
        .map((v) => {
          const s = SERVICE_BY_ID[v.id];
          return (
            <label key={v.id} className="detail-field">
              <span>
                {s.label}: {s.detailPrompt}
              </span>
              <input value={v.detail ?? ''} maxLength={60} onChange={(e) => setDetail(v.id, e.target.value)} />
            </label>
          );
        })}
      <button type="button" className="btn btn-link" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Show fewer' : 'More services'}
      </button>
      {open && (
        <div className="tag-more">
          <label htmlFor={searchId}>Search services</label>
          <input id={searchId} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Viki, Max, Kocowa" />
        </div>
      )}
    </fieldset>
  );
}
