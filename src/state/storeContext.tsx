import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getBookBySlug } from '../data/books';
import { formatInrFromPaise } from '../utils/currency';
import { IS_DEMO_MODE } from '../config/demo';
import { type GoogleUserProfile, revokeGoogleOAuthSession } from '../auth/googleOAuth';

export type AuthProviderKind = 'demo' | 'google' | null;
export type DemoCheckoutOutcome = 'confirmed' | 'pending' | 'failed' | 'cancelled' | 'loading';

export type OrderStatus = 'loading' | 'pending' | 'confirmed' | 'failed' | 'cancelled' | 'refunded';

export interface OrderRecord {
  id: string;
  bookSlug: string;
  bookTitle: string;
  amountPaise: number;
  createdAtIso: string;
  status: OrderStatus;
  providerLabel: string;
}

export interface ReadingProgressRecord {
  lastPage: number;
  bookmarks: number[];
  updatedAtIso: string;
}

export interface ToastNotice {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface PersistedState {
  isSignedIn: boolean;
  authProvider: AuthProviderKind;
  readerId: string;
  readerName: string;
  readerEmail: string | null;
  readerAvatarUrl: string | null;
  guestWishlist: string[];
  readerWishlist: string[];
  guestMergedIntoReader: boolean;
  orders: OrderRecord[];
  progressByBook: Record<string, ReadingProgressRecord>;
  qaOutcome: DemoCheckoutOutcome;
  keepPendingOnCheck: boolean;
}

const STORAGE_KEY = 'chitrayan.store.state.v1';

const DEFAULT_PERSISTED_STATE: PersistedState = {
  isSignedIn: false,
  authProvider: null,
  readerId: 'demo-reader',
  readerName: 'Demo Reader',
  readerEmail: null,
  readerAvatarUrl: null,
  guestWishlist: [],
  readerWishlist: [],
  guestMergedIntoReader: false,
  orders: [],
  progressByBook: {},
  qaOutcome: 'confirmed',
  keepPendingOnCheck: false,
};

function readInitialState(): PersistedState {
  if (typeof window === 'undefined') return DEFAULT_PERSISTED_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PERSISTED_STATE;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      ...DEFAULT_PERSISTED_STATE,
      ...parsed,
      authProvider:
        parsed.authProvider ?? (parsed.isSignedIn ? 'demo' : null),
      readerEmail:
        typeof parsed.readerEmail === 'string' ? parsed.readerEmail : null,
      readerAvatarUrl:
        typeof parsed.readerAvatarUrl === 'string' ? parsed.readerAvatarUrl : null,
      guestWishlist: Array.isArray(parsed.guestWishlist) ? parsed.guestWishlist : [],
      readerWishlist: Array.isArray(parsed.readerWishlist) ? parsed.readerWishlist : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      progressByBook:
        parsed.progressByBook && typeof parsed.progressByBook === 'object'
          ? parsed.progressByBook
          : {},
    };
  } catch {
    return DEFAULT_PERSISTED_STATE;
  }
}

export function isSafeReturnPath(candidate: string | null | undefined): string {
  if (!candidate) return '/my-books';
  if (!candidate.startsWith('/') || candidate.startsWith('//') || candidate.startsWith('/\\')) {
    return '/my-books';
  }
  return candidate;
}

