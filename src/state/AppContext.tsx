import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isNativeApp } from '../lib/native';
import { clearPendingEmail, emailCodeError, savePendingEmail } from '../lib/emailCode';
import { listenForNativeAuthReturn, nativeAppleSignIn, nativeGoogleSignIn } from '../lib/nativeAuth';
import type { Session, User } from '@supabase/supabase-js';
import type { AppSettings, DiaryEntry } from '../domain/types';
import { AccountRepo, LocalRepo, type DiaryRepo, type SyncStatus } from '../storage/repo';
import { supabase, supabaseConfigured } from '../lib/supabase';
import { loadSettings, saveSettings } from './settings';
import { EMPTY_FILTERS, type FilterState } from '../domain/filters';
import { deleteSpace } from '../storage/idb';

export interface Profile {
  id: string;
  nickname: string;
  share_slug: string;
  ranking_public: boolean;
  community_opt_in: boolean;
  share_reviews: boolean;
  share_genres: boolean;
  share_moods: boolean;
  share_services: boolean;
}

export interface Toast {
  id: number;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: 'ok' | 'error';
}

export type RankingMode = 'mine' | 'community';

export interface HomeView {
  mode: RankingMode;
  filters: FilterState;
  scrollY: number;
  shown: number;
  /** Page of the Mine list (8 per page). */
  page?: number;
}

interface AppState {
  ready: boolean;
  /** True once we know whether someone is signed in. */
  authChecked: boolean;
  repo: DiaryRepo;
  entries: DiaryEntry[];
  loadError: string | null;
  reload: () => Promise<void>;
  saveEntry: (e: DiaryEntry) => Promise<DiaryEntry>;
  deleteEntry: (id: string) => Promise<DiaryEntry | undefined>;
  /** Delete every entry in this diary (device copy and, when signed in, the online copy). Returns how many. */
  deleteAllEntries: () => Promise<number>;
  restoreEntry: (e: DiaryEntry) => Promise<void>;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  refreshProfile: () => Promise<void>;
  updateProfile: (patch: Partial<Profile>) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  /** iPhone app only. */
  signInWithApple: () => Promise<void>;
  sendEmailCode: (email: string) => Promise<void>;
  verifyEmailCode: (email: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
  syncStatus: SyncStatus;
  syncNow: () => Promise<void>;
  online: boolean;
  toasts: Toast[];
  toast: (t: Omit<Toast, 'id'>) => void;
  dismissToast: (id: number) => void;
  home: HomeView;
  setHome: (patch: Partial<HomeView>) => void;
}

const Ctx = createContext<AppState | null>(null);

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside provider');
  return v;
}

const HOME_KEY = 'kimchi-rating:home';

