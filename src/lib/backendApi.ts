import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import { BOOKS_CATALOGUE, type BookItem, type CollectionId, type GalleryItem } from '../data/books';
import type { ChapterDefinition, StoryBlock, StorySpreadPage } from '../data/samplePages';

export type AccountRole = 'reader' | 'content_editor' | 'admin' | 'owner';

export function parseClientRole(raw: unknown): AccountRole {
  if (raw === 'owner' || raw === 'admin' || raw === 'content_editor') {
    return raw;
  }
  return 'reader';
}

export function isStaffClientRole(role: AccountRole): boolean {
  return role === 'owner' || role === 'admin' || role === 'content_editor';
}

export type OrderStatus =
  | 'confirmed'
  | 'pending'
  | 'failed'
  | 'cancelled'
  | 'refunded'
  | 'disputed';

export interface UserProfileRecord {
  uid: string;
  email: string | null;
  displayName: string;
  photoURL: string | null;
  emailVerified: boolean;
  role: AccountRole;
  disabled: boolean;
}

export interface OrderRecord {
  id: string;
  bookId: string;
  bookSlug: string;
  bookTitle: string;
  amountPaise: number;
  currency: 'INR';
  status: OrderStatus;
  providerOrderId: string | null;
  providerPaymentId?: string | null;
  receipt: string;
  failureReason?: string | null;
  createdAtIso: string;
  paidAtIso?: string | null;
  refundedAtIso?: string | null;
}

export interface EntitlementRecord {
  bookId: string;
  bookSlug: string;
  orderId: string;
  status: 'active' | 'revoked';
  grantedAtIso: string;
  revokedAtIso?: string | null;
  revokeReason?: string | null;
}

export interface LibraryItemRecord {
  bookId: string;
  bookSlug: string;
  accessType: 'free_launch' | 'free_book' | 'paid';
  addedAtIso: string;
  lastOpenedAtIso?: string;
}

export interface BookProgressRecord {
  lastPage: number;
  totalPages: number;
  maxPageReached?: number;
  readingSeconds?: number;
  updatedAtIso: string;
}

export interface UserAccountSnapshot {
  profile: UserProfileRecord | null;
  orders: OrderRecord[];
  entitlements: Record<string, EntitlementRecord>;
  librarySlugs: string[];
  wishlistSlugs: string[];
  progressByBook: Record<string, BookProgressRecord>;
  bookmarksByBook: Record<string, number[]>;
}

export interface BackendHealthStatus {
  ok: boolean;
  provider: 'firebase';
  firebaseConfigured: boolean;
  emulatorMode?: boolean;
  razorpayConfigured: boolean;
  webhookConfigured: boolean;
  razorpayMode: 'test' | 'live' | 'unconfigured';
  freeLaunchMode?: boolean;
  freeLaunchSource?: 'owner_setting' | 'env_flag' | 'default_restricted';
  requireRegistrationForFullRead?: boolean;
  freeAccessEndingNotice?: string | null;
  paymentsActive?: boolean;
}

export interface ApiErrorResult {
  ok: false;
  status: number;
  code: string;
  message: string;
}

export interface CreateOrderSuccess {
  ok: true;
  reused: boolean;
  keyId: string;
  mode: 'test';
  order: {
    id: string;
    providerOrderId: string;
    bookSlug: string;
    bookTitle: string;
    amountPaise: number;
    currency: 'INR';
    status: 'pending';
    receipt: string;
    createdAtIso: string;
  };
}

export interface VerifyPaymentSuccess {
  ok: true;
  alreadyVerified?: boolean;
  orderId: string;
  status: 'paid' | 'pending';
  entitlementActive: boolean;
  message?: string;
}

export interface ReaderPageItem extends StorySpreadPage {
  isProtected?: boolean;
  assetAvailable?: boolean;
}

export interface ReaderPagesSuccess {
  ok: true;
  bookSlug: string;
  totalPages: number;
  plannedExtendedPages: number;
  credit?: string;
  chapters?: ChapterDefinition[];
  accessReason?: string;
  isFreeAccess?: boolean;
  isPaidEntitlement?: boolean;
  signedUrlExpiresInSeconds: number;
  pages: ReaderPageItem[];
}

export interface DownloadUrlSuccess {
  ok: true;
  bookSlug: string;
  downloadUrl: string;
  expiresInSeconds: number;
}

export interface AdminBookDoc extends BookItem {
  plannedExtendedPages?: number;
  published?: boolean;
}

