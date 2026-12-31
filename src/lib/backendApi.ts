import type { SupabaseClient } from '@supabase/supabase-js';
import type { BookItem, CollectionId, GalleryItem } from '../data/books';
import type { StorySpreadPage } from '../data/samplePages';

export type AccountRole = 'reader' | 'admin';

export type OrderStatus =
  | 'confirmed'
  | 'pending'
  | 'failed'
  | 'cancelled'
  | 'refunded'
  | 'disputed';

export interface UserProfileRecord {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  role: AccountRole;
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

export interface BookProgressRecord {
  lastPage: number;
  totalPages: number;
  updatedAtIso: string;
}

export interface UserAccountSnapshot {
  profile: UserProfileRecord | null;
  orders: OrderRecord[];
  entitlements: Record<string, EntitlementRecord>;
  wishlistSlugs: string[];
  progressByBook: Record<string, BookProgressRecord>;
  bookmarksByBook: Record<string, number[]>;
}

export interface BackendHealthStatus {
  ok: boolean;
  supabaseConfigured: boolean;
  razorpayConfigured: boolean;
  webhookConfigured: boolean;
  razorpayMode: 'test' | 'live' | 'unconfigured';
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
  signedUrlExpiresInSeconds: number;
  pages: ReaderPageItem[];
}

export interface DownloadUrlSuccess {
  ok: true;
  bookSlug: string;
  downloadUrl: string;
  expiresInSeconds: number;
}

export interface AdminOverviewSuccess {
  ok: true;
  stats: {
    booksCount: number;
    paidOrdersCount: number;
    activeEntitlementsCount: number;
  };
  recentEvents: Array<{
    id: string;
    event_type: string;
    status: string;
    amount_paise: number | null;
    currency: string | null;
    created_at: string;
  }>;
}

interface RawBookRow {
  id: string;
  slug: string;
  sku: string;
  title: string;
  hindi_title: string | null;
  collection: string;
  language: string;
  total_pages: number;
  sample_page_count: number;
  format: string;
  checkout_format_label: string;
  price_paise: number | null;
  availability: 'available' | 'coming_soon';
  synopsis: string;
  about_paragraphs: string[];
  cover_image: string;
  cover_portrait_image: string;
  hero_image: string | null;
  hero_mobile_image: string | null;
  wishlist_image: string;
  shoreline_image: string | null;
  gallery: GalleryItem[];
  search_keywords: string[];
}

interface RawPreviewRow {
  page_number: number;
  hindi_title: string;
  english_subtitle: string | null;
  hindi_text: string;
  image_path: string;
  mobile_image_path: string | null;
  vignette_image_path: string | null;
  alt_text: string;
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

function mapBookRow(row: RawBookRow): BookItem {
  return {
    id: row.id,
    slug: row.slug,
    sku: row.sku,
    title: row.title,
    hindiTitle: row.hindi_title ?? undefined,
    collection: row.collection as CollectionId,
    language: 'Hindi',
    totalPages: row.total_pages,
    samplePageCount: row.sample_page_count,
    format: 'Illustrated PDF',
    checkoutFormatLabel: row.checkout_format_label,
    pricePaise: row.price_paise,
    availability: row.availability,
    synopsis: row.synopsis,
    aboutParagraphs: Array.isArray(row.about_paragraphs) ? row.about_paragraphs : [],
    coverImage: row.cover_image,
    coverPortraitImage: row.cover_portrait_image,
    heroImage: row.hero_image ?? undefined,
    heroMobileImage: row.hero_mobile_image ?? undefined,
    wishlistImage: row.wishlist_image,
    shorelineImage: row.shoreline_image ?? undefined,
    gallery: Array.isArray(row.gallery) ? row.gallery : [],
    searchKeywords: Array.isArray(row.search_keywords) ? row.search_keywords : [],
  };
}

async function fetchJsonSafe<T>(
  url: string,
  init: RequestInit,
): Promise<T | ApiErrorResult> {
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
      return {
        ok: false,
        status: 499,
        code: 'ABORTED',
        message: 'Request cancelled.',
      };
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
      supabaseConfigured: false,
      razorpayConfigured: false,
      webhookConfigured: false,
      razorpayMode: 'unconfigured',
    };
  }
  return res;
}

