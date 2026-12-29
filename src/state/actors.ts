import { useEffect, useState } from 'react';
import { ActorIndex, type CastFile } from '../domain/actorIndex';

let loading: Promise<ActorIndex> | null = null;

/** Cast lists, loaded the first time someone searches by actor. null while loading. */
export function useActors(on: boolean): { actors: ActorIndex | null; error: boolean } {
  const [actors, setActors] = useState<ActorIndex | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!on || actors) return;
    let alive = true;
    setError(false);
    loading ??= import('../generated/cast.json').then((m) => new ActorIndex((m as unknown as { default: CastFile }).default));
    loading.then((a) => alive && setActors(a)).catch(() => {
      loading = null;
      if (alive) setError(true);
    });
    return () => {
      alive = false;
    };
  }, [on, actors]);
  return { actors, error };
}
