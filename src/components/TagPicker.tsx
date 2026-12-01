import { useId, useMemo, useState } from 'react';
import type { TagDef } from '../taxonomy/genres';
import { normalizeTitle } from '../domain/normalize';

/** Search tags by label or alias ("fun" finds Funny and Feel-good). */
export function matchTags(tags: TagDef[], q: string): TagDef[] {
  const n = normalizeTitle(q);
  if (!n) return tags;
  return tags.filter((t) => normalizeTitle(t.label).includes(n) || (t.aliases ?? []).some((a) => normalizeTitle(a).includes(n)));
}

interface Props {
  legend: string;
  hint?: string;
  tags: TagDef[];
  quick: string[];
  selected: string[];
  onChange: (ids: string[]) => void;
  custom?: string[];
  onCustomChange?: (tags: string[]) => void;
  moreLabel: string;
  searchLabel?: string;
  /** Keep the legend for screen readers only (the screen already has a big heading). */
  legendHidden?: boolean;
}

/**
 * Multi-select chips. Shows a few common choices first and "More" for the rest.
 * Selected items always stay visible, even when "More" is closed.
 * Selection is shown with a check mark and text, not colour alone.
 */
export function TagPicker({ legend, hint, tags, quick, selected, onChange, custom = [], onCustomChange, moreLabel, legendHidden }: Props) {
  const [open, setOpen] = useState(false);
  const [newTag, setNewTag] = useState('');
  const ownId = useId();
  const byId = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  const visible = useMemo(() => {
    if (open) return tags;
    const ids = [...quick, ...selected.filter((s) => !quick.includes(s))];
    return ids.map((id) => byId.get(id)).filter(Boolean) as TagDef[];
  }, [open, tags, quick, selected, byId]);

  const addCustom = () => {
    const t = newTag.trim().slice(0, 40);
    if (!t || !onCustomChange) return;
    if (!custom.some((c) => c.toLowerCase() === t.toLowerCase())) onCustomChange([...custom, t]);
    setNewTag('');
  };

  return (
    <fieldset className="tag-picker">
      <legend className={legendHidden ? 'sr-only' : undefined}>{legend}</legend>
      {hint && <p className="hint">{hint}</p>}
      <div className="chips" role="group" aria-label={legend}>
        {visible.map((t) => {
          const on = selected.includes(t.id);
          return (
            <button key={t.id} type="button" className={`chip${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => toggle(t.id)}>
              <span className="chip-check" aria-hidden="true">{on ? '✓' : '+'}</span>
              {t.label}
            </button>
          );
        })}
        {custom.map((c) => (
          <button key={`c-${c}`} type="button" className="chip is-on" aria-pressed="true" onClick={() => onCustomChange?.(custom.filter((x) => x !== c))}>
            <span className="chip-check" aria-hidden="true">✓</span>
            {c}
            <span className="sr-only"> (your own tag, press to remove)</span>
          </button>
        ))}
        {open && visible.length === 0 && <p className="hint">No match</p>}
      </div>
      <button type="button" className="btn btn-link" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Show fewer' : moreLabel}
      </button>
      {open && onCustomChange && (
        <div className="tag-more tag-own">
          <label htmlFor={ownId} className="tag-own-label">Add your own</label>
          <div className="tag-own-field">
            <input
              id={ownId}
              value={newTag}
              maxLength={40}
              enterKeyHint="done"
              autoComplete="off"
              onChange={(e) => setNewTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustom();
                }
              }}
            />
            {newTag.trim() && (
              <button type="button" className="tag-own-add" onClick={addCustom}>
                Add
              </button>
            )}
          </div>
        </div>
      )}
    </fieldset>
  );
}