export interface AdminOverviewSuccess {
  ok: true;
  viewerRole?: AccountRole;
  freeLaunchMode?: boolean;
  range?: {
    rangeKey: string;
    startMs: number;
    endMs: number;
    startIso: string;
    endIso: string;
  };
  stats: {
    booksCount: number;
    publishedBooksCount?: number;
    usersCount: number;
    newRegistrationsCount?: number;
    dailyActiveReaders?: number;
    monthlyActiveReaders?: number;
    returningReadersCount?: number;
    avgReadingDurationSeconds?: number;
    guestToRegistrationRatePct?: number;
    guestRegistrationsCount?: number;
    ordersCount: number;
    paidOrdersCount: number;
    pendingOrdersCount: number;
    failedOrdersCount: number;
    refundedOrdersCount: number;
    disputedOrdersCount: number;
    grossRevenuePaise: number;
    refundedAmountPaise: number;
    netRevenuePaise: number;
    todayRevenuePaise?: number;
    monthlyRevenuePaise?: number;
    activeReadersCount?: number;
    totalWishlists?: number;
    readingCompletionRatePct?: number;
    totalBookmarksSaved: number;
  };
  popularStories?: Array<{
    bookId: string;
    title: string;
    uniqueReaders: number;
    completionRatePct: number;
    avgDurationSeconds: number;
    bookViews: number;
  }>;
  charts?: {
    dailySales: Array<{ day: string; salesCount: number; revenuePaise: number }>;
    weeklySales: Array<{ week: string; salesCount: number; revenuePaise: number }>;
    monthlyRevenue: Array<{ month: string; salesCount: number; revenuePaise: number }>;
    readerGrowth: Array<{ day: string; count: number }>;
    bestSellingBooks: Array<{ bookId: string; title: string; ordersCount: number; revenuePaise: number }>;
    funnel: {
      bookViews: number;
      previewStarts: number;
      previewCompletes: number;
      wishlistAdds: number;
      checkoutStarts: number;
      purchases: number;
      completedReaders: number;
      guestRegistrations?: number;
    };
  };
  books: Array<Record<string, unknown>>;
  chaptersByBook: Record<
    string,
    {
      previewPages: Array<Record<string, unknown>>;
      protectedPages: Array<Record<string, unknown>>;
    }
  >;
  users: Array<Record<string, unknown>>;
  recentUsers?: Array<Record<string, unknown>>;
  orders: Array<Record<string, unknown>>;
  readingAnalytics: Array<{
    bookId: string;
    title?: string;
    uniqueReaders?: number;
    activeReaders: number;
    averagePage: number;
    avgDurationSeconds?: number;
    completedCount: number;
    completionRatePct?: number;
    bookmarkCount: number;
    bookViews?: number;
    previewStarts?: number;
    popularityScore?: number;
    pageDropOff?: Array<{ pageNumber: number; readersReached: number; retentionPct: number }>;
  }>;
  recentEvents: Array<Record<string, unknown>>;
  auditLogs: Array<Record<string, unknown>>;
}

