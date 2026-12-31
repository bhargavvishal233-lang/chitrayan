import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { BOOKS_CATALOGUE, type BookItem, getBookBySlug as getStaticBookBySlug } from '../data/books';
import {
  getSupabaseClient,
  getSupabaseConfigError,
  isSupabaseConfigured,
} from '../lib/supabaseClient';
import {
  buildOAuthCallbackUrl,
  buildPasswordResetRedirectUrl,
  sanitizeReturnTo,
} from '../lib/authRedirect';
import {
  type AccountRole,
  type AdminOverviewSuccess,
  type ApiErrorResult,
  type BackendHealthStatus,
  type CreateOrderSuccess,
  type DownloadUrlSuccess,
  type EntitlementRecord,
  type OrderRecord,
  type ReaderPagesSuccess,
  type UserProfileRecord,
  type VerifyPaymentSuccess,
  apiCancelOrder,
  apiCreateOrder,
  apiFetchAdminOverview,
  apiFetchDownloadUrl,
  apiFetchReaderPages,
  apiReconcileOrder,
  apiVerifyPayment,
  fetchBackendHealth,
  fetchPublicBooks,
  fetchUserAccountSnapshot,
} from '../lib/backendApi';

const LEGACY_LOCAL_STATE_KEYS = [
  'chitrayan.store.state.v1',
  'chitrayan.google.oauth.pending.v1',
];

export type { OrderRecord };
export type { OrderStatus, AccountRole } from '../lib/backendApi';

export interface BookReadingProgress {
  lastPage: number;
  bookmarks: number[];
  updatedAtIso: string;
}

