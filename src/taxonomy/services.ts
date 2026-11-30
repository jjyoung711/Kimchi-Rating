import type { ServiceKind } from '../domain/types';

export interface ServiceDef {
  id: string;
  label: string;
  kind: ServiceKind;
  /** Former names and common spellings, used for search only. */
  aliases?: string[];
  /** Shown in the first row before "More services". */
  primary?: boolean;
  /** Lets the user add an optional detail (e.g. broadcaster name or custom name). */
  detailPrompt?: string;
}

// "Where did I watch?" choices. This is a personal viewing history list only.
// It does not claim any service is available in a country or carries any title.
export const SERVICES: ServiceDef[] = [
  { id: 'kocowa', label: 'KOCOWA+', kind: 'streaming', aliases: ['kocowa', 'kocowa+', 'cocowa', 'kocowa plus'], primary: true },
  { id: 'viki', label: 'Rakuten Viki', kind: 'streaming', aliases: ['viki', 'rakuten viki'], primary: true },
  { id: 'netflix', label: 'Netflix', kind: 'streaming', primary: true },
  { id: 'hulu', label: 'Hulu', kind: 'streaming', primary: true },
  { id: 'disney_plus', label: 'Disney+', kind: 'streaming', aliases: ['disney plus', 'disney'], primary: true },
  { id: 'prime_video', label: 'Prime Video', kind: 'streaming', aliases: ['amazon', 'amazon prime', 'prime'], primary: true },
  // Personal history keeps a single "Apple TV" choice. Availability data separates
  // apple_tv_plus (subscription) from apple_tv_store (rent/buy).
  { id: 'apple_tv', label: 'Apple TV', kind: 'streaming', aliases: ['apple tv+', 'apple tv plus', 'itunes', 'apple'], primary: true },
  { id: 'youtube', label: 'YouTube', kind: 'streaming', aliases: ['youtube premium', 'yt'], primary: true },
  { id: 'ondemandkorea', label: 'OnDemandKorea', kind: 'streaming', aliases: ['odk', 'on demand korea'] },
  { id: 'tving', label: 'TVING', kind: 'streaming', aliases: ['tving'] },
  { id: 'wavve', label: 'Wavve', kind: 'streaming', aliases: ['wave'] },
  { id: 'coupang_play', label: 'Coupang Play', kind: 'streaming', aliases: ['coupang'] },
  { id: 'viu', label: 'Viu', kind: 'streaming' },
  { id: 'iqiyi', label: 'iQIYI', kind: 'streaming', aliases: ['iqiyi', 'iq'] },
  { id: 'wetv', label: 'WeTV', kind: 'streaming', aliases: ['we tv'] },
  { id: 'rakuten_tv', label: 'Rakuten TV', kind: 'streaming' },
  { id: 'hbo_max', label: 'HBO Max', kind: 'streaming', aliases: ['max', 'hbo', 'hbo max'] },
  { id: 'paramount_plus', label: 'Paramount+', kind: 'streaming', aliases: ['paramount plus', 'paramount'] },
  { id: 'peacock', label: 'Peacock', kind: 'streaming' },
  { id: 'tubi', label: 'Tubi', kind: 'streaming' },
  { id: 'pluto_tv', label: 'Pluto TV', kind: 'streaming', aliases: ['pluto'] },
  { id: 'roku_channel', label: 'The Roku Channel', kind: 'streaming', aliases: ['roku'] },
  { id: 'asiancrush', label: 'AsianCrush', kind: 'streaming', aliases: ['asian crush'] },
  { id: 'mubi', label: 'MUBI', kind: 'streaming' },
  { id: 'criterion', label: 'The Criterion Channel', kind: 'streaming', aliases: ['criterion'] },
  { id: 'kanopy', label: 'Kanopy', kind: 'streaming', aliases: ['library'] },
  { id: 'hoopla', label: 'Hoopla', kind: 'streaming', aliases: ['library'] },
  { id: 'kbs_world', label: 'KBS World', kind: 'streaming', aliases: ['kbs'] },
  // Ways of watching (methods), shown in the same easy picker.
  { id: 'live', label: 'Live (live broadcast)', kind: 'method', aliases: ['live', 'broadcast'], detailPrompt: 'Channel or service (optional)' },
  { id: 'broadcast_tv', label: 'Broadcast / Cable TV', kind: 'method', aliases: ['tv', 'cable', 'television'], detailPrompt: 'Channel name (optional)' },
  { id: 'cinema', label: 'Cinema', kind: 'method', aliases: ['theater', 'theatre', 'movie theater'] },
  { id: 'dvd_bluray', label: 'DVD / Blu-ray', kind: 'method', aliases: ['dvd', 'blu-ray', 'bluray', 'disc'] },
  { id: 'other', label: 'Other', kind: 'method', detailPrompt: 'Where did you watch? (name)' },
];

export const SERVICE_BY_ID: Record<string, ServiceDef> = Object.fromEntries(SERVICES.map((s) => [s.id, s]));

/** Availability-only provider ids (not offered in the personal picker). */
export const AVAILABILITY_ONLY_PROVIDERS: Record<string, string> = {
  apple_tv_plus: 'Apple TV+ (subscription)',
  apple_tv_store: 'Apple TV (rent or buy)',
};

export function serviceLabel(id: string): string {
  return SERVICE_BY_ID[id]?.label ?? AVAILABILITY_ONLY_PROVIDERS[id] ?? id;
}