export function normalizeIsoDate(val: unknown): string {
  if (!val) return new Date(0).toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export function mapDbOrderStatus(raw: string): OrderStatus {
  switch (raw) {
    case 'paid':
    case 'confirmed':
      return 'confirmed';
    case 'pending':
      return 'pending';
    case 'failed':
      return 'failed';
    case 'refunded':
      return 'refunded';
    case 'disputed':
      return 'disputed';
    default:
      return 'cancelled';
  }
}

const CANONICAL_BOOK_ORDER = new Map(BOOKS_CATALOGUE.map((book, idx) => [book.slug, idx]));

export function sortBooksCanonical(books: BookItem[]): BookItem[] {
  return [...books].sort((a, b) => {
    const aAvail = a.availability === 'available' ? 0 : 1;
    const bAvail = b.availability === 'available' ? 0 : 1;
    if (aAvail !== bAvail) return aAvail - bAvail;
    const aRank = CANONICAL_BOOK_ORDER.get(a.slug) ?? Number.MAX_SAFE_INTEGER;
    const bRank = CANONICAL_BOOK_ORDER.get(b.slug) ?? Number.MAX_SAFE_INTEGER;
    if (aRank !== bRank) return aRank - bRank;
    return a.title.localeCompare(b.title);
  });
}

function mapBookDoc(id: string, data: Record<string, unknown>): BookItem {
  const slug = String(data.slug || id);
  const nonEmptyString = (val: unknown): string | undefined =>
    typeof val === 'string' && val.trim() ? val : undefined;

  return {
    id,
    slug,
    sku: String(data.sku || ''),
    title: String(data.title || ''),
    hindiTitle: nonEmptyString(data.hindiTitle),
    series: nonEmptyString(data.series),
    editionLabel: nonEmptyString(data.editionLabel),
    part: typeof data.part === 'number' ? data.part : undefined,
    edition: nonEmptyString(data.edition),
    collection: String(data.collection || 'Ramayana') as CollectionId,
    language: 'Hindi',
    totalPages: Number(data.totalPages || (slug === 'samudra-ke-us-paar' ? 27 : 10)),
    samplePageCount: Number(data.samplePageCount ?? 0),
    chaptersCount: typeof data.chaptersCount === 'number' ? data.chaptersCount : slug === 'samudra-ke-us-paar' ? 5 : undefined,
    format: 'Illustrated PDF',
    checkoutFormatLabel: String(data.checkoutFormatLabel || 'Hindi · Illustrated Edition'),
    pricePaise: typeof data.pricePaise === 'number' ? data.pricePaise : null,
    availability: data.availability === 'available' ? 'available' : 'coming_soon',
    accessMode:
      data.accessMode === 'free' || data.accessMode === 'paid' ? data.accessMode : 'default',
    hindiDescription: nonEmptyString(data.hindiDescription),
    credit: nonEmptyString(data.credit),
    synopsis: String(data.synopsis || ''),
    aboutParagraphs: Array.isArray(data.aboutParagraphs)
      ? data.aboutParagraphs.map((x) => String(x))
      : [],
    coverImage: String(data.coverImage || ''),
    coverPortraitImage: String(data.coverPortraitImage || ''),
    heroImage: nonEmptyString(data.heroImage),
    heroMobileImage: nonEmptyString(data.heroMobileImage),
    wishlistImage: String(data.wishlistImage || ''),
    shorelineImage: nonEmptyString(data.shorelineImage),
    gallery: Array.isArray(data.gallery) ? (data.gallery as GalleryItem[]) : [],
    searchKeywords: Array.isArray(data.searchKeywords)
      ? data.searchKeywords.map((x) => String(x))
      : [],
  };
}

export async function fetchJsonSafe<T>(url: string, init: RequestInit): Promise<T | ApiErrorResult> {
  try {
    const res = await fetch(url, init);
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        status: res.status || 503,
        code: 'BACKEND_UNREACHABLE',
        message: 'Server API endpoint is not running on this host.',
      };
    }
    const payload = (await res.json()) as Record<string, unknown>;
    if (!res.ok || payload.ok === false) {
      return {
        ok: false,
        status: res.status,
        code: typeof payload.code === 'string' ? payload.code : 'REQUEST_FAILED',
        message:
          typeof payload.message === 'string'
            ? payload.message
            : 'Unable to complete request.',
      };
    }
    return payload as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, status: 499, code: 'ABORTED', message: 'Request cancelled.' };
    }
    return {
      ok: false,
      status: 503,
      code: 'NETWORK_ERROR',
      message: 'Could not reach the server. Please check your connection and try again.',
    };
  }
}

export async function fetchBackendHealth(signal?: AbortSignal): Promise<BackendHealthStatus> {
  const res = await fetchJsonSafe<BackendHealthStatus>('/api/health', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!res.ok) {
    return {
      ok: false,
      provider: 'firebase',
      firebaseConfigured: false,
      razorpayConfigured: false,
      webhookConfigured: false,
      razorpayMode: 'unconfigured',
      freeLaunchMode: false,
      requireRegistrationForFullRead: true,
      freeAccessEndingNotice: null,
      paymentsActive: false,
    };
  }
  return res;
}

export async function fetchPublicBooks(db: Firestore): Promise<BookItem[] | null> {
  const q = query(collection(db, 'books'), where('published', '==', true));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return sortBooksCanonical(
    snap.docs.map((d) => mapBookDoc(d.id, d.data() as Record<string, unknown>)),
  );
}