function loadHome(lastType: AppSettings['lastContentType']): HomeView {
  try {
    const raw = sessionStorage.getItem(HOME_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* ignore */
  }
  return { mode: supabaseConfigured ? 'community' : 'mine', filters: { ...EMPTY_FILTERS, type: 'all' }, scrollY: 0, shown: 60 } as HomeView & { _t?: typeof lastType };
}

export function AppProvider({ children, guestSpace = 'guest' }: { children: ReactNode; guestSpace?: string }) {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [session, setSession] = useState<Session | null>(null);
  const [authChecked, setAuthChecked] = useState(!supabaseConfigured);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [entries, setEntries] = useState<DiaryEntry[]>([]);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local-only');
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [home, setHomeState] = useState<HomeView>(() => loadHome(settings.lastContentType));
  const toastId = useRef(1);

  const user = session?.user ?? null;
  const repo: DiaryRepo = useMemo(
    () => (user && supabase ? new AccountRepo(supabase, user.id) : new LocalRepo(guestSpace)),
    [user?.id, guestSpace], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // --- auth ---
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthChecked(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_evt, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const toast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = toastId.current++;
    setToasts((all) => [...all.slice(-2), { ...t, id }]);
    window.setTimeout(() => setToasts((all) => all.filter((x) => x.id !== id)), t.onAction ? 9000 : 5000);
  }, []);

  // iPhone app: Google sign-in comes back through a com.kimchirating.app:// link.
  useEffect(() => {
    if (!supabase || !isNativeApp) return;
    void listenForNativeAuthReturn(supabase, (text) => toast({ text, tone: 'error' }));
  }, [toast]);

  const dismissToast = useCallback((id: number) => setToasts((all) => all.filter((x) => x.id !== id)), []);

  const reload = useCallback(async () => {
    try {
      setEntries(await repo.list());
      setLoadError(null);
    } catch (e) {
      setLoadError((e as Error).message || 'Your diary could not be opened on this device.');
    }
  }, [repo]);

  const syncNow = useCallback(async () => {
    if (repo.kind !== 'account') {
      setSyncStatus('local-only');
      return;
    }
    const status = await repo.sync().catch(() => 'error' as SyncStatus);
    setSyncStatus(status);
    await reload();
  }, [repo, reload]);

  // Switch diaries when the account changes. The previous account's entries are cleared from memory first.
  useEffect(() => {
    if (!authChecked) return;
    let alive = true;
    setEntries([]);
    setReady(false);
    (async () => {
      await reload();
      if (!alive) return;
      setReady(true);
      if (repo.kind === 'account') {
        setSyncStatus('pending');
        const s = await repo.sync().catch(() => 'error' as SyncStatus);
        if (!alive) return;
        setSyncStatus(s);
        await reload();
      } else setSyncStatus('local-only');
    })();
    return () => {
      alive = false;
    };
  }, [repo, authChecked, reload]);

  useEffect(() => {
    if (online && repo.kind === 'account') void syncNow();
  }, [online]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- profile ---
  const refreshProfile = useCallback(async () => {
    if (!supabase || !user) {
      setProfile(null);
      return;
    }
    const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (data) setProfile(data as Profile);
    else {
      const { data: created } = await supabase.from('profiles').insert({ id: user.id }).select('*').maybeSingle();
      setProfile((created as Profile) ?? null);
    }
  }, [user]);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const updateProfile = useCallback(
    async (patch: Partial<Profile>) => {
      if (!supabase || !user) throw new Error('Please sign in first.');
      const { data, error } = await supabase.from('profiles').update(patch).eq('id', user.id).select('*').single();
      if (error) throw new Error(error.message.includes('nickname') ? 'Please use a nickname of 1 to 40 letters.' : 'Could not save. Please try again.');
      setProfile(data as Profile);
    },
    [user],
  );

  // --- diary actions ---
  const saveEntry = useCallback(
    async (e: DiaryEntry) => {
      const saved = await repo.save(e);
      setEntries((all) => [saved, ...all.filter((x) => x.id !== saved.id)]);
      setSyncStatus(saved.syncState === 'pending' ? 'pending' : repo.kind === 'account' ? 'synced' : 'local-only');
      return saved;
    },
    [repo],
  );

  const deleteEntry = useCallback(
    async (id: string) => {
      const old = entries.find((x) => x.id === id);
      await repo.remove(id);
      setEntries((all) => all.filter((x) => x.id !== id));
      return old;
    },
    [repo, entries],
  );

  const deleteAllEntries = useCallback(async () => {
    const ids = entries.map((e) => e.id);
    let done = 0;
    try {
      for (const id of ids) {
        await repo.remove(id);
        done++;
      }
    } finally {
      const gone = new Set(ids.slice(0, done));
      setEntries((all) => all.filter((x) => !gone.has(x.id)));
    }
    return done;
  }, [repo, entries]);

  const restoreEntry = useCallback(
    async (e: DiaryEntry) => {
      const saved = await repo.save({ ...e, syncState: undefined });
      setEntries((all) => [saved, ...all.filter((x) => x.id !== saved.id)]);
    },
    [repo],
  );

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((s) => {
      const next = { ...s, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const setHome = useCallback((patch: Partial<HomeView>) => {
    setHomeState((h) => {
      const next = { ...h, ...patch };
      try {
        sessionStorage.setItem(HOME_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) throw new Error('Online accounts are not set up for this app yet.');
    try {
      sessionStorage.setItem('kimchi-rating:after-login', window.location.pathname + window.location.search);
    } catch {
      /* ignore */
    }
    if (isNativeApp) return nativeGoogleSignIn(supabase);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) throw new Error('Google sign-in is not available right now. Please try again later.');
  }, []);

  const signInWithApple = useCallback(async () => {
    if (!supabase) throw new Error('Online accounts are not set up for this app yet.');
    await nativeAppleSignIn(supabase);
  }, []);

  const sendEmailCode = useCallback(async (email: string) => {
    if (!supabase) throw new Error('Online accounts are not set up for this app yet.');
    const { error } = await supabase.auth.signInWithOtp({ email });
    if (error) throw new Error(emailCodeError(error.code));
    savePendingEmail(email);
  }, []);

  const verifyEmailCode = useCallback(async (email: string, code: string) => {
    if (!supabase) throw new Error('Online accounts are not set up for this app yet.');
    const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
    if (error) throw new Error(emailCodeError(error.code));
    clearPendingEmail();
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    const uid = user?.id;
    const pending = entries.some((e) => e.syncState && e.syncState !== 'synced');
    await supabase.auth.signOut();
    setEntries([]);
    setProfile(null);
    // Remove this account's copy from the device so the next person cannot see it.
    if (uid && !pending && typeof indexedDB !== 'undefined') await deleteSpace(`user-${uid}`);
  }, [user, entries]);

  const value: AppState = {
    ready,
    authChecked,
    repo,
    entries,
    loadError,
    reload,
    saveEntry,
    deleteEntry,
    deleteAllEntries,
    restoreEntry,
    settings,
    updateSettings,
    user,
    session,
    profile,
    refreshProfile,
    updateProfile,
    signInWithGoogle,
    signInWithApple,
    sendEmailCode,
    verifyEmailCode,
    signOut,
    syncStatus,
    syncNow,
    online,
    toasts,
    toast,
    dismissToast,
    home,
    setHome,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