export interface ToastState {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const isSafeReturnPath = sanitizeReturnTo;

interface StoreContextValue {
  authReady: boolean;
  isLoadingAccount: boolean;
  isSignedIn: boolean;
  userId: string | null;
  readerName: string;
  readerEmail: string | null;
  readerAvatarUrl: string | null;
  accountRole: AccountRole;
  supabaseConfigured: boolean;
  supabaseConfigError: string | null;
  backendHealth: BackendHealthStatus;
  catalogue: BookItem[];
  getBookBySlug: (slug: string | undefined) => BookItem | undefined;
  ownedSlugs: string[];
  wishlistSlugs: string[];
  orders: OrderRecord[];
  entitlements: Record<string, EntitlementRecord>;
  toast: ToastState | null;
  isProcessingCheckout: boolean;
  showToast: (
    msg: string,
    action?: { actionLabel: string; onAction: () => void },
  ) => void;
  dismissToast: () => void;
  signInWithGoogle: (returnTo?: string) => Promise<{ error?: string }>;
  signInWithPassword: (email: string, password: string) => Promise<{ error?: string }>;
  signUpWithEmail: (params: {
    email: string;
    password: string;
    displayName: string;
    returnTo?: string;
  }) => Promise<{ error?: string; needsEmailVerification?: boolean }>;
  requestPasswordReset: (email: string) => Promise<{ error?: string }>;
  updatePassword: (newPassword: string) => Promise<{ error?: string }>;
  completeAuthCallback: (
    search: string,
    hash: string,
  ) => Promise<{ returnTo: string; isRecovery: boolean; error?: string }>;
  signOut: () => Promise<void>;
  isBookOwned: (slug: string) => boolean;
  isWishlisted: (slug: string) => boolean;
  toggleWishlist: (slug: string) => Promise<void>;
  getReadingProgress: (slug: string) => BookReadingProgress;
  setLastReadPage: (slug: string, page: number) => Promise<void>;
  resetReadingProgress: (slug: string) => Promise<void>;
  togglePageBookmark: (slug: string, page: number) => Promise<void>;
  isPageBookmarked: (slug: string, page: number) => boolean;
  getOrderById: (id: string | undefined) => OrderRecord | undefined;
  getActivePendingOrderForBook: (slug: string) => OrderRecord | undefined;
  refreshAccountSnapshot: () => Promise<void>;
  refreshBackendHealth: () => Promise<BackendHealthStatus>;
  startCheckoutOrder: (slug: string) => Promise<CreateOrderSuccess | ApiErrorResult>;
  verifyCheckoutPayment: (payload: {
    orderId: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) => Promise<VerifyPaymentSuccess | ApiErrorResult>;
  cancelCheckoutOrder: (orderId: string, reason?: string) => Promise<boolean>;
  reconcileCheckoutOrder: (orderId: string) => Promise<string | null>;
  loadEntitledBookPages: (slug: string, signal?: AbortSignal) => Promise<ReaderPagesSuccess | ApiErrorResult>;
  getProtectedDownloadUrl: (slug: string, signal?: AbortSignal) => Promise<DownloadUrlSuccess | ApiErrorResult>;
  loadAdminOverview: (signal?: AbortSignal) => Promise<AdminOverviewSuccess | ApiErrorResult>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function deriveDisplayName(user: User | null, profile: UserProfileRecord | null): string {
  if (profile?.displayName) return profile.displayName;
  const metaName =
    (user?.user_metadata?.full_name as string | undefined) ||
    (user?.user_metadata?.name as string | undefined);
  if (metaName?.trim()) return metaName.trim();
  if (user?.email) return user.email.split('@')[0];
  return 'Reader';
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const supabase = useMemo(() => getSupabaseClient(), []);
  const supabaseConfigured = isSupabaseConfigured();
  const supabaseConfigError = getSupabaseConfigError();

  const [authReady, setAuthReady] = useState<boolean>(!supabase);
  const [isLoadingAccount, setIsLoadingAccount] = useState<boolean>(false);
  const [session, setSession] = useState<Session | null>(null);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);

  const [catalogue, setCatalogue] = useState<BookItem[]>(BOOKS_CATALOGUE);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [entitlements, setEntitlements] = useState<Record<string, EntitlementRecord>>({});
  const [wishlistSlugs, setWishlistSlugs] = useState<string[]>([]);
  const [progressByBook, setProgressByBook] = useState<
    Record<string, { lastPage: number; totalPages: number; updatedAtIso: string }>
  >({});
  const [bookmarksByBook, setBookmarksByBook] = useState<Record<string, number[]>>({});

  const [backendHealth, setBackendHealth] = useState<BackendHealthStatus>({
    ok: false,
    supabaseConfigured: false,
    razorpayConfigured: false,
    webhookConfigured: false,
    razorpayMode: 'unconfigured',
  });
  const [isProcessingCheckout, setIsProcessingCheckout] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const toastIdRef = useRef(0);
  const authEpochRef = useRef(0);
  const activeUserIdRef = useRef<string | null>(null);
  const fetchAbortRef = useRef<AbortController | null>(null);

  const showToast = useCallback(
    (msg: string, action?: { actionLabel: string; onAction: () => void }) => {
      toastIdRef.current += 1;
      setToast({
        id: toastIdRef.current,
        message: msg,
        actionLabel: action?.actionLabel,
        onAction: action?.onAction,
      });
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, 3600);
    },
    [],
  );

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const clearAccountState = useCallback(() => {
    fetchAbortRef.current?.abort();
    fetchAbortRef.current = null;
    activeUserIdRef.current = null;
    setSession(null);
    setAuthUser(null);
    setProfile(null);
    setOrders([]);
    setEntitlements({});
    setWishlistSlugs([]);
    setProgressByBook({});
    setBookmarksByBook({});
    setIsLoadingAccount(false);
  }, []);