interface StoreContextValue {
  isSignedIn: boolean;
  authProvider: AuthProviderKind;
  readerName: string;
  readerEmail: string | null;
  readerAvatarUrl: string | null;
  wishlistSlugs: string[];
  orders: OrderRecord[];
  ownedSlugs: string[];
  isProcessingCheckout: boolean;
  qaOutcome: DemoCheckoutOutcome;
  keepPendingOnCheck: boolean;
  toast: ToastNotice | null;
  dismissToast: () => void;
  showToast: (message: string, actionLabel?: string, onAction?: () => void) => void;
  isWishlisted: (slug: string) => boolean;
  toggleWishlist: (slug: string) => void;
  removeFromWishlist: (slug: string) => void;
  isBookOwned: (slug: string) => boolean;
  getActivePendingOrderForBook: (slug: string) => OrderRecord | undefined;
  getOrderById: (id: string | undefined) => OrderRecord | undefined;
  signInDemoReader: () => void;
  signInWithGoogle: (profile: GoogleUserProfile) => void;
  signOutDemoReader: () => void;
  simulateCheckout: (
    bookSlug: string,
    overrideOutcome?: DemoCheckoutOutcome,
  ) => Promise<{ status: OrderStatus; orderId?: string }>;
  checkPendingOrderStatus: (orderId: string) => Promise<OrderStatus>;
  refundOrder: (orderId: string) => void;
  getReadingProgress: (slug: string) => ReadingProgressRecord;
  setLastReadPage: (slug: string, page: number) => void;
  togglePageBookmark: (slug: string, page: number) => void;
  isPageBookmarked: (slug: string, page: number) => boolean;
  setQaOutcome: (outcome: DemoCheckoutOutcome) => void;
  setKeepPendingOnCheck: (val: boolean) => void;
  seedSampleLibraryForQa: () => void;
  seedSampleWishlistForQa: () => void;
  resetAllDemoData: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(() => readInitialState());
  const [isProcessingCheckout, setIsProcessingCheckout] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues in restricted browsers
    }
  }, [state]);

  const showToast = useCallback(
    (message: string, actionLabel?: string, onAction?: () => void) => {
      setToast({
        id: Date.now(),
        message,
        actionLabel,
        onAction,
      });
    },
    [],
  );

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast(null);
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const wishlistSlugs = useMemo(
    () => (state.isSignedIn ? state.readerWishlist : state.guestWishlist),
    [state.isSignedIn, state.readerWishlist, state.guestWishlist],
  );

  const ownedSlugs = useMemo(() => {
    if (!state.isSignedIn) return [];
    const owned = new Set<string>();
    for (const order of state.orders) {
      if (order.status === 'confirmed') {
        owned.add(order.bookSlug);
      }
    }
    return Array.from(owned);
  }, [state.isSignedIn, state.orders]);

  const isWishlisted = useCallback(
    (slug: string) => wishlistSlugs.includes(slug),
    [wishlistSlugs],
  );

  const isBookOwned = useCallback(
    (slug: string) => ownedSlugs.includes(slug),
    [ownedSlugs],
  );

  const getActivePendingOrderForBook = useCallback(
    (slug: string) =>
      state.orders.find((o) => o.bookSlug === slug && o.status === 'pending'),
    [state.orders],
  );

  const getOrderById = useCallback(
    (id: string | undefined) => (id ? state.orders.find((o) => o.id === id) : undefined),
    [state.orders],
  );

  const restoreWishlistSlug = useCallback((slug: string, signedInSnapshot: boolean) => {
    setState((prev) => {
      const targetKey = signedInSnapshot ? 'readerWishlist' : 'guestWishlist';
      const existing = prev[targetKey];
      if (existing.includes(slug)) return prev;
      return {
        ...prev,
        [targetKey]: [slug, ...existing],
      };
    });
  }, []);

  const removeFromWishlist = useCallback(
    (slug: string) => {
      const book = getBookBySlug(slug);
      const signedInAtAction = state.isSignedIn;
      setState((prev) => ({
        ...prev,
        guestWishlist: prev.isSignedIn
          ? prev.guestWishlist
          : prev.guestWishlist.filter((s) => s !== slug),
        readerWishlist: prev.isSignedIn
          ? prev.readerWishlist.filter((s) => s !== slug)
          : prev.readerWishlist,
      }));
      showToast(
        `Removed "${book?.title ?? slug}" from wishlist`,
        'Undo',
        () => restoreWishlistSlug(slug, signedInAtAction),
      );
    },
    [state.isSignedIn, showToast, restoreWishlistSlug],
  );

  const toggleWishlist = useCallback(
    (slug: string) => {
      const currentlySaved = wishlistSlugs.includes(slug);
      const book = getBookBySlug(slug);
      if (currentlySaved) {
        removeFromWishlist(slug);
        return;
      }
      setState((prev) => {
        const key = prev.isSignedIn ? 'readerWishlist' : 'guestWishlist';
        if (prev[key].includes(slug)) return prev;
        return {
          ...prev,
          [key]: [...prev[key], slug],
        };
      });
      showToast(`Saved "${book?.title ?? slug}" to wishlist`);
    },
    [wishlistSlugs, removeFromWishlist, showToast],
  );

  const signInDemoReader = useCallback(() => {
    if (!IS_DEMO_MODE) return;
    setState((prev) => {
      // Merge guest wishlist into reader wishlist once without duplicates
      const mergedWishlist = prev.guestMergedIntoReader
        ? prev.readerWishlist
        : Array.from(new Set([...prev.readerWishlist, ...prev.guestWishlist]));
      return {
        ...prev,
        isSignedIn: true,
        authProvider: 'demo',
        readerId: 'demo-reader',
        readerName: 'Demo Reader',
        readerEmail: null,
        readerAvatarUrl: null,
        readerWishlist: mergedWishlist,
        guestMergedIntoReader: true,
      };
    });
    showToast('Signed in as Demo Reader');
  }, [showToast]);

  const signInWithGoogle = useCallback(
    (profile: GoogleUserProfile) => {
      setState((prev) => {
        const mergedWishlist = prev.guestMergedIntoReader
          ? prev.readerWishlist
          : Array.from(new Set([...prev.readerWishlist, ...prev.guestWishlist]));
        return {
          ...prev,
          isSignedIn: true,
          authProvider: 'google',
          readerId: `google:${profile.sub}`,
          readerName: profile.name,
          readerEmail: profile.email,
          readerAvatarUrl: profile.picture ?? null,
          readerWishlist: mergedWishlist,
          guestMergedIntoReader: true,
        };
      });
      showToast(`Signed in with Google (${profile.name})`);
    },
    [showToast],
  );

  const signOutDemoReader = useCallback(() => {
    revokeGoogleOAuthSession();
    setState((prev) => ({
      ...prev,
      isSignedIn: false,
      authProvider: null,
      readerId: 'demo-reader',
      readerName: 'Demo Reader',
      readerEmail: null,
      readerAvatarUrl: null,
    }));
    showToast('Signed out');
  }, [showToast]);

  const simulateCheckout = useCallback(
    async (bookSlug: string, overrideOutcome?: DemoCheckoutOutcome) => {
      if (!IS_DEMO_MODE) {
        return { status: 'failed' as OrderStatus };
      }
      if (isProcessingCheckout) {
        return { status: 'loading' as OrderStatus };
      }
      const book = getBookBySlug(bookSlug);
      if (!book || book.availability !== 'available' || book.pricePaise === null) {
        showToast('This title is not available for checkout.');
        return { status: 'failed' as OrderStatus };
      }
      if (ownedSlugs.includes(bookSlug)) {
        return { status: 'confirmed' as OrderStatus };
      }
      const existingPending = state.orders.find(
        (o) => o.bookSlug === bookSlug && o.status === 'pending',
      );
      if (existingPending) {
        return { status: 'pending' as OrderStatus, orderId: existingPending.id };
      }

      const outcome = overrideOutcome ?? state.qaOutcome;
      setIsProcessingCheckout(true);

      const delayMs = outcome === 'loading' ? 1400 : 380;
      await new Promise((resolve) => window.setTimeout(resolve, delayMs));

      if (outcome === 'cancelled') {
        setIsProcessingCheckout(false);
        showToast('Payment cancelled · No money was charged.');
        return { status: 'cancelled' as OrderStatus };
      }

      const finalStatus: OrderStatus =
        outcome === 'loading' ? 'confirmed' : outcome;
      const numericSuffix = 1049 + state.orders.length;
      const orderId = `DEMO-${numericSuffix}`;
      const newOrder: OrderRecord = {
        id: orderId,
        bookSlug: book.slug,
        bookTitle: book.title,
        amountPaise: book.pricePaise,
        createdAtIso: new Date().toISOString(),
        status: finalStatus,
        providerLabel: 'Demo checkout · No money charged',
      };

      setState((prev) => ({
        ...prev,
        orders: [newOrder, ...prev.orders],
      }));
      setIsProcessingCheckout(false);

      if (finalStatus === 'confirmed') {
        showToast(
          `Demo order #${numericSuffix} confirmed (${formatInrFromPaise(book.pricePaise)})`,
        );
      } else if (finalStatus === 'pending') {
        showToast(`Order #${numericSuffix} is awaiting confirmation.`);
      } else if (finalStatus === 'failed') {
        showToast('Demo payment did not complete. No money was charged.');
      }

      return { status: finalStatus, orderId };
    },
    [isProcessingCheckout, ownedSlugs, state.orders, state.qaOutcome, showToast],
  );

  const checkPendingOrderStatus = useCallback(
    async (orderId: string): Promise<OrderStatus> => {
      if (!IS_DEMO_MODE) return 'pending';
      await new Promise((resolve) => window.setTimeout(resolve, 350));
      const target = state.orders.find((o) => o.id === orderId);
      if (!target) return 'pending';
      const nextStatus: OrderStatus =
        target.status === 'pending' && !state.keepPendingOnCheck
          ? 'confirmed'
          : target.status;
      if (nextStatus !== target.status) {
        setState((prev) => ({
          ...prev,
          orders: prev.orders.map((order) =>
            order.id === orderId ? { ...order, status: nextStatus } : order,
          ),
        }));
      }
      if (nextStatus === 'confirmed') {
        showToast('Payment confirmed! Book unlocked in My Books.');
      } else {
        showToast('Still pending verification.');
      }
      return nextStatus;
    },
    [state.orders, state.keepPendingOnCheck, showToast],
  );

  const refundOrder = useCallback(
    (orderId: string) => {
      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId ? { ...o, status: 'refunded' } : o,
        ),
      }));
      showToast(`Demo order ${orderId} marked refunded · Access revoked.`);
    },
    [showToast],
  );

  const getReadingProgress = useCallback(
    (slug: string): ReadingProgressRecord => {
      const key = `${state.readerId}:${slug}`;
      return (
        state.progressByBook[key] ?? {
          lastPage: 1,
          bookmarks: [],
          updatedAtIso: '',
        }
      );
    },
    [state.readerId, state.progressByBook],
  );

  const setLastReadPage = useCallback((slug: string, page: number) => {
    const book = getBookBySlug(slug);
    const max = book?.totalPages ?? 10;
    const clamped = Math.max(1, Math.min(max, Math.floor(page)));
    setState((prev) => {
      const key = `${prev.readerId}:${slug}`;
      const existing = prev.progressByBook[key] ?? {
        lastPage: 1,
        bookmarks: [],
        updatedAtIso: '',
      };
      if (existing.lastPage === clamped && existing.updatedAtIso) return prev;
      return {
        ...prev,
        progressByBook: {
          ...prev.progressByBook,
          [key]: {
            ...existing,
            lastPage: clamped,
            updatedAtIso: new Date().toISOString(),
          },
        },
      };
    });
  }, []);

  const togglePageBookmark = useCallback(
    (slug: string, page: number) => {
      const key = `${state.readerId}:${slug}`;
      const existing = state.progressByBook[key]?.bookmarks ?? [];
      const already = existing.includes(page);
      setState((prev) => {
        const current = prev.progressByBook[key] ?? {
          lastPage: page,
          bookmarks: [],
          updatedAtIso: new Date().toISOString(),
        };
        const nextBookmarks = already
          ? current.bookmarks.filter((p) => p !== page)
          : [...current.bookmarks, page].sort((a, b) => a - b);
        return {
          ...prev,
          progressByBook: {
            ...prev.progressByBook,
            [key]: {
              ...current,
              bookmarks: nextBookmarks,
              updatedAtIso: new Date().toISOString(),
            },
          },
        };
      });
      showToast(
        already
          ? `Removed bookmark on page ${page}`
          : `Bookmarked reading page ${page}`,
      );
    },
    [state.readerId, state.progressByBook, showToast],
  );

  const isPageBookmarked = useCallback(
    (slug: string, page: number) => {
      const key = `${state.readerId}:${slug}`;
      return state.progressByBook[key]?.bookmarks.includes(page) ?? false;
    },
    [state.readerId, state.progressByBook],
  );

  const setQaOutcome = useCallback((qaOutcome: DemoCheckoutOutcome) => {
    setState((prev) => ({ ...prev, qaOutcome }));
  }, []);

  const setKeepPendingOnCheck = useCallback((keepPendingOnCheck: boolean) => {
    setState((prev) => ({ ...prev, keepPendingOnCheck }));
  }, []);

  const seedSampleLibraryForQa = useCallback(() => {
    if (!IS_DEMO_MODE) return;
    setState((prev) => ({
      ...prev,
      isSignedIn: true,
      orders: [
        {
          id: 'DEMO-1049',
          bookSlug: 'samudra-ke-us-paar',
          bookTitle: 'Samudra Ke Us Paar',
          amountPaise: 4900,
          createdAtIso: new Date().toISOString(),
          status: 'confirmed',
          providerLabel: 'Demo order · Sample preset',
        },
      ],
      readerWishlist: Array.from(
        new Set([...prev.readerWishlist, 'little-krishna', 'arjuns-aim']),
      ),
      progressByBook: {
        ...prev.progressByBook,
        [`${prev.readerId}:samudra-ke-us-paar`]: {
          lastPage: 3,
          bookmarks: [3],
          updatedAtIso: new Date().toISOString(),
        },
      },
    }));
    showToast('Seeded demo reader library at page 3 of 10');
  }, [showToast]);

  const seedSampleWishlistForQa = useCallback(() => {
    if (!IS_DEMO_MODE) return;
    setState((prev) => {
      const key = prev.isSignedIn ? 'readerWishlist' : 'guestWishlist';
      return {
        ...prev,
        [key]: ['samudra-ke-us-paar', 'little-krishna'],
      };
    });
    showToast('Seeded sample wishlist items');
  }, [showToast]);

  const resetAllDemoData = useCallback(() => {
    revokeGoogleOAuthSession();
    setState(DEFAULT_PERSISTED_STATE);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // noop
    }
    showToast('Reset all demo storefront data');
  }, [showToast]);

  const value = useMemo<StoreContextValue>(
    () => ({
      isSignedIn: state.isSignedIn,
      authProvider: state.authProvider,
      readerName: state.readerName,
      readerEmail: state.readerEmail,
      readerAvatarUrl: state.readerAvatarUrl,
      wishlistSlugs,
      orders: state.orders,
      ownedSlugs,
      isProcessingCheckout,
      qaOutcome: state.qaOutcome,
      keepPendingOnCheck: state.keepPendingOnCheck,
      toast,
      dismissToast,
      showToast,
      isWishlisted,
      toggleWishlist,
      removeFromWishlist,
      isBookOwned,
      getActivePendingOrderForBook,
      getOrderById,
      signInDemoReader,
      signInWithGoogle,
      signOutDemoReader,
      simulateCheckout,
      checkPendingOrderStatus,
      refundOrder,
      getReadingProgress,
      setLastReadPage,
      togglePageBookmark,
      isPageBookmarked,
      setQaOutcome,
      setKeepPendingOnCheck,
      seedSampleLibraryForQa,
      seedSampleWishlistForQa,
      resetAllDemoData,
    }),
    [
      state.isSignedIn,
      state.authProvider,
      state.readerName,
      state.readerEmail,
      state.readerAvatarUrl,
      state.orders,
      state.qaOutcome,
      state.keepPendingOnCheck,
      wishlistSlugs,
      ownedSlugs,
      isProcessingCheckout,
      toast,
      dismissToast,
      showToast,
      isWishlisted,
      toggleWishlist,
      removeFromWishlist,
      isBookOwned,
      getActivePendingOrderForBook,
      getOrderById,
      signInDemoReader,
      signInWithGoogle,
      signOutDemoReader,
      simulateCheckout,
      checkPendingOrderStatus,
      refundOrder,
      getReadingProgress,
      setLastReadPage,
      togglePageBookmark,
      isPageBookmarked,
      setQaOutcome,
      setKeepPendingOnCheck,
      seedSampleLibraryForQa,
      seedSampleWishlistForQa,
      resetAllDemoData,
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