export async function fetchPublicPreviewPages(
  db: Firestore,
  bookSlug: string,
): Promise<StorySpreadPage[] | null> {
  const bookSnap = await getDoc(doc(db, 'books', bookSlug));
  const bookData = bookSnap.data();
  if (!bookSnap.exists() || !bookData || bookData.published !== true) {
    return null;
  }
  const sampleCount = Number(bookData.samplePageCount ?? 0);
  if (sampleCount <= 0) return [];

  const q = query(
    collection(db, 'books', bookSlug, 'previewPages'),
    where('pageNumber', '<=', sampleCount),
    orderBy('pageNumber', 'asc'),
    limit(sampleCount),
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;

  return snap.docs.map((d) => {
    const p = d.data();
    const blocks: StoryBlock[] | undefined = Array.isArray(p.blocks)
      ? p.blocks
          .filter((b): b is { text: string; speaker?: string } => Boolean(b && typeof b === 'object' && typeof (b as { text?: unknown }).text === 'string'))
          .map((b) => (typeof b.speaker === 'string' && b.speaker.trim() ? { text: b.text, speaker: b.speaker.trim() } : { text: b.text }))
      : undefined;
    return {
      pageNumber: Number(p.pageNumber),
      chapterId: typeof p.chapterId === 'string' ? p.chapterId : undefined,
      chapterTitle: typeof p.chapterTitle === 'string' ? p.chapterTitle : undefined,
      sectionLabel: typeof p.sectionLabel === 'string' ? p.sectionLabel : undefined,
      hindiTitle: String(p.hindiTitle || ''),
      englishSubtitle: typeof p.englishSubtitle === 'string' ? p.englishSubtitle : undefined,
      blocks,
      hindiText: String(p.hindiText || ''),
      image: String(p.imagePath || ''),
      mobileImage: typeof p.mobileImagePath === 'string' ? p.mobileImagePath : undefined,
      vignetteImage: typeof p.vignetteImagePath === 'string' ? p.vignetteImagePath : undefined,
      alt: String(p.altText || ''),
    };
  });
}

/**
 * Creates/updates the user profile doc strictly under `users/{uid}` without ever
 * writing or modifying sensitive `role` or `disabled` fields from the client.
 */
export async function ensureUserProfileDoc(db: Firestore, user: User): Promise<void> {
  const userRef = doc(db, 'users', user.uid);
  const existing = await getDoc(userRef);
  const nowIso = new Date().toISOString();
  const displayName =
    user.displayName?.trim() || (user.email ? user.email.split('@')[0] : 'Reader');

  if (!existing.exists()) {
    await setDoc(userRef, {
      uid: user.uid,
      email: user.email ?? '',
      displayName,
      photoURL: user.photoURL ?? null,
      emailVerified: Boolean(user.emailVerified),
      role: 'reader',
      disabled: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      lastLoginAt: nowIso,
    });
  } else {
    await updateDoc(userRef, {
      email: user.email ?? '',
      displayName,
      photoURL: user.photoURL ?? null,
      emailVerified: Boolean(user.emailVerified),
      updatedAt: nowIso,
      lastLoginAt: nowIso,
    });
  }
}

export async function fetchUserAccountSnapshot(
  db: Firestore,
  user: User,
): Promise<UserAccountSnapshot> {
  const uid = user.uid;

  const [profileSnap, ordersSnap, entSnap, librarySnap, wishlistSnap, progressSnap, bookmarksSnap] =
    await Promise.all([
      getDoc(doc(db, 'users', uid)),
      getDocs(query(collection(db, 'orders'), where('uid', '==', uid), orderBy('createdAt', 'desc'))),
      getDocs(collection(db, 'users', uid, 'entitlements')),
      getDocs(collection(db, 'users', uid, 'library')).catch(() => ({ docs: [] })),
      getDocs(query(collection(db, 'users', uid, 'wishlist'), orderBy('addedAt', 'desc'))),
      getDocs(collection(db, 'users', uid, 'readingProgress')),
      getDocs(collection(db, 'users', uid, 'bookmarks')),
    ]);

  const pData = profileSnap.data();
  const profile: UserProfileRecord | null = profileSnap.exists() && pData
    ? {
        uid,
        email: typeof pData.email === 'string' ? pData.email : user.email,
        displayName:
          (typeof pData.displayName === 'string' && pData.displayName.trim()) ||
          user.displayName ||
          'Reader',
        photoURL: typeof pData.photoURL === 'string' ? pData.photoURL : user.photoURL,
        emailVerified: Boolean(user.emailVerified || pData.emailVerified),
        role: parseClientRole(pData.role),
        disabled: Boolean(pData.disabled),
      }
    : {
        uid,
        email: user.email,
        displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'Reader'),
        photoURL: user.photoURL,
        emailVerified: Boolean(user.emailVerified),
        role: 'reader',
        disabled: false,
      };

  const orders: OrderRecord[] = ordersSnap.docs.map((d) => {
    const row = d.data();
    return {
      id: d.id,
      bookId: String(row.bookId || row.bookSlug || ''),
      bookSlug: String(row.bookSlug || row.bookId || ''),
      bookTitle: String(row.bookTitle || 'Chitrayan Edition'),
      amountPaise: Number(row.amountPaise || 0),
      currency: 'INR',
      status: mapDbOrderStatus(String(row.status || 'pending')),
      providerOrderId: typeof row.providerOrderId === 'string' ? row.providerOrderId : null,
      providerPaymentId: typeof row.providerPaymentId === 'string' ? row.providerPaymentId : null,
      receipt: String(row.receipt || ''),
      failureReason: typeof row.failureReason === 'string' ? row.failureReason : null,
      createdAtIso: normalizeIsoDate(row.createdAt),
      paidAtIso: row.paidAt ? normalizeIsoDate(row.paidAt) : null,
      refundedAtIso: row.refundedAt ? normalizeIsoDate(row.refundedAt) : null,
    };
  });

  const entitlements: Record<string, EntitlementRecord> = {};
  for (const d of entSnap.docs) {
    const row = d.data();
    const slug = String(row.bookSlug || row.bookId || d.id);
    entitlements[slug] = {
      bookId: String(row.bookId || d.id),
      bookSlug: slug,
      orderId: String(row.orderId || ''),
      status: row.status === 'active' && !row.revokedAt ? 'active' : 'revoked',
      grantedAtIso: normalizeIsoDate(row.grantedAt),
      revokedAtIso: row.revokedAt ? normalizeIsoDate(row.revokedAt) : null,
      revokeReason: typeof row.revokeReason === 'string' ? row.revokeReason : null,
    };
  }

  const librarySlugs = librarySnap.docs.map((d) => String(d.data().bookSlug || d.id));
  const wishlistSlugs = wishlistSnap.docs.map((d) => String(d.data().bookSlug || d.id));

  const progressByBook: Record<string, BookProgressRecord> = {};
  for (const d of progressSnap.docs) {
    const row = d.data();
    const slug = String(row.bookSlug || row.bookId || d.id);
    progressByBook[slug] = {
      lastPage: Number(row.lastPage) || 1,
      totalPages: Number(row.totalPages) || 27,
      updatedAtIso: normalizeIsoDate(row.updatedAt),
    };
  }

  const bookmarksByBook: Record<string, number[]> = {};
  for (const d of bookmarksSnap.docs) {
    const row = d.data();
    const slug = String(row.bookSlug || row.bookId || '');
    if (!slug) continue;
    const list = bookmarksByBook[slug] ?? [];
    list.push(Number(row.pageNumber));
    bookmarksByBook[slug] = Array.from(new Set(list)).sort((a, b) => a - b);
  }

  return {
    profile,
    orders,
    entitlements,
    librarySlugs,
    wishlistSlugs,
    progressByBook,
    bookmarksByBook,
  };
}

