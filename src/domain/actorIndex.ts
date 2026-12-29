import { compactTitle, editDistance, normalizeTitle } from './normalize';

/** src/generated/cast.json, built by scripts/catalog/build.mjs from Wikipedia cast lists. */
export interface CastFile {
  /** Catalog ids; people point at them by position to keep the file small. */
  ids: string[];
  people: { id: string; en?: string; ko?: string; born?: number; aka?: string[]; in: number[] }[];
}

export interface Actor {
  id: string;
  name: string;
  /** Korean name, when `name` is the English one. */
  nameKo?: string;
  /** Birth year, to tell namesakes apart. */
  born?: number;
  titleIds: string[];
}

export interface ActorResult {
  /** The one actor the text (or an earlier tap) clearly means. */
  actor: Actor | null;
  /** Everyone else who matches, best match first. */
  others: Actor[];
}

export class ActorIndex {
  private people: { actor: Actor; keys: string[]; words: string[] }[];

  constructor(file: CastFile) {
    this.people = file.people.map((p) => {
      const names = [p.en, p.ko, ...(p.aka ?? [])].filter((n): n is string => !!n);
      const keys = new Set<string>();
      const words = new Set<string>();
      for (const n of names) {
        const parts = normalizeTitle(n).split(' ');
        keys.add(parts.join(''));
        // "Soo-hyun Kim" finds "Kim Soo-hyun"
        if (parts.length > 1) keys.add([...parts.slice(1), parts[0]].join(''));
        parts.forEach((w) => words.add(w));
      }
      return {
        actor: { id: p.id, name: p.en ?? p.ko ?? '', nameKo: p.en ? p.ko : undefined, born: p.born, titleIds: p.in.map((i) => file.ids[i]) },
        keys: [...keys],
        words: [...words],
      };
    });
  }

  search(raw: string, pickedId?: string | null): ActorResult {
    const q = compactTitle(raw);
    if (!q) return { actor: null, others: [] };
    const score = (p: (typeof this.people)[number]) =>
      p.actor.id === pickedId ? -1
      : p.keys.includes(q) ? 0
      : p.keys.some((k) => k.startsWith(q)) ? 1
      : p.words.some((w) => w.startsWith(q)) ? 2
      : -2;
    let hits = this.people.map((p) => ({ p, s: score(p) })).filter((h) => h.s > -2);
    if (!hits.length && q.length >= 5) {
      const max = q.length >= 8 ? 2 : 1;
      hits = this.people
        .map((p) => ({ p, s: 3 + Math.min(...p.keys.map((k) => editDistance(k, q, max))) }))
        .filter((h) => h.s <= 3 + max);
    }
    hits.sort((a, b) => a.s - b.s || b.p.actor.titleIds.length - a.p.actor.titleIds.length || a.p.actor.name.localeCompare(b.p.actor.name));
    const actors = hits.map((h) => h.p.actor);
    const sure = hits.length === 1 || hits[0]?.s === -1 || (hits[0]?.s === 0 && hits[1]?.s !== 0);
    return sure ? { actor: actors[0], others: actors.slice(1) } : { actor: null, others: actors };
  }
}