  const loadSnapshotForUser = useCallback(
    async (nextSession: Session) => {
      if (!supabase) return;
      const userId = nextSession.user.id;
      const epoch = ++authEpochRef.current;

      fetchAbortRef.current?.abort();
      fetchAbortRef.current = new AbortController();

      // Clear previous user state immediately when user UUID changes so zero stale flash occurs.
      if (activeUserIdRef.current !== userId) {
        setProfile(null);
        setOrders([]);
        setEntitlements({});
        setWishlistSlugs([]);
        setProgressByBook({});
        setBookmarksByBook({});
      }

      activeUserIdRef.current = userId;
      setSession(nextSession);
      setAuthUser(nextSession.user);
      setIsLoadingAccount(true);

      try {
        const snapshot = await fetchUserAccountSnapshot(supabase, userId);
        if (authEpochRef.current !== epoch || activeUserIdRef.current !== userId) {
          return;
        }
        setProfile(snapshot.profile);
        setOrders(snapshot.orders);
        setEntitlements(snapshot.entitlements);
        setWishlistSlugs(snapshot.wishlistSlugs);
        setProgressByBook(snapshot.progressByBook);
        setBookmarksByBook(snapshot.bookmarksByBook);
      } catch (err) {
        if (authEpochRef.current !== epoch) return;
        console.error('[store] failed hydrating user snapshot', err);
      } finally {
        if (authEpochRef.current === epoch) {
          setIsLoadingAccount(false);
          setAuthReady(true);
        }
      }
    },
    [supabase],
  );

  // Purge any legacy client-side demo storage on boot so old cached ownership/progress never lingers.
  useEffect(() => {
    try {
      for (const key of LEGACY_LOCAL_STATE_KEYS) {
        window.localStorage.removeItem(key);
        window.sessionStorage.removeItem(key);
      }
    } catch {
      // Ignore storage access errors in private browsing environments.
    }
  }, []);

  const refreshBackendHealth = useCallback(async (): Promise<BackendHealthStatus> => {
    const health = await fetchBackendHealth();
    setBackendHealth(health);
    return health;
  }, []);

  // Load public books catalogue & health status cleanly.
  useEffect(() => {
    let active = true;
    const ac = new AbortController();
    fetchBackendHealth(ac.signal).then((health) => {
      if (active) setBackendHealth(health);
    });

    if (supabase) {
      fetchPublicBooks(supabase)
        .then((rows) => {
          if (active && rows && rows.length > 0) {
            setCatalogue(rows);
          }
        })
        .catch(() => {
          // Retain built-in public catalogue metadata for promotional browse views if DB unreachable.
        });
    }

    return () => {
      active = false;
      ac.abort();
    };
  }, [supabase]);

  // Synchronize Supabase session, auth state changes, token refreshes, and cross-tab logouts.
  useEffect(() => {
    if (!supabase) {
      clearAccountState();
      setAuthReady(true);
      return;
    }

    let mounted = true;

    const initSession = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!mounted) return;
        if (data.session) {
          const userCheck = await supabase.auth.getUser(data.session.access_token);
          if (!mounted) return;
          if (userCheck.error || !userCheck.data.user) {
            clearAccountState();
            setAuthReady(true);
            return;
          }
          await loadSnapshotForUser({
            ...data.session,
            user: userCheck.data.user,
          });
        } else {
          clearAccountState();
          setAuthReady(true);
        }
      } catch {
        if (mounted) {
          clearAccountState();
          setAuthReady(true);
        }
      }
    };

    void initSession();

