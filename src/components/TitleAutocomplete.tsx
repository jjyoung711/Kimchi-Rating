import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { CatalogIndex, SearchHit } from '../domain/searchIndex';
import { CONTENT_TYPE_LABEL, type CatalogItem, type ContentType } from '../domain/types';

const FIRST = 8;

export interface PickedTitle {
  item: CatalogItem;
  /** If the user picked a season row (e.g. "Squid Game 2"), the season item. */
  season?: CatalogItem;
}

interface Props {
  index: CatalogIndex | null;
  catalogError: string | null;
  type: ContentType;
  value: string;
  onChange: (text: string) => void;
  onPick: (p: PickedTitle) => void;
  /** Titles can only come from the verified list now; kept optional for older callers. */
  onManual?: (title: string) => void;
  /** "catalogId|seasonId" → entry id, for "Already in your diary". */
  inDiary: Map<string, string>;
  onOpenExisting: (entryId: string) => void;
  inputId: string;
  /** Show results in the page flow (full-screen step) instead of a floating panel. */
  inline?: boolean;
  autoFocus?: boolean;
}

/**
 * Title search over our own verified catalog index. Prefix matches of the main title come first,
 * then aliases ("Also known as …"); middle-of-title and typo matches are kept in "Other matches".
 * Search is synchronous on the current text, so an older result can never replace a newer one.
 */
export function TitleAutocomplete(props: Props) {
  const { index, type, value } = props;
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(FIRST);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => setLimit(FIRST), [value, type]);

  const result = useMemo(() => (index && value.trim() ? index.search(value, type) : null), [index, value, type]);

  // One flat list for keyboard navigation.
  const sections = useMemo(() => {
    if (!result) return [];
    const s: { key: string; title: string; hits: SearchHit[]; hidden: number }[] = [];
    const take = (hits: SearchHit[]) => hits.slice(0, limit);
    s.push({ key: 'in', title: `${CONTENT_TYPE_LABEL[type]} titles`, hits: take(result.inType), hidden: Math.max(0, result.inType.length - limit) });
    if (result.otherTypes.length) s.push({ key: 'ot', title: 'Other types', hits: take(result.otherTypes), hidden: Math.max(0, result.otherTypes.length - limit) });
    if (result.otherMatches.length) s.push({ key: 'om', title: 'Other matches', hits: take(result.otherMatches), hidden: Math.max(0, result.otherMatches.length - limit) });
    return s;
  }, [result, limit, type]);
  const flat = sections.flatMap((s) => s.hits);
  const hidden = sections.reduce((n, s) => n + s.hidden, 0);

  useEffect(() => {
    if (props.inline) return;
    const onDoc = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [props.inline]);

  const pick = (h: SearchHit) => {
    const parent = h.item.parentId ? index?.get(h.item.parentId) : undefined;
    if (parent) props.onPick({ item: parent, season: h.item });
    else props.onPick({ item: h.item });
    setOpen(false);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(flat.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(-1, a - 1));
    } else if (e.key === 'Enter' && open && active >= 0 && flat[active]) {
      e.preventDefault();
      pick(flat[active]);
    } else if (e.key === 'Escape') setOpen(false);
  };

  const showList = open && value.trim().length > 0;
  let n = -1;
  return (
    <div className={`ac${props.inline ? ' is-inline' : ''}`} ref={wrap}>
      <input
        id={props.inputId}
        type="text"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="Start typing a title"
        autoFocus={props.autoFocus}
        enterKeyHint="search"
        value={value}
        onChange={(e) => {
          props.onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKey}
      />
      {props.catalogError && <p className="hint">{props.catalogError}</p>}
      {!index && !props.catalogError && value.trim() && <p className="hint">Loading the title list…</p>}
      {showList && (
        <div className="ac-panel" id={listId} role="listbox" aria-label="Matching titles">
          {result && (
            <p className="ac-count" aria-live="polite">
              {result.total === 0 ? 'No matching titles in our list.' : `${result.total} matching ${result.total === 1 ? 'title' : 'titles'}`}
            </p>
          )}
          {sections.map((s) =>
            s.hits.length === 0 && s.key === 'in' ? (
              result && result.total > 0 ? (
                <p key={s.key} className="ac-section-empty">
                  No {CONTENT_TYPE_LABEL[type]} titles start with “{value.trim()}”.
                </p>
              ) : null
            ) : (
              <div key={s.key} role="group" aria-label={s.title}>
                <p className="ac-section">{s.title}</p>
                {s.hits.map((h) => {
                  n++;
                  const idx = n;
                  const existing = props.inDiary.get(h.item.parentId ? `${h.item.parentId}|${h.item.id}` : `${h.item.id}|`);
                  return (
                    <div key={h.item.id} className={`ac-opt${idx === active ? ' is-active' : ''}`}>
                      <button
                        type="button"
                        id={`${listId}-${idx}`}
                        role="option"
                        aria-selected={idx === active}
                        className="ac-pick"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => pick(h)}
                      >
                        <span className="t">{h.item.title}</span>
                        <span className="s">
                          {[h.item.year ?? 'Year not listed', CONTENT_TYPE_LABEL[h.item.type], h.item.titleKo].filter(Boolean).join(' · ')}
                        </span>
                        {h.matchedAlias && <span className="aka">Also known as {h.matchedAlias}</span>}
                      </button>
                      {existing && (
                        <button type="button" className="btn btn-link ac-existing" onClick={() => props.onOpenExisting(existing)}>
                          Already in your diary — open
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ),
          )}
          {hidden > 0 && (
            <button type="button" className="btn btn-link" onMouseDown={(e) => e.preventDefault()} onClick={() => setLimit((l) => l + 20)}>
              Show more ({hidden} more)
            </button>
          )}
          {props.onManual && (
            <button
              type="button"
              className="btn ac-manual"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                props.onManual?.(value.trim());
                setOpen(false);
              }}
            >
              Add “{value.trim()}” manually
            </button>
          )}
        </div>
      )}
    </div>
  );
}
