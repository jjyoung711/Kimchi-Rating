import { useApp } from '../state/AppContext';
import { useAvailability } from '../state/availability';
import { COUNTRIES } from '../state/settings';
import { serviceLabel } from '../taxonomy/services';
import type { Availability, CatalogItem } from '../domain/types';

const OFFER_LABEL: Record<Availability['offer'], string> = {
  subscription: 'Subscription',
  free: 'Free',
  free_with_ads: 'Free with ads',
  rent: 'Rent',
  buy: 'Buy',
};

/**
 * "Where can I watch?" — separate from "Where did I watch?". Shows only checked availability with
 * its date. With no checked data it says so and offers search links (never "Nowhere to watch").
 */
export function WhereToWatch({ item, title, year }: { item?: CatalogItem; title: string; year?: number }) {
  const { settings, updateSettings } = useApp();
  const rows = useAvailability(item?.id ?? null, settings.country);
  const country = settings.country;
  const q = encodeURIComponent(title);
  const lastChecked = rows?.length ? rows.map((r) => r.checkedAt).sort().at(-1) : undefined;
  const fromTmdb = rows?.some((r) => /tmdb|justwatch/i.test(r.source));

  return (
    <section className="where" aria-labelledby="where-h">
      <h3 id="where-h">Where can I watch?</h3>
      <div className="row">
        <label htmlFor="country">Country</label>
        <select id="country" value={country} onChange={(e) => updateSettings({ country: e.target.value })}>
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>{c.label}</option>
          ))}
        </select>
      </div>
      {rows === null ? (
        <p className="subtle">Checking…</p>
      ) : rows.length ? (
        <>
          <ul className="offer-list">
            {rows.map((r) => (
              <li key={`${r.serviceId}-${r.offer}`}>
                <strong>{serviceLabel(r.serviceId)}</strong> · {OFFER_LABEL[r.offer]}
                {r.englishSubtitles?.value ? ' · English subtitles' : ''}
                {r.link && (
                  <> · <a href={r.link} target="_blank" rel="noreferrer">Open</a></>
                )}
              </li>
            ))}
          </ul>
          <p className="subtle small">Last checked {lastChecked}. Services change often, so please check before you plan to watch.</p>
          {fromTmdb && <p className="subtle small">Streaming information from JustWatch via TMDB.</p>}
        </>
      ) : (
        <>
          <p><strong>Availability not verified</strong> for {COUNTRIES.find((c) => c.code === country)?.label ?? country}.</p>
          <p className="hint">We only show services we have checked. You can search here:</p>
          <ul className="link-list">
            <li><a href={`https://www.justwatch.com/${country.toLowerCase()}/search?q=${q}`} target="_blank" rel="noreferrer">Search on JustWatch</a></li>
            {item?.externalIds?.viki && (
              <li><a href={`https://www.viki.com/tv/${item.externalIds.viki}`} target="_blank" rel="noreferrer">Rakuten Viki title page</a></li>
            )}
            {item?.youtube?.url && (
              <li><a href={item.youtube.url} target="_blank" rel="noreferrer">Official YouTube channel</a></li>
            )}
            <li><a href={`https://www.google.com/search?q=${encodeURIComponent(`watch "${title}"${year ? ` ${year}` : ''} Korean`)}`} target="_blank" rel="noreferrer">Search the web</a></li>
          </ul>
        </>
      )}
    </section>
  );
}
