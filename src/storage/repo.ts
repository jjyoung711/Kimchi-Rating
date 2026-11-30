import type { DiaryEntry } from '../domain/types';
import { idbDelete, idbGetAll, idbPut, STORE_ENTRIES, idbGet, STORE_META } from './idb';
import type { SupabaseClient } from '@supabase/supabase-js';
import { entryFromRow, entryToRow } from './rowMapping';

export type SyncStatus = 'local-only' | 'synced' | 'pending' | 'offline' | 'error';

export interface DiaryRepo {
  readonly kind: 'guest' | 'account';
  readonly space: string;
  list(): Promise<DiaryEntry[]>;
  save(entry: DiaryEntry): Promise<DiaryEntry>;
  remove(id: string): Promise<void>;
  /** Signed-in accounts only: push pending local changes and pull the latest online copy. */
  sync(): Promise<SyncStatus>;
}

export class DuplicateEntryError extends Error {
  constructor(public existingId: string) {
    super('This title is already in your diary.');
  }
}

function findDuplicate(all: DiaryEntry[], e: DiaryEntry): DiaryEntry | undefined {
  if (!e.catalogId) return undefined; // manual titles are never merged automatically
  return all.find(
    (x) => x.id !== e.id && x.syncState !== 'deleted-pending' && x.catalogId === e.catalogId && (x.seasonId ?? null) === (e.seasonId ?? null),
  );
}

/** Guest diary: stays on this device only (IndexedDB). */
export class LocalRepo implements DiaryRepo {
  readonly kind = 'guest' as const;
  constructor(readonly space: string = 'guest') {}

  async list() {
    const all = await idbGetAll<DiaryEntry>(this.space, STORE_ENTRIES);
    return all.filter((e) => e.syncState !== 'deleted-pending');
  }

  async save(entry: DiaryEntry) {
    const all = await idbGetAll<DiaryEntry>(this.space, STORE_ENTRIES);
    const dup = findDuplicate(all, entry);
    if (dup) throw new DuplicateEntryError(dup.id);
    const clean = { ...entry, syncState: undefined };
    await idbPut(this.space, STORE_ENTRIES, clean);
    return clean;
  }

  async remove(id: string) {
    await idbDelete(this.space, STORE_ENTRIES, id);
  }

  async sync(): Promise<SyncStatus> {
    return 'local-only';
  }
}

/**
 * Signed-in diary: a per-account local cache (so it works offline) plus Supabase.
 * Each account has its own IndexedDB database, so after sign-out or switching
 * accounts the previous account's private entries are not shown.
 */
export class AccountRepo implements DiaryRepo {
  readonly kind = 'account' as const;
  readonly space: string;
  constructor(private client: SupabaseClient, readonly userId: string) {
    this.space = `user-${userId}`;
  }

  async list() {
    const all = await idbGetAll<DiaryEntry>(this.space, STORE_ENTRIES);
    return all.filter((e) => e.syncState !== 'deleted-pending');
  }

  async save(entry: DiaryEntry) {
    const all = await idbGetAll<DiaryEntry>(this.space, STORE_ENTRIES);
    const dup = findDuplicate(all, entry);
    if (dup) throw new DuplicateEntryError(dup.id);
    const pending: DiaryEntry = { ...entry, syncState: 'pending' };
    await idbPut(this.space, STORE_ENTRIES, pending);
    try {
      await this.pushOne(pending);
      const synced: DiaryEntry = { ...pending, syncState: 'synced' };
      await idbPut(this.space, STORE_ENTRIES, synced);
      return synced;
    } catch (err) {
      if (err instanceof DuplicateEntryError) {
        await idbDelete(this.space, STORE_ENTRIES, entry.id);
        throw err;
      }
      // Saved on this device; will be sent later ("Pending sync").
      return pending;
    }
  }

  async remove(id: string) {
    const existing = await idbGet<DiaryEntry>(this.space, STORE_ENTRIES, id);
    if (!existing) return;
    await idbPut(this.space, STORE_ENTRIES, { ...existing, syncState: 'deleted-pending' });
    try {
      const { error } = await this.client.from('entries').delete().eq('id', id);
      if (error) throw error;
      await idbDelete(this.space, STORE_ENTRIES, id);
    } catch {
      /* stays deleted-pending until next sync */
    }
  }

  private async pushOne(e: DiaryEntry) {
    const { error } = await this.client.from('entries').upsert(entryToRow(e, this.userId), { onConflict: 'id' });
    if (error) {
      if (error.code === '23505') {
        // unique (user, catalog title, season) — find the other row id
        const { data } = await this.client
          .from('entries')
          .select('id')
          .eq('catalog_id', e.catalogId!)
          .is('season_id', e.seasonId ?? null)
          .maybeSingle();
        throw new DuplicateEntryError((data as { id: string } | null)?.id ?? '');
      }
      throw error;
    }
  }

  async sync(): Promise<SyncStatus> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
    const local = await idbGetAll<DiaryEntry>(this.space, STORE_ENTRIES);
    let failed = false;
    for (const e of local) {
      try {
        if (e.syncState === 'pending') {
          await this.pushOne(e);
          await idbPut(this.space, STORE_ENTRIES, { ...e, syncState: 'synced' });
        } else if (e.syncState === 'deleted-pending') {
          const { error } = await this.client.from('entries').delete().eq('id', e.id);
          if (error) throw error;
          await idbDelete(this.space, STORE_ENTRIES, e.id);
        }
      } catch {
        failed = true;
      }
    }
    const { data, error } = await this.client.from('entries').select('*');
    if (error) return 'error';
    const remote = (data ?? []).map(entryFromRow);
    const remoteIds = new Set(remote.map((r) => r.id));
    const localNow = await idbGetAll<DiaryEntry>(this.space, STORE_ENTRIES);
    const localById = new Map(localNow.map((e) => [e.id, e]));
    for (const r of remote) {
      const l = localById.get(r.id);
      if (l && l.syncState && l.syncState !== 'synced') continue; // keep unsent local change
      await idbPut(this.space, STORE_ENTRIES, { ...r, syncState: 'synced' });
    }
    // Rows deleted on another device
    for (const l of localNow) {
      if (l.syncState === 'synced' && !remoteIds.has(l.id)) await idbDelete(this.space, STORE_ENTRIES, l.id);
    }
    await idbPut(this.space, STORE_META, new Date().toISOString(), 'lastSync');
    return failed ? 'pending' : 'synced';
  }
}