export async function apiSyncSession(idToken: string): Promise<{
  ok: boolean;
  isNewUser?: boolean;
  librarySlugs?: string[];
}> {
  const res = await fetchJsonSafe<{
    ok: true;
    isNewUser?: boolean;
    librarySlugs?: string[];
  }>('/api/auth/session', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  return res.ok
    ? {
        ok: true,
        isNewUser: Boolean(res.isNewUser),
        librarySlugs: Array.isArray(res.librarySlugs) ? res.librarySlugs : [],
      }
    : { ok: false };
}

export async function apiAddBookToLibrary(
  idToken: string,
  bookSlug: string,
): Promise<{ ok: true; bookSlug: string } | ApiErrorResult> {
  return fetchJsonSafe<{ ok: true; bookSlug: string }>('/api/store?action=library-add', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ bookSlug }),
  });
}

export async function apiSaveReaderProgress(
  idToken: string,
  payload: { bookSlug: string; pageNumber: number; addReadingSeconds?: number },
): Promise<{ ok: true; bookSlug: string; lastPage: number } | ApiErrorResult> {
  return fetchJsonSafe<{ ok: true; bookSlug: string; lastPage: number }>('/api/reader/pages', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ action: 'progress', ...payload }),
  });
}

export async function apiToggleReaderBookmark(
  idToken: string,
  bookSlug: string,
  pageNumber: number,
): Promise<{ ok: true; bookmarked: boolean; pageNumber: number } | ApiErrorResult> {
  return fetchJsonSafe<{ ok: true; bookmarked: boolean; pageNumber: number }>('/api/reader/pages', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ action: 'bookmark', bookSlug, pageNumber }),
  });
}