    const { data: sub } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT' || !nextSession) {
        authEpochRef.current += 1;
        clearAccountState();
        setAuthReady(true);
        return;
      }

      if (
        event === 'SIGNED_IN' ||
        event === 'TOKEN_REFRESHED' ||
        event === 'USER_UPDATED' ||
        event === 'PASSWORD_RECOVERY' ||
        event === 'INITIAL_SESSION'
      ) {
        if (nextSession.user.id !== activeUserIdRef.current || event !== 'TOKEN_REFRESHED') {
          void loadSnapshotForUser(nextSession);
        } else {
          setSession(nextSession);
          setAuthUser(nextSession.user);
        }
      }
    });

    const onStorageSync = (e: StorageEvent) => {
      if (!e.key || !e.key.includes('auth-token')) return;
      if (!e.newValue) {
        authEpochRef.current += 1;
        clearAccountState();
      } else {
        supabase.auth.getSession().then(({ data }) => {
          if (data.session && mounted) {
            void loadSnapshotForUser(data.session);
          }
        });
      }
    };
    window.addEventListener('storage', onStorageSync);

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
      window.removeEventListener('storage', onStorageSync);
      fetchAbortRef.current?.abort();
    };
  }, [supabase, clearAccountState, loadSnapshotForUser]);

  const getBookBySlug = useCallback(
    (slug: string | undefined): BookItem | undefined => {
      if (!slug) return undefined;
      return catalogue.find((b) => b.slug === slug) ?? getStaticBookBySlug(slug);
    },
    [catalogue],
  );

  const resolveBookId = useCallback(
    async (slug: string): Promise<string | null> => {
      const fromCat = getBookBySlug(slug)?.id;
      if (fromCat) return fromCat;
      if (!supabase) return null;
      const { data } = await supabase
        .from('books')
        .select('id')
        .eq('slug', slug)
        .maybeSingle();
      return (data?.id as string | undefined) ?? null;
    },
    [getBookBySlug, supabase],
  );

  const getFreshAccessToken = useCallback(async (): Promise<string | null> => {
    if (!supabase) return null;
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? session?.access_token ?? null;
  }, [supabase, session?.access_token]);

  const refreshAccountSnapshot = useCallback(async () => {
    if (!supabase || !session?.user) return;
    await loadSnapshotForUser(session);
  }, [supabase, session, loadSnapshotForUser]);

  const signInWithGoogle = useCallback(
    async (returnTo?: string): Promise<{ error?: string }> => {
      if (!supabase) {
        return { error: supabaseConfigError || 'Supabase authentication is not configured yet.' };
      }
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: buildOAuthCallbackUrl(returnTo),
          queryParams: {
            prompt: 'select_account',
          },
        },
      });
      if (error) {
        return { error: error.message };
      }
      return {};
    },
    [supabase, supabaseConfigError],
  );

  const signInWithPassword = useCallback(
    async (email: string, password: string): Promise<{ error?: string }> => {
      if (!supabase) {
        return { error: supabaseConfigError || 'Supabase authentication is not configured yet.' };
      }
      const cleanEmail = email.trim().toLowerCase();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error) {
        return { error: error.message };
      }
      if (data.session) {
        await loadSnapshotForUser(data.session);
      }
      return {};
    },
    [supabase, supabaseConfigError, loadSnapshotForUser],
  );

  const signUpWithEmail = useCallback(
    async (params: {
      email: string;
      password: string;
      displayName: string;
      returnTo?: string;
    }): Promise<{ error?: string; needsEmailVerification?: boolean }> => {
      if (!supabase) {
        return { error: supabaseConfigError || 'Supabase authentication is not configured yet.' };
      }
      const cleanEmail = params.email.trim().toLowerCase();
      const cleanName = params.displayName.trim();
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: params.password,
        options: {
          emailRedirectTo: buildOAuthCallbackUrl(params.returnTo),
          data: {
            full_name: cleanName || cleanEmail.split('@')[0],
          },
        },
      });
      if (error) {
        return { error: error.message };
      }
      if (data.session) {
        await loadSnapshotForUser(data.session);
        return { needsEmailVerification: false };
      }
      return { needsEmailVerification: true };
    },
    [supabase, supabaseConfigError, loadSnapshotForUser],
  );

  const requestPasswordReset = useCallback(
    async (email: string): Promise<{ error?: string }> => {
      if (!supabase) {
        return { error: supabaseConfigError || 'Supabase authentication is not configured yet.' };
      }
      const cleanEmail = email.trim().toLowerCase();
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: buildPasswordResetRedirectUrl(),
      });
      if (error) {
        return { error: error.message };
      }
      return {};
    },
    [supabase, supabaseConfigError],
  );

  const updatePassword = useCallback(
    async (newPassword: string): Promise<{ error?: string }> => {
      if (!supabase) {
        return { error: supabaseConfigError || 'Supabase authentication is not configured yet.' };
      }
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        return { error: error.message };
      }
      showToast('Password updated cleanly');
      return {};
    },
    [supabase, supabaseConfigError, showToast],
  );

  const completeAuthCallback = useCallback(
    async (
      search: string,
      hash: string,
    ): Promise<{ returnTo: string; isRecovery: boolean; error?: string }> => {
      const searchParams = new URLSearchParams(search);
      const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
      const rawNext = searchParams.get('next') || searchParams.get('returnTo');
      const returnTo = sanitizeReturnTo(rawNext, '/my-books');
      const isRecovery =
        returnTo === '/auth/reset-password' ||
        searchParams.get('type') === 'recovery' ||
        hashParams.get('type') === 'recovery';

      const oauthErr =
        searchParams.get('error_description') ||
        searchParams.get('error') ||
        hashParams.get('error_description') ||
        hashParams.get('error');
      if (oauthErr) {
        const lower = oauthErr.toLowerCase();
        return {
          returnTo,
          isRecovery,
          error:
            lower.includes('access_denied') || lower.includes('denied')
              ? 'Google sign-in consent was cancelled. No account session was created.'
              : oauthErr,
        };
      }

      if (!supabase) {
        return {
          returnTo,
          isRecovery,
          error: supabaseConfigError || 'Supabase authentication is not configured yet.',
        };
      }

      const code = searchParams.get('code');
      const tokenHash = searchParams.get('token_hash');
      const otpType = searchParams.get('type') as
        | 'signup'
        | 'recovery'
        | 'email'
        | 'invite'
        | 'email_change'
        | null;

      if (code) {
        const { data, error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          return { returnTo, isRecovery, error: error.message };
        }
        if (data.session) {
          await loadSnapshotForUser(data.session);
        }
        return { returnTo, isRecovery };
      }

      if (tokenHash && otpType) {
        const { data, error } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: otpType,
        });
        if (error) {
          return { returnTo, isRecovery, error: error.message };
        }
        if (data.session) {
          await loadSnapshotForUser(data.session);
        }
        return { returnTo, isRecovery };
      }

      const { data } = await supabase.auth.getSession();
      if (data.session) {
        await loadSnapshotForUser(data.session);
        return { returnTo, isRecovery };
      }

      return {
        returnTo,
        isRecovery,
        error: 'Authorization callback did not return a valid session.',
      };
    },
    [supabase, supabaseConfigError, loadSnapshotForUser],
  );

  const signOut = useCallback(async () => {
    authEpochRef.current += 1;
    clearAccountState();
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    showToast('Signed out cleanly');
  }, [supabase, clearAccountState, showToast]);

  const ownedSlugs = useMemo(
    () =>
      Object.values(entitlements)
        .filter((e) => e.status === 'active' && !e.revokedAtIso)
        .map((e) => e.bookSlug),
    [entitlements],
  );

  const isBookOwned = useCallback(
    (slug: string): boolean => {
      if (!authUser) return false;
      const ent = entitlements[slug];
      return Boolean(ent && ent.status === 'active' && !ent.revokedAtIso);
    },
    [authUser, entitlements],
  );

  const isWishlisted = useCallback(
    (slug: string): boolean => {
      if (!authUser) return false;
      return wishlistSlugs.includes(slug);
    },
    [authUser, wishlistSlugs],
  );

  const toggleWishlist = useCallback(
    async (slug: string) => {
      if (!supabase || !authUser) {
        showToast('Sign in to save books to your wishlist');
        return;
      }
      const book = getBookBySlug(slug);
      const bookId = await resolveBookId(slug);
      if (!bookId) {
        showToast('Book record unavailable in database yet.');
        return;
      }

      const currentlySaved = wishlistSlugs.includes(slug);
      if (currentlySaved) {
        setWishlistSlugs((prev) => prev.filter((s) => s !== slug));
        const { error } = await supabase
          .from('wishlists')
          .delete()
          .eq('user_id', authUser.id)
          .eq('book_id', bookId);
        if (error) {
          setWishlistSlugs((prev) => (prev.includes(slug) ? prev : [slug, ...prev]));
          showToast('Unable to remove from wishlist right now.');
          return;
        }
        showToast(`Removed "${book?.title ?? slug}" from wishlist`);
      } else {
        setWishlistSlugs((prev) => [slug, ...prev.filter((s) => s !== slug)]);
        const { error } = await supabase.from('wishlists').insert({
          user_id: authUser.id,
          book_id: bookId,
        });
        if (error) {
          setWishlistSlugs((prev) => prev.filter((s) => s !== slug));
          showToast('Unable to save to wishlist right now.');
          return;
        }
        showToast(`Saved "${book?.title ?? slug}" to wishlist`);
      }
    },
    [supabase, authUser, getBookBySlug, resolveBookId, wishlistSlugs, showToast],
  );

  const getReadingProgress = useCallback(
    (slug: string): BookReadingProgress => {
      if (!authUser) {
        return { lastPage: 1, bookmarks: [], updatedAtIso: '' };
      }
      const prog = progressByBook[slug];
      const marks = bookmarksByBook[slug] ?? [];
      return {
        lastPage: prog?.lastPage ?? 1,
        bookmarks: marks,
        updatedAtIso: prog?.updatedAtIso ?? '',
      };
    },
    [authUser, progressByBook, bookmarksByBook],
  );

  const setLastReadPage = useCallback(
    async (slug: string, page: number) => {
      if (!supabase || !authUser || !isBookOwned(slug)) return;
      const book = getBookBySlug(slug);
      const totalPages = book?.totalPages || 10;
      const safePage = Math.max(1, Math.min(totalPages, page));
      const nowIso = new Date().toISOString();

      setProgressByBook((prev) => ({
        ...prev,
        [slug]: { lastPage: safePage, totalPages, updatedAtIso: nowIso },
      }));

      const bookId = await resolveBookId(slug);
      if (!bookId) return;

      const { error } = await supabase.from('reading_progress').upsert(
        {
          user_id: authUser.id,
          book_id: bookId,
          last_page: safePage,
          completed_at: safePage >= totalPages ? nowIso : null,
        },
        { onConflict: 'user_id,book_id' },
      );

      if (error) {
        console.error('[store] failed updating reading_progress', error.message);
      }
    },
    [supabase, authUser, isBookOwned, getBookBySlug, resolveBookId],
  );

  const resetReadingProgress = useCallback(
    async (slug: string) => {
      await setLastReadPage(slug, 1);
    },
    [setLastReadPage],
  );

  const isPageBookmarked = useCallback(
    (slug: string, page: number): boolean => {
      if (!authUser) return false;
      return (bookmarksByBook[slug] ?? []).includes(page);
    },
    [authUser, bookmarksByBook],
  );

  const togglePageBookmark = useCallback(
    async (slug: string, page: number) => {
      if (!supabase || !authUser || !isBookOwned(slug)) {
        showToast('Purchase this edition to save personal page bookmarks.');
        return;
      }

      const bookId = await resolveBookId(slug);
      if (!bookId) return;

      const currentMarks = bookmarksByBook[slug] ?? [];
      const exists = currentMarks.includes(page);

      if (exists) {
        setBookmarksByBook((prev) => ({
          ...prev,
          [slug]: (prev[slug] ?? []).filter((p) => p !== page),
        }));
        const { error } = await supabase
          .from('bookmarks')
          .delete()
          .eq('user_id', authUser.id)
          .eq('book_id', bookId)
          .eq('page_number', page);
        if (error) {
          setBookmarksByBook((prev) => ({
            ...prev,
            [slug]: Array.from(new Set([...(prev[slug] ?? []), page])).sort((a, b) => a - b),
          }));
          showToast('Could not remove bookmark.');
          return;
        }
        showToast(`Removed bookmark on page ${page}`);
      } else {
        setBookmarksByBook((prev) => ({
          ...prev,
          [slug]: Array.from(new Set([...(prev[slug] ?? []), page])).sort((a, b) => a - b),
        }));
        const { error } = await supabase.from('bookmarks').insert({
          user_id: authUser.id,
          book_id: bookId,
          page_number: page,
        });
        if (error) {
          setBookmarksByBook((prev) => ({
            ...prev,
            [slug]: (prev[slug] ?? []).filter((p) => p !== page),
          }));
          showToast('Could not save bookmark.');
          return;
        }
        showToast(`Bookmarked page ${page}`);
      }
    },
    [supabase, authUser, isBookOwned, resolveBookId, bookmarksByBook, showToast],
  );

  const getOrderById = useCallback(
    (id: string | undefined): OrderRecord | undefined => {
      if (!id || !authUser) return undefined;
      return orders.find((o) => o.id === id);
    },
    [authUser, orders],
  );

  const getActivePendingOrderForBook = useCallback(
    (slug: string): OrderRecord | undefined => {
      if (!authUser) return undefined;
      return orders.find((o) => o.bookSlug === slug && o.status === 'pending');
    },
    [authUser, orders],
  );

  const startCheckoutOrder = useCallback(
    async (slug: string): Promise<CreateOrderSuccess | ApiErrorResult> => {
      const token = await getFreshAccessToken();
      if (!token) {
        return {
          ok: false,
          status: 401,
          code: 'UNAUTHORIZED',
          message: 'Please sign in before continuing to checkout.',
        };
      }
      setIsProcessingCheckout(true);
      try {
        const res = await apiCreateOrder(token, slug);
        if (res.ok) {
          await refreshAccountSnapshot();
        }
        return res;
      } finally {
        setIsProcessingCheckout(false);
      }
    },
    [getFreshAccessToken, refreshAccountSnapshot],
  );

  const verifyCheckoutPayment = useCallback(
    async (payload: {
      orderId: string;
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    }): Promise<VerifyPaymentSuccess | ApiErrorResult> => {
      const token = await getFreshAccessToken();
      if (!token) {
        return {
          ok: false,
          status: 401,
          code: 'UNAUTHORIZED',
          message: 'Session expired. Sign in again to verify payment.',
        };
      }
      setIsProcessingCheckout(true);
      try {
        const res = await apiVerifyPayment(token, payload);
        await refreshAccountSnapshot();
        return res;
      } finally {
        setIsProcessingCheckout(false);
      }
    },
    [getFreshAccessToken, refreshAccountSnapshot],
  );

  const cancelCheckoutOrder = useCallback(
    async (orderId: string, reason?: string): Promise<boolean> => {
      const token = await getFreshAccessToken();
      if (!token) return false;
      const res = await apiCancelOrder(token, orderId, reason);
      await refreshAccountSnapshot();
      return res.ok;
    },
    [getFreshAccessToken, refreshAccountSnapshot],
  );

  const reconcileCheckoutOrder = useCallback(
    async (orderId: string): Promise<string | null> => {
      const token = await getFreshAccessToken();
      if (!token) return null;
      const res = await apiReconcileOrder(token, orderId);
      await refreshAccountSnapshot();
      if (res.ok) {
        showToast(
          res.status === 'paid'
            ? 'Payment confirmed and unlocked'
            : `Order status: ${res.status}`,
        );
        return res.status;
      }
      showToast(res.message);
      return null;
    },
    [getFreshAccessToken, refreshAccountSnapshot, showToast],
  );

  const loadEntitledBookPages = useCallback(
    async (slug: string, signal?: AbortSignal): Promise<ReaderPagesSuccess | ApiErrorResult> => {
      const token = await getFreshAccessToken();
      if (!token) {
        return {
          ok: false,
          status: 401,
          code: 'UNAUTHORIZED',
          message: 'Sign in required to read full story pages.',
        };
      }
      return apiFetchReaderPages(token, slug, signal);
    },
    [getFreshAccessToken],
  );

  const getProtectedDownloadUrl = useCallback(
    async (slug: string, signal?: AbortSignal): Promise<DownloadUrlSuccess | ApiErrorResult> => {
      const token = await getFreshAccessToken();
      if (!token) {
        return {
          ok: false,
          status: 401,
          code: 'UNAUTHORIZED',
          message: 'Sign in required to download your purchased eBook.',
        };
      }
      return apiFetchDownloadUrl(token, slug, signal);
    },
    [getFreshAccessToken],
  );

  const loadAdminOverview = useCallback(
    async (signal?: AbortSignal): Promise<AdminOverviewSuccess | ApiErrorResult> => {
      const token = await getFreshAccessToken();
      if (!token) {
        return {
          ok: false,
          status: 401,
          code: 'UNAUTHORIZED',
          message: 'Admin sign in required.',
        };
      }
      return apiFetchAdminOverview(token, signal);
    },
    [getFreshAccessToken],
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      authReady,
      isLoadingAccount,
      isSignedIn: Boolean(authUser),
      userId: authUser?.id ?? null,
      readerName: deriveDisplayName(authUser, profile),
      readerEmail: authUser?.email ?? null,
      readerAvatarUrl:
        profile?.avatarUrl ?? (authUser?.user_metadata?.avatar_url as string | undefined) ?? null,
      accountRole: profile?.role ?? 'reader',
      supabaseConfigured,
      supabaseConfigError,
      backendHealth,
      catalogue,
      getBookBySlug,
      ownedSlugs,
      wishlistSlugs,
      orders,
      entitlements,
      toast,
      isProcessingCheckout,
      showToast,
      dismissToast,
      signInWithGoogle,
      signInWithPassword,
      signUpWithEmail,
      requestPasswordReset,
      updatePassword,
      completeAuthCallback,
      signOut,
      isBookOwned,
      isWishlisted,
      toggleWishlist,
      getReadingProgress,
      setLastReadPage,
      resetReadingProgress,
      togglePageBookmark,
      isPageBookmarked,
      getOrderById,
      getActivePendingOrderForBook,
      refreshAccountSnapshot,
      refreshBackendHealth,
      startCheckoutOrder,
      verifyCheckoutPayment,
      cancelCheckoutOrder,
      reconcileCheckoutOrder,
      loadEntitledBookPages,
      getProtectedDownloadUrl,
      loadAdminOverview,
    }),
    [
      authReady,
      isLoadingAccount,
      authUser,
      profile,
      supabaseConfigured,
      supabaseConfigError,
      backendHealth,
      catalogue,
      getBookBySlug,
      ownedSlugs,
      wishlistSlugs,
      orders,
      entitlements,
      toast,
      isProcessingCheckout,
      showToast,
      dismissToast,
      signInWithGoogle,
      signInWithPassword,
      signUpWithEmail,
      requestPasswordReset,
      updatePassword,
      completeAuthCallback,
      signOut,
      isBookOwned,
      isWishlisted,
      toggleWishlist,
      getReadingProgress,
      setLastReadPage,
      resetReadingProgress,
      togglePageBookmark,
      isPageBookmarked,
      getOrderById,
      getActivePendingOrderForBook,
      refreshAccountSnapshot,
      refreshBackendHealth,
      startCheckoutOrder,
      verifyCheckoutPayment,
      cancelCheckoutOrder,
      reconcileCheckoutOrder,
      loadEntitledBookPages,
      getProtectedDownloadUrl,
      loadAdminOverview,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return ctx;
}