export async function fetchPublicBooks(supabase: SupabaseClient): Promise<BookItem[] | null> {
  const { data, error } = await supabase
    .from('books')
    .select(
      'id, slug, sku, title, hindi_title, collection, language, total_pages, sample_page_count, format, checkout_format_label, price_paise, availability, synopsis, about_paragraphs, cover_image, cover_portrait_image, hero_image, hero_mobile_image, wishlist_image, shoreline_image, gallery, search_keywords',
    )
    .eq('is_published', true);

  if (error || !data || data.length === 0) {
    return null;
  }

  return (data as RawBookRow[]).map(mapBookRow);
}

export async function fetchPublicPreviewPages(
  supabase: SupabaseClient,
  bookSlug: string,
): Promise<StorySpreadPage[] | null> {
  const { data: bookRow, error: bookErr } = await supabase
    .from('books')
    .select('id, sample_page_count')
    .eq('slug', bookSlug)
    .eq('is_published', true)
    .maybeSingle();

  if (bookErr || !bookRow) {
    return null;
  }

  const { data: pages, error } = await supabase
    .from('book_preview_pages')
    .select(
      'page_number, hindi_title, english_subtitle, hindi_text, image_path, mobile_image_path, vignette_image_path, alt_text',
    )
    .eq('book_id', bookRow.id)
    .lte('page_number', bookRow.sample_page_count)
    .order('page_number', { ascending: true });

  if (error || !pages || pages.length === 0) {
    return null;
  }

  return (pages as RawPreviewRow[]).map((p) => ({
    pageNumber: p.page_number,
    hindiTitle: p.hindi_title,
    englishSubtitle: p.english_subtitle ?? undefined,
    hindiText: p.hindi_text,
    image: p.image_path,
    mobileImage: p.mobile_image_path ?? undefined,
    vignetteImage: p.vignette_image_path ?? undefined,
    alt: p.alt_text,
  }));
}

interface JoinedBookRef {
  slug?: string;
  title?: string;
  total_pages?: number;
}

function unwrapBookRef(rel: unknown): JoinedBookRef | null {
  if (!rel) return null;
  if (Array.isArray(rel)) return (rel[0] as JoinedBookRef) ?? null;
  return rel as JoinedBookRef;
}

