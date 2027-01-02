import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyActionCode,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  getRedirectResult,
  onIdTokenChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  updatePassword as firebaseUpdatePassword,
  updateProfile,
  verifyPasswordResetCode,
  type User,
} from 'firebase/auth';
import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import { BOOKS_CATALOGUE, type BookItem, getBookBySlug as getStaticBookBySlug } from '../data/books';
import {
  getFirebaseConfigError,
  getFirebaseServices,
  isFirebaseConfigured,
} from '../lib/firebaseClient';
import { buildActionContinueUrl, sanitizeReturnTo } from '../lib/authRedirect';
import { clearReaderImageCache } from '../utils/readerPreloader';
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
  apiAddBookToLibrary,
  apiAdminUpdateUser,
  apiAdminUpsertBook,
  apiAdminUpsertChapter,
  apiCancelOrder,
  apiCreateOrder,
  apiDeleteAccount,
  apiFetchAdminOverview,
  apiFetchDownloadUrl,
  apiFetchReaderPages,
  apiReconcileOrder,
  apiSaveReaderProgress,
  apiSyncSession,
  apiToggleReaderBookmark,
  apiVerifyPayment,
  ensureUserProfileDoc,
  fetchBackendHealth,
  fetchPublicBooks,
  fetchUserAccountSnapshot,
  isStaffClientRole,
} from '../lib/backendApi';
import {
  DEFAULT_STOREFRONT_CONTENT,
  type SiteContentData,
  fetchStoreSiteContent,
  trackStoreAnalytics,
} from '../lib/adminApi';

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
  emailVerified: boolean;
  accountRole: AccountRole;
  isStaff: boolean;
  siteContent: SiteContentData;
  refreshSiteContent: () => Promise<void>;
  withAdminAuth: <T extends { ok: true }>(
    fn: (token: string) => Promise<T | ApiErrorResult>,
  ) => Promise<T | ApiErrorResult>;
  firebaseConfigured: boolean;
  firebaseConfigError: string | null;
  backendHealth: BackendHealthStatus;
  catalogue: BookItem[];
  getBookBySlug: (slug: string | undefined) => BookItem | undefined;
  freeLaunchMode: boolean;
  requireRegistrationForFullRead: boolean;
  freeAccessEndingNotice: string | null;
  ownedSlugs: string[];
  librarySlugs: string[];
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
  signInWithGoogle: (returnTo?: string) => Promise<{ error?: string; redirected?: boolean }>;
  signInWithPassword: (email: string, password: string) => Promise<{ error?: string }>;
  signUpWithEmail: (params: {
    email: string;
    password: string;
    displayName: string;
    returnTo?: string;
  }) => Promise<{ error?: string; verificationSent?: boolean }>;
  resendVerificationEmail: () => Promise<{ error?: string }>;
  refreshEmailVerification: () => Promise<boolean>;
  requestPasswordReset: (email: string) => Promise<{ error?: string }>;
  confirmOobPasswordReset: (oobCode: string, newPassword: string) => Promise<{ error?: string }>;
  verifyOobEmailCode: (oobCode: string) => Promise<{ error?: string }>;
  updateSignedInPassword: (newPassword: string) => Promise<{ error?: string }>;
  completeRedirectIfPresent: () => Promise<{ returnTo?: string; error?: string }>;
  deleteAccount: () => Promise<{ error?: string; requiresRecentLogin?: boolean }>;
  signOut: () => Promise<void>;
  isBookOwned: (slug: string) => boolean;
  isBookFreeToRead: (book: BookItem | undefined) => boolean;
  isBookInLibrary: (slug: string) => boolean;
  canReadBookNow: (book: BookItem | undefined) => boolean;
  addBookToMyBooks: (slug: string) => Promise<boolean>;
  isWishlisted: (slug: string) => boolean;
  toggleWishlist: (slug: string) => Promise<void>;
  getReadingProgress: (slug: string) => BookReadingProgress;
  setLastReadPage: (slug: string, page: number, addReadingSeconds?: number) => Promise<void>;
  resetReadingProgress: (slug: string) => Promise<void>;
  togglePageBookmark: (slug: string, page: number) => Promise<void>;
  isPageBookmarked: (slug: string, page: number) => boolean;
  getOrderById: (id: string | undefined) => OrderRecord | undefined;
  getActivePendingOrderForBook: (slug: string) => OrderRecord | undefined;
  refreshAccountSnapshot: () => Promise<void>;
  refreshCatalogue: () => Promise<void>;
  refreshBackendHealth: () => Promise<BackendHealthStatus>;
  startCheckoutOrder: (slug: string, couponCode?: string) => Promise<CreateOrderSuccess | ApiErrorResult>;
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
  upsertAdminBook: (payload: Record<string, unknown>) => Promise<{ ok: true } | ApiErrorResult>;
  upsertAdminChapter: (payload: Record<string, unknown>) => Promise<{ ok: true } | ApiErrorResult>;
  updateAdminUser: (payload: {
    targetUid: string;
    role?: AccountRole;
    disabled?: boolean;
  }) => Promise<{ ok: true } | ApiErrorResult>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function deriveDisplayName(user: User | null, profile: UserProfileRecord | null): string {
  if (profile?.displayName) return profile.displayName;
  if (user?.displayName?.trim()) return user.displayName.trim();
  if (user?.email) return user.email.split('@')[0];
  return 'Reader';
}

function formatFirebaseAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String(err.code) : '';
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in popup was closed before finishing.';
    case 'auth/unauthorized-domain':
      return 'This domain is not yet listed in Firebase Authentication Authorized Domains.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email address or password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Please choose a stronger password (minimum 8 characters).';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/requires-recent-login':
      return 'Please sign out and sign back in recently before completing this security action.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const firebase = useMemo(() => getFirebaseServices(), []);
  const firebaseConfigured = isFirebaseConfigured();
  const firebaseConfigError = getFirebaseConfigError();

  const [authReady, setAuthReady] = useState<boolean>(!firebase);
  const [isLoadingAccount, setIsLoadingAccount] = useState<boolean>(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);

  const [catalogue, setCatalogue] = useState<BookItem[]>(BOOKS_CATALOGUE);
  const [siteContent, setSiteContent] = useState<SiteContentData>(DEFAULT_STOREFRONT_CONTENT);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [entitlements, setEntitlements] = useState<Record<string, EntitlementRecord>>({});
  const [librarySlugs, setLibrarySlugs] = useState<string[]>([]);
  const [wishlistSlugs, setWishlistSlugs] = useState<string[]>([]);
  const [progressByBook, setProgressByBook] = useState<
    Record<
      string,
      {
        lastPage: number;
        totalPages: number;
        updatedAtIso: string;
        maxPageReached?: number;
        readingSeconds?: number;
      }
    >
  >({});
  const [bookmarksByBook, setBookmarksByBook] = useState<Record<string, number[]>>({});

  const [backendHealth, setBackendHealth] = useState<BackendHealthStatus>({
    ok: false,
    provider: 'firebase',
    firebaseConfigured: false,
    razorpayConfigured: false,
    webhookConfigured: false,
    razorpayMode: 'unconfigured',
  });
  const [isProcessingCheckout, setIsProcessingCheckout] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const toastIdRef = useRef(0);
  const authEpochRef = useRef(0);
  const activeUidRef = useRef<string | null>(null);
  const suppressAutoSyncRef = useRef(false);
  const inFlightSnapshotRef = useRef<{ uid: string; promise: Promise<void> } | null>(null);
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

  const clearSensitiveClientCaches = useCallback(() => {
    try {
      const clearMatching = (storage: Storage) => {
        const toRemove: string[] = [];
        for (let i = 0; i < storage.length; i += 1) {
          const k = storage.key(i);
          if (k && (k.startsWith('chitrayan.admin.') || k.startsWith('chitrayan.ev.'))) {
            toRemove.push(k);
          }
        }
        for (const k of toRemove) storage.removeItem(k);
      };
      clearMatching(window.sessionStorage);
      clearMatching(window.localStorage);
    } catch {
      // Ignore storage restrictions.
    }
  }, []);

  const clearAccountState = useCallback(() => {
    fetchAbortRef.current?.abort();
    fetchAbortRef.current = null;
    activeUidRef.current = null;
    inFlightSnapshotRef.current = null;
    clearReaderImageCache();
    clearSensitiveClientCaches();
    setAuthUser(null);
    setProfile(null);
    setOrders([]);
    setEntitlements({});
    setLibrarySlugs([]);
    setWishlistSlugs([]);
    setProgressByBook({});
    setBookmarksByBook({});
    setIsLoadingAccount(false);
  }, [clearSensitiveClientCaches]);

  const loadSnapshotForUser = useCallback(
    async (user: User, syncServer = true, forceReload = false) => {
      if (!firebase) return;
      const uid = user.uid;

      if (!forceReload && inFlightSnapshotRef.current?.uid === uid) {
        await inFlightSnapshotRef.current.promise;
        return;
      }

      const epoch = ++authEpochRef.current;

      fetchAbortRef.current?.abort();
      fetchAbortRef.current = new AbortController();

      // Clear previous account data synchronously on UID change to avoid flashing stale books or admin cache.
      if (activeUidRef.current !== uid) {
        clearSensitiveClientCaches();
        setProfile(null);
        setOrders([]);
        setEntitlements({});
        setLibrarySlugs([]);
        setWishlistSlugs([]);
        setProgressByBook({});
        setBookmarksByBook({});
      }

      activeUidRef.current = uid;
      setAuthUser(user);
      setIsLoadingAccount(true);

      const work = (async () => {
        try {
          await ensureUserProfileDoc(firebase.db, user).catch(() => {});
          let serverLibrarySlugs: string[] = [];
          if (syncServer) {
            const token = await user.getIdToken().catch(() => null);
            if (token) {
              const syncRes = await apiSyncSession(token).catch(() => ({
                ok: false,
                isNewUser: false,
                librarySlugs: [] as string[],
              }));
              if (syncRes.ok) {
                if (Array.isArray(syncRes.librarySlugs)) {
                  serverLibrarySlugs = syncRes.librarySlugs;
                }
                if (syncRes.isNewUser) {
                  trackStoreAnalytics('guest_registration', 'global');
                }
              }
            }
          }
          const snapshot = await fetchUserAccountSnapshot(firebase.db, user);
          if (authEpochRef.current !== epoch || activeUidRef.current !== uid) {
            return;
          }
          if (snapshot.profile?.disabled) {
            clearAccountState();
            await firebaseSignOut(firebase.auth).catch(() => {});
            showToast('Your account has been disabled.');
            return;
          }
          const mergedLibrarySlugs = Array.from(
            new Set([...(snapshot.librarySlugs ?? []), ...serverLibrarySlugs]),
          );
          setProfile(snapshot.profile);
          setOrders(snapshot.orders);
          setEntitlements(snapshot.entitlements);
          setLibrarySlugs(mergedLibrarySlugs);
          setWishlistSlugs(snapshot.wishlistSlugs);
          setProgressByBook(snapshot.progressByBook);
          setBookmarksByBook(snapshot.bookmarksByBook);
        } catch (err) {
          if (authEpochRef.current !== epoch) return;
          console.error('[store] failed loading Firebase user snapshot', err);
        } finally {
          if (inFlightSnapshotRef.current?.uid === uid) {
            inFlightSnapshotRef.current = null;
          }
          if (authEpochRef.current === epoch) {
            setIsLoadingAccount(false);
            setAuthReady(true);
          }
        }
      })();

      inFlightSnapshotRef.current = { uid, promise: work };
      await work;
    },
    [firebase, clearAccountState, showToast],
  );

  // Purge any legacy client-side demo storage on boot.
  useEffect(() => {
    try {
      for (const key of LEGACY_LOCAL_STATE_KEYS) {
        window.localStorage.removeItem(key);
        window.sessionStorage.removeItem(key);
      }
    } catch {
      // Ignore storage access errors.
    }
  }, []);

  const refreshBackendHealth = useCallback(async (): Promise<BackendHealthStatus> => {
    const health = await fetchBackendHealth();
    setBackendHealth(health);
    return health;
  }, []);

  const refreshCatalogue = useCallback(async () => {
    if (!firebase) return;
    try {
      const rows = await fetchPublicBooks(firebase.db);
      if (rows && rows.length > 0) {
        setCatalogue(rows);
      }
    } catch {
      // Fallback retains public non-protected catalogue display only.
    }
  }, [firebase]);

  useEffect(() => {
    const ac = new AbortController();
    void fetchBackendHealth(ac.signal).then((h) => {
      if (!ac.signal.aborted) setBackendHealth(h);
    });
    void refreshCatalogue();
    return () => ac.abort();
  }, [refreshCatalogue]);

  // Listen to Firebase ID token lifecycle (login, logout, expiry/revocation, token refresh).
  useEffect(() => {
    if (!firebase) {
      clearAccountState();
      setAuthReady(true);
      return;
    }

    let mounted = true;
    const unsubscribe = onIdTokenChanged(firebase.auth, (user) => {
      if (!mounted) return;
      if (!user) {
        authEpochRef.current += 1;
        clearAccountState();
        setAuthReady(true);
        return;
      }

      if (suppressAutoSyncRef.current) {
        setAuthUser(user);
        return;
      }

      if (user.uid !== activeUidRef.current) {
        void loadSnapshotForUser(user, true);
      } else {
        setAuthUser(user);
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
      fetchAbortRef.current?.abort();
    };
  }, [firebase, clearAccountState, loadSnapshotForUser]);

  const refreshSiteContent = useCallback(async () => {
    const content = await fetchStoreSiteContent();
    setSiteContent(content);
  }, []);

  useEffect(() => {
    void refreshSiteContent();
  }, [refreshSiteContent]);

  const getBookBySlug = useCallback(
    (slug: string | undefined): BookItem | undefined => {
      if (!slug) return undefined;
      return catalogue.find((b) => b.slug === slug) ?? getStaticBookBySlug(slug);
    },
    [catalogue],
  );

  const getFreshIdToken = useCallback(
    async (forceRefresh = false): Promise<string | null> => {
      const current = firebase?.auth.currentUser ?? authUser;
      if (!current) return null;
      try {
        return await current.getIdToken(forceRefresh);
      } catch {
        return null;
      }
    },
    [firebase, authUser],
  );

  const refreshAccountSnapshot = useCallback(async () => {
    const current = firebase?.auth.currentUser ?? authUser;
    if (!firebase || !current) return;
    await loadSnapshotForUser(current, false, true);
  }, [firebase, authUser, loadSnapshotForUser]);

  const signInWithGoogle = useCallback(
    async (returnTo?: string): Promise<{ error?: string; redirected?: boolean }> => {
      if (!firebase) {
        return { error: firebaseConfigError || 'Firebase is not configured yet.' };
      }
      suppressAutoSyncRef.current = true;
      try {
        const res = await signInWithPopup(firebase.auth, firebase.googleProvider);
        suppressAutoSyncRef.current = false;
        if (res.user) {
          await loadSnapshotForUser(res.user, true);
        }
        return {};
      } catch (err) {
        const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : '';
        if (code === 'auth/popup-blocked') {
          try {
            window.sessionStorage.setItem(
              'chitrayan.fb.returnTo',
              sanitizeReturnTo(returnTo, '/my-books'),
            );
          } catch {
            // Ignore sessionStorage restrictions.
          }
          await signInWithRedirect(firebase.auth, firebase.googleProvider);
          return { redirected: true };
        }
        return { error: formatFirebaseAuthError(err) };
      } finally {
        suppressAutoSyncRef.current = false;
      }
    },
    [firebase, firebaseConfigError, loadSnapshotForUser],
  );

  const completeRedirectIfPresent = useCallback(async (): Promise<{
    returnTo?: string;
    error?: string;
  }> => {
    if (!firebase) return {};
    try {
      const result = await getRedirectResult(firebase.auth);
      if (result?.user) {
        await loadSnapshotForUser(result.user, true);
        let returnTo = '/my-books';
        try {
          returnTo = sanitizeReturnTo(window.sessionStorage.getItem('chitrayan.fb.returnTo'), '/my-books');
          window.sessionStorage.removeItem('chitrayan.fb.returnTo');
        } catch {
          // Ignore storage error.
        }
        return { returnTo };
      }
      return {};
    } catch (err) {
      return { error: formatFirebaseAuthError(err) };
    }
  }, [firebase, loadSnapshotForUser]);

  const signInWithPassword = useCallback(
    async (email: string, password: string): Promise<{ error?: string }> => {
      if (!firebase) {
        return { error: firebaseConfigError || 'Firebase is not configured yet.' };
      }
      suppressAutoSyncRef.current = true;
      try {
        const cred = await signInWithEmailAndPassword(
          firebase.auth,
          email.trim().toLowerCase(),
          password,
        );
        suppressAutoSyncRef.current = false;
        await loadSnapshotForUser(cred.user, true);
        return {};
      } catch (err) {
        return { error: formatFirebaseAuthError(err) };
      } finally {
        suppressAutoSyncRef.current = false;
      }
    },
    [firebase, firebaseConfigError, loadSnapshotForUser],
  );

  const signUpWithEmail = useCallback(
    async (params: {
      email: string;
      password: string;
      displayName: string;
      returnTo?: string;
    }): Promise<{ error?: string; verificationSent?: boolean }> => {
      if (!firebase) {
        return { error: firebaseConfigError || 'Firebase is not configured yet.' };
      }
      suppressAutoSyncRef.current = true;
      try {
        const cred = await createUserWithEmailAndPassword(
          firebase.auth,
          params.email.trim().toLowerCase(),
          params.password,
        );
        const name = params.displayName.trim() || params.email.split('@')[0];
        await updateProfile(cred.user, { displayName: name });
        let verificationSent = false;
        try {
          await sendEmailVerification(cred.user, {
            url: buildActionContinueUrl(params.returnTo || '/my-books'),
          });
          verificationSent = true;
        } catch {
          verificationSent = false;
        }
        suppressAutoSyncRef.current = false;
        await loadSnapshotForUser(cred.user, true, true);
        showToast(
          verificationSent
            ? 'Account created. Verification email sent.'
            : 'Account created cleanly.',
        );
        return { verificationSent };
      } catch (err) {
        return { error: formatFirebaseAuthError(err) };
      } finally {
        suppressAutoSyncRef.current = false;
      }
    },
    [firebase, firebaseConfigError, loadSnapshotForUser, showToast],
  );

  const resendVerificationEmail = useCallback(async (): Promise<{ error?: string }> => {
    const user = firebase?.auth.currentUser ?? authUser;
    if (!firebase || !user) return { error: 'Please sign in first.' };
    try {
      await sendEmailVerification(user, { url: buildActionContinueUrl('/my-books') });
      showToast('Verification email sent. Check your inbox.');
      return {};
    } catch (err) {
      return { error: formatFirebaseAuthError(err) };
    }
  }, [firebase, authUser, showToast]);

  const refreshEmailVerification = useCallback(async (): Promise<boolean> => {
    const user = firebase?.auth.currentUser ?? authUser;
    if (!firebase || !user) return false;
    await reload(user);
    if (user.emailVerified) {
      await user.getIdToken(true).catch(() => {});
    }
    await loadSnapshotForUser(user, true, true);
    return Boolean(user.emailVerified);
  }, [firebase, authUser, loadSnapshotForUser]);

  const requestPasswordReset = useCallback(
    async (email: string): Promise<{ error?: string }> => {
      if (!firebase) {
        return { error: firebaseConfigError || 'Firebase is not configured yet.' };
      }
      try {
        await sendPasswordResetEmail(firebase.auth, email.trim().toLowerCase(), {
          url: buildActionContinueUrl('/sign-in'),
        });
        return {};
      } catch (err) {
        return { error: formatFirebaseAuthError(err) };
      }
    },
    [firebase, firebaseConfigError],
  );

  const confirmOobPasswordReset = useCallback(
    async (oobCode: string, newPassword: string): Promise<{ error?: string }> => {
      if (!firebase) return { error: 'Firebase is not configured yet.' };
      try {
        await verifyPasswordResetCode(firebase.auth, oobCode);
        await confirmPasswordReset(firebase.auth, oobCode, newPassword);
        showToast('Password has been reset. Please sign in with your new password.');
        return {};
      } catch (err) {
        return { error: formatFirebaseAuthError(err) };
      }
    },
    [firebase, showToast],
  );

  const verifyOobEmailCode = useCallback(
    async (oobCode: string): Promise<{ error?: string }> => {
      if (!firebase) return { error: 'Firebase is not configured yet.' };
      try {
        await applyActionCode(firebase.auth, oobCode);
        if (firebase.auth.currentUser) {
          await reload(firebase.auth.currentUser);
          await firebase.auth.currentUser.getIdToken(true).catch(() => {});
          await loadSnapshotForUser(firebase.auth.currentUser, true, true);
        }
        showToast('Email verified cleanly!');
        return {};
      } catch (err) {
        return { error: formatFirebaseAuthError(err) };
      }
    },
    [firebase, loadSnapshotForUser, showToast],
  );

  const updateSignedInPassword = useCallback(
    async (newPassword: string): Promise<{ error?: string }> => {
      const user = firebase?.auth.currentUser ?? authUser;
      if (!firebase || !user) return { error: 'Sign in required.' };
      try {
        await firebaseUpdatePassword(user, newPassword);
        showToast('Password updated cleanly.');
        return {};
      } catch (err) {
        return { error: formatFirebaseAuthError(err) };
      }
    },
    [firebase, authUser, showToast],
  );

  const signOut = useCallback(async () => {
    authEpochRef.current += 1;
    clearAccountState();
    if (firebase) {
      await firebaseSignOut(firebase.auth).catch(() => {});
    }
    showToast('Signed out cleanly');
  }, [firebase, clearAccountState, showToast]);

  const deleteAccount = useCallback(async (): Promise<{
    error?: string;
    requiresRecentLogin?: boolean;
  }> => {
    const token = await getFreshIdToken(true);
    if (!token) {
      return { error: 'Please sign in first.' };
    }
    const res = await apiDeleteAccount(token);
    if (!res.ok) {
      return {
        error: res.message,
        requiresRecentLogin: res.code === 'RECENT_AUTH_REQUIRED',
      };
    }
    await signOut();
    showToast('Your Chitrayan account was deleted.');
    return {};
  }, [getFreshIdToken, signOut, showToast]);

  const freeLaunchMode = useMemo(() => {
    if (backendHealth.ok && typeof backendHealth.freeLaunchMode === 'boolean') {
      return backendHealth.freeLaunchMode;
    }
    if (typeof siteContent.freeLaunchMode === 'boolean') {
      return siteContent.freeLaunchMode;
    }
    return false;
  }, [backendHealth.ok, backendHealth.freeLaunchMode, siteContent.freeLaunchMode]);

  const requireRegistrationForFullRead = useMemo(() => {
    if (backendHealth.ok && typeof backendHealth.requireRegistrationForFullRead === 'boolean') {
      return backendHealth.requireRegistrationForFullRead;
    }
    if (typeof siteContent.requireRegistrationForFullRead === 'boolean') {
      return siteContent.requireRegistrationForFullRead;
    }
    return true;
  }, [
    backendHealth.ok,
    backendHealth.requireRegistrationForFullRead,
    siteContent.requireRegistrationForFullRead,
  ]);

  const freeAccessEndingNotice = useMemo(
    () =>
      (typeof backendHealth.freeAccessEndingNotice === 'string' &&
        backendHealth.freeAccessEndingNotice.trim()) ||
      (typeof siteContent.freeAccessEndingNotice === 'string' &&
        siteContent.freeAccessEndingNotice.trim()) ||
      null,
    [backendHealth.freeAccessEndingNotice, siteContent.freeAccessEndingNotice],
  );

  const isBookFreeToRead = useCallback(
    (book: BookItem | undefined): boolean => {
      if (!book || book.availability !== 'available') return false;
      if (freeLaunchMode) return true;
      return book.accessMode === 'free';
    },
    [freeLaunchMode],
  );

  const ownedSlugs = useMemo(() => {
    const paid = Object.values(entitlements)
      .filter((e) => e.status === 'active' && !e.revokedAtIso)
      .map((e) => e.bookSlug);
    const merged = new Set<string>([...paid, ...librarySlugs]);
    return Array.from(merged);
  }, [entitlements, librarySlugs]);

  const isBookOwned = useCallback(
    (slug: string): boolean => {
      if (!authUser) return false;
      const ent = entitlements[slug];
      return Boolean(ent && ent.status === 'active' && !ent.revokedAtIso);
    },
    [authUser, entitlements],
  );

  const isBookInLibrary = useCallback(
    (slug: string): boolean => {
      if (!authUser) return false;
      return isBookOwned(slug) || librarySlugs.includes(slug);
    },
    [authUser, isBookOwned, librarySlugs],
  );

  const canReadBookNow = useCallback(
    (book: BookItem | undefined): boolean => {
      if (!book) return false;
      if (authUser && isStaffClientRole(profile?.role ?? 'reader')) return true;
      if (authUser && isBookOwned(book.slug)) return true;
      if (book.availability !== 'available') return false;
      if (isBookFreeToRead(book)) {
        return Boolean(authUser) || !requireRegistrationForFullRead;
      }
      return false;
    },
    [authUser, profile?.role, isBookOwned, isBookFreeToRead, requireRegistrationForFullRead],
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
      if (!firebase || !authUser) {
        showToast('Sign in to save books to your wishlist');
        return;
      }
      const book = getBookBySlug(slug);
      const bookId = book?.id || slug;
      const currentlySaved = wishlistSlugs.includes(slug);
      const ref = doc(firebase.db, 'users', authUser.uid, 'wishlist', bookId);

      if (currentlySaved) {
        setWishlistSlugs((prev) => prev.filter((s) => s !== slug));
        try {
          await deleteDoc(ref);
          showToast(`Removed "${book?.title ?? slug}" from wishlist`);
        } catch {
          setWishlistSlugs((prev) => (prev.includes(slug) ? prev : [slug, ...prev]));
          showToast('Unable to remove from wishlist right now.');
        }
      } else {
        setWishlistSlugs((prev) => [slug, ...prev.filter((s) => s !== slug)]);
        try {
          await setDoc(ref, {
            bookId,
            bookSlug: slug,
            addedAt: new Date().toISOString(),
          });
          trackStoreAnalytics('wishlist_add', slug);
          showToast(`Saved "${book?.title ?? slug}" to wishlist`);
        } catch {
          setWishlistSlugs((prev) => prev.filter((s) => s !== slug));
          showToast('Unable to save to wishlist right now.');
        }
      }
    },
    [firebase, authUser, getBookBySlug, wishlistSlugs, showToast],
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
    async (slug: string, page: number, addReadingSeconds = 0) => {
      const book = getBookBySlug(slug);
      if (!firebase || !authUser || !canReadBookNow(book)) return;
      const bookId = book?.id || slug;
      const totalPages = book?.totalPages || 27;
      const safePage = Math.max(1, Math.min(totalPages, page));
      const nowIso = new Date().toISOString();
      const todayKey = nowIso.slice(0, 10);

      setProgressByBook((prev) => {
        const cur = prev[slug];
        const prevMax = cur?.maxPageReached ?? cur?.lastPage ?? 1;
        return {
          ...prev,
          [slug]: {
            lastPage: safePage,
            totalPages,
            maxPageReached: Math.max(prevMax, safePage),
            readingSeconds: (cur?.readingSeconds ?? 0) + Math.max(0, addReadingSeconds),
            updatedAtIso: nowIso,
          },
        };
      });

      if (isBookFreeToRead(book)) {
        setLibrarySlugs((prev) => (prev.includes(slug) ? prev : [...prev, slug]));
      }

      const token = await getFreshIdToken(false);
      if (token) {
        const apiRes = await apiSaveReaderProgress(token, {
          bookSlug: slug,
          pageNumber: safePage,
          addReadingSeconds,
        });
        if (apiRes.ok) return;
      }

      try {
        await setDoc(
          doc(firebase.db, 'users', authUser.uid, 'readingProgress', bookId),
          {
            bookId,
            bookSlug: slug,
            lastPage: safePage,
            totalPages,
            maxPageReached: Math.max(progressByBook[slug]?.maxPageReached ?? 1, safePage),
            lastReadDate: todayKey,
            completedAt: safePage >= totalPages ? nowIso : null,
            updatedAt: nowIso,
          },
          { merge: true },
        );
      } catch (err) {
        console.error('[store] failed updating Firestore readingProgress', err);
      }
    },
    [firebase, authUser, canReadBookNow, isBookFreeToRead, getBookBySlug, getFreshIdToken, progressByBook],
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
      const book = getBookBySlug(slug);
      if (!firebase || !authUser || !canReadBookNow(book)) {
        showToast(
          isBookFreeToRead(book)
            ? 'Sign in free to save personal page bookmarks.'
            : 'Purchase this edition to save personal page bookmarks.',
        );
        return;
      }

      const bookId = book?.id || slug;
      const bookmarkId = `${bookId}_${page}`;
      const ref = doc(firebase.db, 'users', authUser.uid, 'bookmarks', bookmarkId);
      const currentMarks = bookmarksByBook[slug] ?? [];
      const exists = currentMarks.includes(page);

      if (exists) {
        setBookmarksByBook((prev) => ({
          ...prev,
          [slug]: (prev[slug] ?? []).filter((p) => p !== page),
        }));
        const token = await getFreshIdToken(false);
        if (token) {
          const apiRes = await apiToggleReaderBookmark(token, slug, page);
          if (apiRes.ok) {
            showToast(`Removed bookmark on page ${page}`);
            return;
          }
        }
        try {
          await deleteDoc(ref);
          showToast(`Removed bookmark on page ${page}`);
        } catch {
          setBookmarksByBook((prev) => ({
            ...prev,
            [slug]: Array.from(new Set([...(prev[slug] ?? []), page])).sort((a, b) => a - b),
          }));
          showToast('Could not remove bookmark.');
        }
      } else {
        setBookmarksByBook((prev) => ({
          ...prev,
          [slug]: Array.from(new Set([...(prev[slug] ?? []), page])).sort((a, b) => a - b),
        }));
        const token = await getFreshIdToken(false);
        if (token) {
          const apiRes = await apiToggleReaderBookmark(token, slug, page);
          if (apiRes.ok) {
            showToast(`Bookmarked page ${page}`);
            return;
          }
        }
        try {
          await setDoc(ref, {
            bookId,
            bookSlug: slug,
            pageNumber: page,
            createdAt: new Date().toISOString(),
          });
          showToast(`Bookmarked page ${page}`);
        } catch {
          setBookmarksByBook((prev) => ({
            ...prev,
            [slug]: (prev[slug] ?? []).filter((p) => p !== page),
          }));
          showToast('Could not save bookmark.');
        }
      }
    },
    [firebase, authUser, canReadBookNow, isBookFreeToRead, getBookBySlug, bookmarksByBook, getFreshIdToken, showToast],
  );

  const addBookToMyBooks = useCallback(
    async (slug: string): Promise<boolean> => {
      const book = getBookBySlug(slug);
      if (!authUser || !book) {
        showToast('Sign in free to add stories to My Books.');
        return false;
      }
      setLibrarySlugs((prev) => (prev.includes(slug) ? prev : [...prev, slug]));
      const token = await getFreshIdToken(false);
      if (!token) return false;
      const res = await apiAddBookToLibrary(token, slug);
      if (!res.ok) {
        showToast(res.message);
        return false;
      }
      showToast(`Added "${book.title}" to My Books`);
      return true;
    },
    [authUser, getBookBySlug, getFreshIdToken, showToast],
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

  const callWithAuthRetry = useCallback(
    async <T extends { ok: true }>(
      fn: (token: string) => Promise<T | ApiErrorResult>,
    ): Promise<T | ApiErrorResult> => {
      const token = await getFreshIdToken(false);
      if (!token) {
        return { ok: false, status: 401, code: 'UNAUTHORIZED', message: 'Please sign in first.' };
      }
      const res = await fn(token);
      if (!res.ok && res.status === 401 && res.code !== 'RECENT_AUTH_REQUIRED') {
        const refreshed = await getFreshIdToken(true);
        if (refreshed) {
          const retry = await fn(refreshed);
          if (!retry.ok && retry.status === 401 && retry.code !== 'RECENT_AUTH_REQUIRED') {
            await signOut();
          }
          return retry;
        }
        await signOut();
      }
      return res;
    },
    [getFreshIdToken, signOut],
  );

  const startCheckoutOrder = useCallback(
    async (slug: string, couponCode?: string): Promise<CreateOrderSuccess | ApiErrorResult> => {
      setIsProcessingCheckout(true);
      try {
        const res = await callWithAuthRetry((token) =>
          apiCreateOrder(token, slug, undefined, couponCode),
        );
        if (res.ok) await refreshAccountSnapshot();
        return res;
      } finally {
        setIsProcessingCheckout(false);
      }
    },
    [callWithAuthRetry, refreshAccountSnapshot],
  );

  const verifyCheckoutPayment = useCallback(
    async (payload: {
      orderId: string;
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    }): Promise<VerifyPaymentSuccess | ApiErrorResult> => {
      setIsProcessingCheckout(true);
      try {
        const res = await callWithAuthRetry((token) => apiVerifyPayment(token, payload));
        await refreshAccountSnapshot();
        return res;
      } finally {
        setIsProcessingCheckout(false);
      }
    },
    [callWithAuthRetry, refreshAccountSnapshot],
  );

  const cancelCheckoutOrder = useCallback(
    async (orderId: string, reason?: string): Promise<boolean> => {
      const res = await callWithAuthRetry((token) => apiCancelOrder(token, orderId, reason));
      await refreshAccountSnapshot();
      return res.ok;
    },
    [callWithAuthRetry, refreshAccountSnapshot],
  );

  const reconcileCheckoutOrder = useCallback(
    async (orderId: string): Promise<string | null> => {
      const res = await callWithAuthRetry((token) => apiReconcileOrder(token, orderId));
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
    [callWithAuthRetry, refreshAccountSnapshot, showToast],
  );

  const loadEntitledBookPages = useCallback(
    async (slug: string, signal?: AbortSignal): Promise<ReaderPagesSuccess | ApiErrorResult> => {
      const token = await getFreshIdToken(false);
      if (token) {
        return callWithAuthRetry((t) => apiFetchReaderPages(t, slug, signal));
      }
      return apiFetchReaderPages(null, slug, signal);
    },
    [callWithAuthRetry, getFreshIdToken],
  );

  const getProtectedDownloadUrl = useCallback(
    async (slug: string, signal?: AbortSignal): Promise<DownloadUrlSuccess | ApiErrorResult> => {
      return callWithAuthRetry((token) => apiFetchDownloadUrl(token, slug, signal));
    },
    [callWithAuthRetry],
  );

  const loadAdminOverview = useCallback(
    async (signal?: AbortSignal): Promise<AdminOverviewSuccess | ApiErrorResult> => {
      return callWithAuthRetry((token) => apiFetchAdminOverview(token, signal));
    },
    [callWithAuthRetry],
  );

  const upsertAdminBook = useCallback(
    async (payload: Record<string, unknown>): Promise<{ ok: true } | ApiErrorResult> => {
      const res = await callWithAuthRetry((token) => apiAdminUpsertBook(token, payload));
      if (res.ok) {
        await refreshCatalogue();
        return { ok: true };
      }
      return res;
    },
    [callWithAuthRetry, refreshCatalogue],
  );

  const upsertAdminChapter = useCallback(
    async (payload: Record<string, unknown>): Promise<{ ok: true } | ApiErrorResult> => {
      const res = await callWithAuthRetry((token) => apiAdminUpsertChapter(token, payload));
      if (res.ok) {
        await refreshCatalogue();
        return { ok: true };
      }
      return res;
    },
    [callWithAuthRetry, refreshCatalogue],
  );

  const updateAdminUser = useCallback(
    async (payload: {
      targetUid: string;
      role?: AccountRole;
      disabled?: boolean;
    }): Promise<{ ok: true } | ApiErrorResult> => {
      const res = await callWithAuthRetry((token) => apiAdminUpdateUser(token, payload));
      if (res.ok) return { ok: true };
      return res;
    },
    [callWithAuthRetry],
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      authReady,
      isLoadingAccount,
      isSignedIn: Boolean(authUser),
      userId: authUser?.uid ?? null,
      readerName: deriveDisplayName(authUser, profile),
      readerEmail: authUser?.email ?? null,
      readerAvatarUrl: profile?.photoURL ?? authUser?.photoURL ?? null,
      emailVerified: Boolean(authUser?.emailVerified || profile?.emailVerified),
      accountRole: profile?.role ?? 'reader',
      isStaff: isStaffClientRole(profile?.role ?? 'reader'),
      siteContent,
      refreshSiteContent,
      withAdminAuth: callWithAuthRetry,
      firebaseConfigured,
      firebaseConfigError,
      backendHealth,
      catalogue,
      getBookBySlug,
      freeLaunchMode,
      requireRegistrationForFullRead,
      freeAccessEndingNotice,
      ownedSlugs,
      librarySlugs,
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
      resendVerificationEmail,
      refreshEmailVerification,
      requestPasswordReset,
      confirmOobPasswordReset,
      verifyOobEmailCode,
      updateSignedInPassword,
      completeRedirectIfPresent,
      deleteAccount,
      signOut,
      isBookOwned,
      isBookFreeToRead,
      isBookInLibrary,
      canReadBookNow,
      addBookToMyBooks,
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
      refreshCatalogue,
      refreshBackendHealth,
      startCheckoutOrder,
      verifyCheckoutPayment,
      cancelCheckoutOrder,
      reconcileCheckoutOrder,
      loadEntitledBookPages,
      getProtectedDownloadUrl,
      loadAdminOverview,
      upsertAdminBook,
      upsertAdminChapter,
      updateAdminUser,
    }),
    [
      authReady,
      isLoadingAccount,
      authUser,
      profile,
      siteContent,
      refreshSiteContent,
      callWithAuthRetry,
      firebaseConfigured,
      firebaseConfigError,
      backendHealth,
      catalogue,
      getBookBySlug,
      freeLaunchMode,
      requireRegistrationForFullRead,
      freeAccessEndingNotice,
      ownedSlugs,
      librarySlugs,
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
      resendVerificationEmail,
      refreshEmailVerification,
      requestPasswordReset,
      confirmOobPasswordReset,
      verifyOobEmailCode,
      updateSignedInPassword,
      completeRedirectIfPresent,
      deleteAccount,
      signOut,
      isBookOwned,
      isBookFreeToRead,
      isBookInLibrary,
      canReadBookNow,
      addBookToMyBooks,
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
      refreshCatalogue,
      refreshBackendHealth,
      startCheckoutOrder,
      verifyCheckoutPayment,
      cancelCheckoutOrder,
      reconcileCheckoutOrder,
      loadEntitledBookPages,
      getProtectedDownloadUrl,
      loadAdminOverview,
      upsertAdminBook,
      upsertAdminChapter,
      updateAdminUser,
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
