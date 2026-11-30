/**
 * Tiny promise wrapper over IndexedDB. One database per "space":
 *   kimchi-rating-guest        guest diary on this device
 *   kimchi-rating-user-<uid>   local cache for a signed-in account (never shown to another account)
 *   kimchi-rating-test         automated tests only, never the real diary
 */
const DB_VERSION = 1;
export const STORE_ENTRIES = 'entries';
export const STORE_META = 'meta';

export function dbNameFor(space: string) {
  return `kimchi-rating-${space}`;
}

const cache = new Map<string, Promise<IDBDatabase>>();

export function openDb(space: string): Promise<IDBDatabase> {
  const name = dbNameFor(space);
  const existing = cache.get(name);
  if (existing) return existing;
  const p = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('This browser cannot save data on this device.'));
      return;
    }
    const req = indexedDB.open(name, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ENTRIES)) {
        const s = db.createObjectStore(STORE_ENTRIES, { keyPath: 'id' });
        s.createIndex('catalogId', 'catalogId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_META)) db.createObjectStore(STORE_META);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        cache.delete(name);
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error ?? new Error('Could not open storage.'));
    req.onblocked = () => reject(new Error('Storage is busy in another tab. Please close other tabs and try again.'));
  });
  cache.set(name, p);
  p.catch(() => cache.delete(name));
  return p;
}

function tx<T>(db: IDBDatabase, store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let result: T;
    const req = fn(s);
    if (req) req.onsuccess = () => (result = req.result);
    // Resolve only after the transaction commits, so "Saved" means really saved.
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error ?? new Error('Could not save.'));
    t.onabort = () => reject(t.error ?? new Error('Saving was cancelled.'));
  });
}

export async function idbGetAll<T>(space: string, store: string): Promise<T[]> {
  const db = await openDb(space);
  return tx<T[]>(db, store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>);
}

export async function idbGet<T>(space: string, store: string, key: IDBValidKey): Promise<T | undefined> {
  const db = await openDb(space);
  return tx<T | undefined>(db, store, 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>);
}

export async function idbPut<T>(space: string, store: string, value: T, key?: IDBValidKey): Promise<void> {
  const db = await openDb(space);
  await tx(db, store, 'readwrite', (s) => {
    s.put(value, key);
  });
}

export async function idbPutMany<T>(space: string, store: string, values: T[]): Promise<void> {
  const db = await openDb(space);
  await tx(db, store, 'readwrite', (s) => {
    for (const v of values) s.put(v);
  });
}

export async function idbDelete(space: string, store: string, key: IDBValidKey): Promise<void> {
  const db = await openDb(space);
  await tx(db, store, 'readwrite', (s) => {
    s.delete(key);
  });
}

export async function idbClear(space: string, store: string): Promise<void> {
  const db = await openDb(space);
  await tx(db, store, 'readwrite', (s) => {
    s.clear();
  });
}

/** Close and delete one space's database (used on sign-out to remove an account's local copy). */
export async function deleteSpace(space: string): Promise<void> {
  const name = dbNameFor(space);
  const open = cache.get(name);
  if (open) {
    try {
      (await open).close();
    } catch {
      /* ignore */
    }
    cache.delete(name);
  }
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}