export async function apiDeleteAccount(
  idToken: string,
): Promise<{ ok: true; deletedUid: string } | ApiErrorResult> {
  return fetchJsonSafe<{ ok: true; deletedUid: string }>('/api/account/delete', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
}

export async function apiCreateOrder(
  idToken: string,
  bookSlug: string,
  signal?: AbortSignal,
  couponCode?: string,
): Promise<CreateOrderSuccess | ApiErrorResult> {
  return fetchJsonSafe<CreateOrderSuccess>('/api/checkout/create-order', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(couponCode ? { bookSlug, couponCode } : { bookSlug }),
    signal,
  });
}

export async function apiVerifyPayment(
  idToken: string,
  payload: {
    orderId: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  },
  signal?: AbortSignal,
): Promise<VerifyPaymentSuccess | ApiErrorResult> {
  return fetchJsonSafe<VerifyPaymentSuccess>('/api/checkout/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
    signal,
  });
}

export async function apiCancelOrder(
  idToken: string,
  orderId: string,
  reason?: string,
  signal?: AbortSignal,
): Promise<{ ok: true; orderId: string; status: string } | ApiErrorResult> {
  return fetchJsonSafe<{ ok: true; orderId: string; status: string }>('/api/checkout/cancel', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ orderId, reason }),
    signal,
  });
}

export async function apiReconcileOrder(
  idToken: string,
  orderId: string,
  signal?: AbortSignal,
): Promise<
  { ok: true; orderId: string; status: string; entitlementActive: boolean } | ApiErrorResult
> {
  return fetchJsonSafe<{ ok: true; orderId: string; status: string; entitlementActive: boolean }>(
    '/api/checkout/reconcile',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ orderId }),
      signal,
    },
  );
}

export async function apiFetchReaderPages(
  idToken: string | null,
  bookSlug: string,
  signal?: AbortSignal,
): Promise<ReaderPagesSuccess | ApiErrorResult> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (idToken) headers.Authorization = `Bearer ${idToken}`;
  return fetchJsonSafe<ReaderPagesSuccess>(
    `/api/reader/pages?slug=${encodeURIComponent(bookSlug)}`,
    {
      method: 'GET',
      headers,
      cache: 'no-store',
      signal,
    },
  );
}

export async function apiFetchDownloadUrl(
  idToken: string,
  bookSlug: string,
  signal?: AbortSignal,
): Promise<DownloadUrlSuccess | ApiErrorResult> {
  return fetchJsonSafe<DownloadUrlSuccess>(
    `/api/reader/pages?slug=${encodeURIComponent(bookSlug)}&mode=download`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      cache: 'no-store',
      signal,
    },
  );
}

export async function apiFetchAdminOverview(
  idToken: string,
  signal?: AbortSignal,
): Promise<AdminOverviewSuccess | ApiErrorResult> {
  return fetchJsonSafe<AdminOverviewSuccess>('/api/admin/overview', {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    cache: 'no-store',
    signal,
  });
}

export async function apiAdminUpsertBook(
  idToken: string,
  payload: Record<string, unknown>,
): Promise<{ ok: true; book: Record<string, unknown> } | ApiErrorResult> {
  return fetchJsonSafe<{ ok: true; book: Record<string, unknown> }>('/api/admin/books', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });
}

export async function apiAdminUpsertChapter(
  idToken: string,
  payload: Record<string, unknown>,
): Promise<{ ok: true; tier: string; chapter: Record<string, unknown> } | ApiErrorResult> {
  return fetchJsonSafe<{ ok: true; tier: string; chapter: Record<string, unknown> }>(
    '/api/admin/chapters',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    },
  );
}

export async function apiAdminUpdateUser(
  idToken: string,
  payload: { targetUid: string; role?: AccountRole; disabled?: boolean },
): Promise<{ ok: true; targetUid: string } | ApiErrorResult> {
  return fetchJsonSafe<{ ok: true; targetUid: string }>('/api/admin/users', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });
}