export async function fetchUserAccountSnapshot(
  supabase: SupabaseClient,
  userId: string,
): Promise<UserAccountSnapshot> {
  const [profileRes, ordersRes, entitlementsRes, wishlistsRes, progressRes, bookmarksRes] =
    await Promise.all([
      supabase
        .from('profiles')
        .select('id, display_name, avatar_url, role')
        .eq('id', userId)
        .maybeSingle(),
      supabase
        .from('orders')
        .select(
          'id, book_id, amount_paise, currency, status, provider_order_id, receipt, failure_reason, paid_at, refunded_at, created_at, books(slug, title)',
        )
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
      supabase
        .from('entitlements')
        .select('book_id, order_id, status, granted_at, revoked_at, revoke_reason, books(slug)')
        .eq('user_id', userId),
      supabase
        .from('wishlists')
        .select('book_id, books(slug)')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
      supabase
        .from('reading_progress')
        .select('book_id, last_page, updated_at, books(slug, total_pages)')
        .eq('user_id', userId),
      supabase
        .from('bookmarks')
        .select('book_id, page_number, books(slug)')
        .eq('user_id', userId)
        .order('page_number', { ascending: true }),
    ]);

  const firstError =
    profileRes.error ||
    ordersRes.error ||
    entitlementsRes.error ||
    wishlistsRes.error ||
    progressRes.error ||
    bookmarksRes.error;

  if (firstError) {
    throw new Error(firstError.message);
  }

  const profile: UserProfileRecord | null = profileRes.data
    ? {
        id: profileRes.data.id as string,
        displayName: (profileRes.data.display_name as string) || 'Reader',
        avatarUrl: (profileRes.data.avatar_url as string | null) ?? null,
        role: profileRes.data.role === 'admin' ? 'admin' : 'reader',
      }
    : null;

  const orders: OrderRecord[] = (ordersRes.data ?? []).map((row) => {
    const book = unwrapBookRef(row.books);
    return {
      id: row.id as string,
      bookId: row.book_id as string,
      bookSlug: book?.slug || '',
      bookTitle: book?.title || 'Chitrayan Edition',
      amountPaise: Number(row.amount_paise),
      currency: 'INR',
      status: mapDbOrderStatus(String(row.status)),
      providerOrderId: (row.provider_order_id as string | null) ?? null,
      receipt: String(row.receipt || ''),
      failureReason: (row.failure_reason as string | null) ?? null,
      createdAtIso: String(row.created_at),
      paidAtIso: (row.paid_at as string | null) ?? null,
      refundedAtIso: (row.refunded_at as string | null) ?? null,
    };
  });

  const entitlements: Record<string, EntitlementRecord> = {};
  for (const row of entitlementsRes.data ?? []) {
    const book = unwrapBookRef(row.books);
    if (!book?.slug) continue;
    entitlements[book.slug] = {
      bookId: row.book_id as string,
      bookSlug: book.slug,
      orderId: row.order_id as string,
      status: row.status === 'active' && !row.revoked_at ? 'active' : 'revoked',
      grantedAtIso: String(row.granted_at),
      revokedAtIso: (row.revoked_at as string | null) ?? null,
      revokeReason: (row.revoke_reason as string | null) ?? null,
    };
  }

  const wishlistSlugs: string[] = [];
  for (const row of wishlistsRes.data ?? []) {
    const book = unwrapBookRef(row.books);
    if (book?.slug) wishlistSlugs.push(book.slug);
  }

  const progressByBook: Record<string, BookProgressRecord> = {};
  for (const row of progressRes.data ?? []) {
    const book = unwrapBookRef(row.books);
    if (!book?.slug) continue;
    progressByBook[book.slug] = {
      lastPage: Number(row.last_page) || 1,
      totalPages: Number(book.total_pages) || 10,
      updatedAtIso: String(row.updated_at),
    };
  }

  const bookmarksByBook: Record<string, number[]> = {};
  for (const row of bookmarksRes.data ?? []) {
    const book = unwrapBookRef(row.books);
    if (!book?.slug) continue;
    const list = bookmarksByBook[book.slug] ?? [];
    list.push(Number(row.page_number));
    bookmarksByBook[book.slug] = Array.from(new Set(list)).sort((a, b) => a - b);
  }

  return {
    profile,
    orders,
    entitlements,
    wishlistSlugs,
    progressByBook,
    bookmarksByBook,
  };
}

export async function apiCreateOrder(
  accessToken: string,
  bookSlug: string,
  signal?: AbortSignal,
): Promise<CreateOrderSuccess | ApiErrorResult> {
  return fetchJsonSafe<CreateOrderSuccess>('/api/checkout/create-order', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ bookSlug }),
    signal,
  });
}

export async function apiVerifyPayment(
  accessToken: string,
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
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
    signal,
  });
}

export async function apiCancelOrder(
  accessToken: string,
  orderId: string,
  reason?: string,
  signal?: AbortSignal,
): Promise<{ ok: true; orderId: string; status: string } | ApiErrorResult> {
  return fetchJsonSafe<{ ok: true; orderId: string; status: string }>('/api/checkout/cancel', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ orderId, reason }),
    signal,
  });
}

export async function apiReconcileOrder(
  accessToken: string,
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
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ orderId }),
      signal,
    },
  );
}

export async function apiFetchReaderPages(
  accessToken: string,
  bookSlug: string,
  signal?: AbortSignal,
): Promise<ReaderPagesSuccess | ApiErrorResult> {
  return fetchJsonSafe<ReaderPagesSuccess>(
    `/api/reader/pages?slug=${encodeURIComponent(bookSlug)}`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      cache: 'no-store',
      signal,
    },
  );
}

export async function apiFetchDownloadUrl(
  accessToken: string,
  bookSlug: string,
  signal?: AbortSignal,
): Promise<DownloadUrlSuccess | ApiErrorResult> {
  return fetchJsonSafe<DownloadUrlSuccess>(
    `/api/reader/pages?slug=${encodeURIComponent(bookSlug)}&mode=download`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      cache: 'no-store',
      signal,
    },
  );
}

export async function apiFetchAdminOverview(
  accessToken: string,
  signal?: AbortSignal,
): Promise<AdminOverviewSuccess | ApiErrorResult> {
  return fetchJsonSafe<AdminOverviewSuccess>('/api/admin/overview', {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    cache: 'no-store',
    signal,
  });
}
