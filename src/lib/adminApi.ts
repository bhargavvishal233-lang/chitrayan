import { type AccountRole, type AdminOverviewSuccess, type ApiErrorResult, fetchJsonSafe } from './backendApi';

export type DateRangePreset = 'today' | '7d' | '30d' | '90d' | 'all' | 'custom';

export interface StoryPageDraft {
  pageId: string;
  pageNumber: number;
  tier: 'preview' | 'protected';
  chapterId: string | null;
  chapterTitle: string;
  sectionLabel?: string | null;
  hindiTitle: string;
  englishSubtitle: string | null;
  blocks?: Array<{ text: string; speaker?: string }>;
  hindiText: string;
  englishText: string | null;
  characterName: string | null;
  characterDialogue: string | null;
  imagePath: string | null;
  previewUrl?: string | null;
  secondaryImagePath: string | null;
  assetFileName: string | null;
  pdfFileName: string | null;
  vignetteImagePath: string | null;
  altText: string;
  decorativeElement: 'none' | 'botanical' | 'swash' | 'tape' | 'waves';
  layout: 'classic-spread' | 'image-top' | 'dialogue-focus' | 'epilogue';
  typography: 'serif-balanced' | 'large-devanagari' | 'compact';
  audioAssetPath: string | null;
}

export interface ChapterDraftItem {
  chapterId: string;
  order: number;
  title: string;
  hindiTitle: string;
  startPage: number;
  endPage: number;
}

export interface MediaAssetItem {
  id: string;
  tier: 'public' | 'protected';
  folder: string;
  fileName: string;
  publicOrApiPath: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  sha256: string;
  altText: string;
  duplicateCount: number;
  isUnused: boolean;
  updatedAt: string | null;
}

export interface SiteContentData {
  featuredBookSlug: string;
  heroEyebrowOverride: string | null;
  heroSubtitleOverride: string | null;
  announcementEnabled: boolean;
  announcementText: string;
  announcementLink: string | null;
  collections: Array<{
    id: 'Ramayana' | 'Mahabharata' | 'Krishna';
    title: string;
    description: string;
    image: string;
  }>;
  recommendedBookSlugs: string[];
  featuredIllustrations: Array<{ id: string; title: string; image: string; caption: string }>;
  faqs: Array<{ id: string; question: string; answer: string }>;
  supportEmail: string;
  aboutHeading: string;
  aboutBody: string;
  socialLinks: {
    instagram: string;
    youtube: string;
    x: string;
  };
  freeLaunchMode?: boolean;
  requireRegistrationForFullRead?: boolean;
  freeAccessEndingNotice?: string | null;
  updatedAt?: string;
}

export const DEFAULT_STOREFRONT_CONTENT: SiteContentData = {
  featuredBookSlug: 'samudra-ke-us-paar',
  heroEyebrowOverride: null,
  heroSubtitleOverride: null,
  announcementEnabled: false,
  announcementText: '',
  announcementLink: null,
  collections: [
    {
      id: 'Ramayana',
      title: 'Ramayana',
      description: 'Courage, devotion, and ancient voyages across the southern sea.',
      image: '/art/collection-ramayana.webp',
    },
    {
      id: 'Mahabharata',
      title: 'Mahabharata',
      description: 'Timeless focus, duty, and luminous sketchbook tales.',
      image: '/art/collection-mahabharata.webp',
    },
    {
      id: 'Krishna',
      title: 'Krishna',
      description: 'Playful childhood wonder along the banks of Yamuna.',
      image: '/art/collection-krishna.webp',
    },
  ],
  recommendedBookSlugs: ['samudra-ke-us-paar', 'arjuns-aim', 'little-krishna', 'the-forest-exile'],
  featuredIllustrations: [],
  faqs: [
    {
      id: 'preview',
      question: 'How do free previews work?',
      answer:
        'Every available story offers public sample pages (pages 1–3 for Samudra Ke Us Paar) without requiring sign-in.',
    },
    {
      id: 'reading',
      question: 'Where do unlocked books live?',
      answer:
        'Once payment is verified, stories unlock permanently under your signed-in account in My Books with per-account reading progress and bookmarks stored securely in Cloud Firestore.',
    },
    {
      id: 'pending',
      question: 'What if an order stays pending?',
      answer: 'Open Orders and select Check status rather than placing a duplicate order.',
    },
    {
      id: 'support',
      question: 'How do I contact support?',
      answer:
        'Visit the Contact page and share your order reference ID only—never share card, UPI PIN, or OTP details.',
    },
  ],
  supportEmail: 'support@chitrayan.example',
  aboutHeading: 'Hand-illustrated mythic storybooks in an ancient sketchbook tradition',
  aboutBody:
    'Chitrayan brings timeless Indian epics into intimate illustrated Hindi digital editions crafted with sepia ink crosshatching and warm watercolor washes.',
  socialLinks: { instagram: '', youtube: '', x: '' },
};

function authHeaders(idToken: string): Record<string, string> {
  return {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    Authorization: `Bearer ${idToken}`,
  };
}

export async function adminVerifySession(
  idToken: string,
  signal?: AbortSignal,
): Promise<{ ok: true; uid: string; role: AccountRole; emailVerified: boolean } | ApiErrorResult> {
  return fetchJsonSafe<{ ok: true; uid: string; role: AccountRole; emailVerified: boolean }>(
    '/api/admin/session',
    {
      method: 'GET',
      headers: { Accept: 'application/json', Authorization: `Bearer ${idToken}` },
      cache: 'no-store',
      signal,
    },
  );
}

export async function adminFetchOverview(
  idToken: string,
  params?: { range?: DateRangePreset; from?: string; to?: string },
  signal?: AbortSignal,
): Promise<AdminOverviewSuccess | ApiErrorResult> {
  const sp = new URLSearchParams();
  if (params?.range) sp.set('range', params.range);
  if (params?.from) sp.set('from', params.from);
  if (params?.to) sp.set('to', params.to);
  const qs = sp.toString() ? `?${sp.toString()}` : '';
  return fetchJsonSafe<AdminOverviewSuccess>(`/api/admin/overview${qs}`, {
    method: 'GET',
    headers: { Accept: 'application/json', Authorization: `Bearer ${idToken}` },
    cache: 'no-store',
    signal,
  });
}

export async function adminGetBookDetails(idToken: string, slug: string) {
  return fetchJsonSafe<{
    ok: true;
    book: Record<string, unknown> | null;
    versions: Array<Record<string, unknown>>;
    hasExistingPurchasesOrOrders: boolean;
  }>(`/api/admin/books?slug=${encodeURIComponent(slug)}`, {
    method: 'GET',
    headers: { Accept: 'application/json', Authorization: `Bearer ${idToken}` },
    cache: 'no-store',
  });
}

export async function adminBookAction(idToken: string, payload: Record<string, unknown>) {
  return fetchJsonSafe<{ ok: true; book?: Record<string, unknown> }>('/api/admin/books', {
    method: 'POST',
    headers: authHeaders(idToken),
    body: JSON.stringify(payload),
  });
}

export async function adminDeleteBook(idToken: string, slug: string) {
  return fetchJsonSafe<{ ok: true; deletedSlug: string }>(
    `/api/admin/books?slug=${encodeURIComponent(slug)}`,
    {
      method: 'DELETE',
      headers: { Accept: 'application/json', Authorization: `Bearer ${idToken}` },
    },
  );
}

export async function adminGetStoryDraft(idToken: string, bookSlug: string) {
  return fetchJsonSafe<{
    ok: true;
    bookSlug: string;
    book: Record<string, unknown> | null;
    hasSavedDraft: boolean;
    pages: StoryPageDraft[];
    chapters: ChapterDraftItem[];
    snapshots?: Array<{
      snapshotId: string;
      createdAt: string;
      actorUid: string;
      reason: string;
      pageCount: number;
    }>;
  }>(`/api/admin/story?bookSlug=${encodeURIComponent(bookSlug)}`, {
    method: 'GET',
    headers: { Accept: 'application/json', Authorization: `Bearer ${idToken}` },
    cache: 'no-store',
  });
}

export async function adminStoryAction(idToken: string, payload: Record<string, unknown>) {
  return fetchJsonSafe<{
    ok: true;
    pages?: StoryPageDraft[];
    chapters?: ChapterDraftItem[];
    preview?: Record<string, unknown>;
    plan?: Record<string, unknown>;
    published?: boolean;
    appliedToDraft?: boolean;
  }>('/api/admin/story', {
    method: 'POST',
    headers: authHeaders(idToken),
    body: JSON.stringify(payload),
  });
}

export async function adminGetMedia(idToken: string) {
  return fetchJsonSafe<{
    ok: true;
    capabilities: Record<string, unknown>;
    assets: MediaAssetItem[];
    summary: Record<string, number>;
  }>('/api/admin/media', {
    method: 'GET',
    headers: { Accept: 'application/json', Authorization: `Bearer ${idToken}` },
    cache: 'no-store',
  });
}

export async function adminMediaAction(idToken: string, payload: Record<string, unknown>) {
  return fetchJsonSafe<{ ok: true; asset?: MediaAssetItem }>('/api/admin/media', {
    method: 'POST',
    headers: authHeaders(idToken),
    body: JSON.stringify(payload),
  });
}

export async function adminGetUsers(
  idToken: string,
  params?: { q?: string; role?: string; status?: string },
) {
  const sp = new URLSearchParams();
  if (params?.q) sp.set('q', params.q);
  if (params?.role) sp.set('role', params.role);
  if (params?.status) sp.set('status', params.status);
  const qs = sp.toString() ? `?${sp.toString()}` : '';
  return fetchJsonSafe<{ ok: true; users: Array<Record<string, unknown>> }>(
    `/api/admin/users${qs}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json', Authorization: `Bearer ${idToken}` },
      cache: 'no-store',
    },
  );
}

export async function adminGetUserDetail(idToken: string, uid: string) {
  return fetchJsonSafe<{
    ok: true;
    user: Record<string, unknown>;
    entitlements: Array<Record<string, unknown>>;
    orders: Array<Record<string, unknown>>;
    readingProgress: Array<Record<string, unknown>>;
    bookmarksCount: number;
    wishlistCount: number;
  }>(`/api/admin/users?uid=${encodeURIComponent(uid)}`, {
    method: 'GET',
    headers: { Accept: 'application/json', Authorization: `Bearer ${idToken}` },
    cache: 'no-store',
  });
}

export async function adminUpdateUser(
  idToken: string,
  payload: { targetUid: string; role?: AccountRole; disabled?: boolean },
) {
  return fetchJsonSafe<{ ok: true; targetUid: string }>('/api/admin/users', {
    method: 'PATCH',
    headers: authHeaders(idToken),
    body: JSON.stringify(payload),
  });
}

export async function adminUserPostAction(idToken: string, payload: Record<string, unknown>) {
  return fetchJsonSafe<{ ok: true; message?: string; emailDispatched?: boolean }>(
    '/api/admin/users',
    {
      method: 'POST',
      headers: authHeaders(idToken),
      body: JSON.stringify(payload),
    },
  );
}

export async function adminGetOrders(
  idToken: string,
  params?: { status?: string; q?: string },
) {
  const sp = new URLSearchParams();
  if (params?.status) sp.set('status', params.status);
  if (params?.q) sp.set('q', params.q);
  const qs = sp.toString() ? `?${sp.toString()}` : '';
  return fetchJsonSafe<{ ok: true; orders: Array<Record<string, unknown>> }>(
    `/api/admin/orders${qs}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json', Authorization: `Bearer ${idToken}` },
      cache: 'no-store',
    },
  );
}

export async function adminGetOrderDetail(idToken: string, orderId: string) {
  return fetchJsonSafe<{
    ok: true;
    order: Record<string, unknown>;
    customer: Record<string, unknown> | null;
    events: Array<Record<string, unknown>>;
  }>(`/api/admin/orders?orderId=${encodeURIComponent(orderId)}`, {
    method: 'GET',
    headers: { Accept: 'application/json', Authorization: `Bearer ${idToken}` },
    cache: 'no-store',
  });
}

export async function adminOrderAction(idToken: string, payload: Record<string, unknown>) {
  return fetchJsonSafe<{ ok: true; orderId: string; status: string }>('/api/admin/orders', {
    method: 'POST',
    headers: authHeaders(idToken),
    body: JSON.stringify(payload),
  });
}

export async function adminGetCoupons(idToken: string) {
  return fetchJsonSafe<{
    ok: true;
    coupons: Array<Record<string, unknown>>;
    recentRedemptions: Array<Record<string, unknown>>;
  }>('/api/admin/coupons', {
    method: 'GET',
    headers: { Accept: 'application/json', Authorization: `Bearer ${idToken}` },
    cache: 'no-store',
  });
}

export async function adminSaveCoupon(idToken: string, payload: Record<string, unknown>) {
  return fetchJsonSafe<{ ok: true; coupon: Record<string, unknown> }>('/api/admin/coupons', {
    method: 'POST',
    headers: authHeaders(idToken),
    body: JSON.stringify(payload),
  });
}

export async function adminToggleCoupon(idToken: string, code: string, active: boolean) {
  return fetchJsonSafe<{ ok: true; code: string; active: boolean }>('/api/admin/coupons', {
    method: 'PATCH',
    headers: authHeaders(idToken),
    body: JSON.stringify({ code, active }),
  });
}

export async function adminDeleteCoupon(idToken: string, code: string) {
  return fetchJsonSafe<{ ok: true; deletedCode: string }>(
    `/api/admin/coupons?code=${encodeURIComponent(code)}`,
    {
      method: 'DELETE',
      headers: { Accept: 'application/json', Authorization: `Bearer ${idToken}` },
    },
  );
}

export async function adminGetReviews(idToken: string) {
  return fetchJsonSafe<{ ok: true; reviews: Array<Record<string, unknown>> }>('/api/admin/reviews', {
    method: 'GET',
    headers: { Accept: 'application/json', Authorization: `Bearer ${idToken}` },
    cache: 'no-store',
  });
}

export async function adminModerateReview(idToken: string, payload: Record<string, unknown>) {
  return fetchJsonSafe<{ ok: true }>('/api/admin/reviews', {
    method: 'PATCH',
    headers: authHeaders(idToken),
    body: JSON.stringify(payload),
  });
}

export async function adminDeleteReview(idToken: string, reviewId: string) {
  return fetchJsonSafe<{ ok: true }>(
    `/api/admin/reviews?reviewId=${encodeURIComponent(reviewId)}`,
    {
      method: 'DELETE',
      headers: { Accept: 'application/json', Authorization: `Bearer ${idToken}` },
    },
  );
}

export async function adminGetContent(idToken: string) {
  return fetchJsonSafe<{
    ok: true;
    published: SiteContentData;
    draft: SiteContentData;
    hasUnpublishedDraft: boolean;
    history: Array<Record<string, unknown>>;
  }>('/api/admin/content', {
    method: 'GET',
    headers: { Accept: 'application/json', Authorization: `Bearer ${idToken}` },
    cache: 'no-store',
  });
}

export async function adminContentAction(idToken: string, payload: Record<string, unknown>) {
  return fetchJsonSafe<{ ok: true; published?: SiteContentData; draft?: SiteContentData }>(
    '/api/admin/content',
    {
      method: 'POST',
      headers: authHeaders(idToken),
      body: JSON.stringify(payload),
    },
  );
}

export async function adminGetSettings(idToken: string) {
  return fetchJsonSafe<{
    ok: true;
    viewerRole: AccountRole;
    ownerCount: number;
    ownerSetupPending: boolean;
    ownerSetupCommand: string;
    staffAccounts: Array<Record<string, unknown>>;
    settings: Record<string, unknown>;
    books?: Array<{
      slug: string;
      title: string;
      hindiTitle: string | null;
      availability: 'available' | 'coming_soon';
      published: boolean;
      accessMode: 'default' | 'free' | 'paid';
      effectivelyFree: boolean;
      pricePaise: number | null;
      samplePageCount: number;
      totalPages: number;
    }>;
    razorpayStatus: {
      configured: boolean;
      webhookConfigured: boolean;
      mode: string;
      paymentsActive?: boolean;
    };
    securityPosture?: {
      tokenRevocationCheck: boolean;
      recentAuthMaxAgeSeconds: number;
      adminIdleTimeoutMinutes: number;
      mfaEnforcedByServer: boolean;
      mfaNote: string;
    };
    storageCapabilities: Record<string, unknown>;
  }>('/api/admin/settings', {
    method: 'GET',
    headers: { Accept: 'application/json', Authorization: `Bearer ${idToken}` },
    cache: 'no-store',
  });
}

export async function adminSaveSettings(idToken: string, payload: Record<string, unknown>) {
  return fetchJsonSafe<{ ok: true; settings: Record<string, unknown> }>('/api/admin/settings', {
    method: 'POST',
    headers: authHeaders(idToken),
    body: JSON.stringify(payload),
  });
}

export async function adminGetAuditLogs(idToken: string, q = '') {
  const qs = q ? `?q=${encodeURIComponent(q)}` : '';
  return fetchJsonSafe<{ ok: true; auditLogs: Array<Record<string, unknown>> }>(
    `/api/admin/audit-logs${qs}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json', Authorization: `Bearer ${idToken}` },
      cache: 'no-store',
    },
  );
}

// Public / customer storefront helpers
export async function fetchStoreSiteContent(): Promise<SiteContentData> {
  const res = await fetchJsonSafe<{ ok: true; content: Partial<SiteContentData> }>('/api/store/site-content', {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok || !res.content) return DEFAULT_STOREFRONT_CONTENT;
  return {
    ...DEFAULT_STOREFRONT_CONTENT,
    ...res.content,
    recommendedBookSlugs: Array.isArray(res.content.recommendedBookSlugs)
      ? res.content.recommendedBookSlugs
      : DEFAULT_STOREFRONT_CONTENT.recommendedBookSlugs,
    collections: Array.isArray(res.content.collections)
      ? res.content.collections
      : DEFAULT_STOREFRONT_CONTENT.collections,
    faqs: Array.isArray(res.content.faqs)
      ? res.content.faqs
      : DEFAULT_STOREFRONT_CONTENT.faqs,
    socialLinks: {
      ...DEFAULT_STOREFRONT_CONTENT.socialLinks,
      ...(res.content.socialLinks || {}),
    },
  };
}

export async function fetchBookReviews(bookSlug: string) {
  return fetchJsonSafe<{
    ok: true;
    reviews: Array<Record<string, unknown>>;
    averageRating: number | null;
    totalReviews: number;
  }>(`/api/store/reviews?bookSlug=${encodeURIComponent(bookSlug)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
}

export async function submitBookReview(
  idToken: string,
  payload: { bookSlug: string; rating: number; comment: string },
) {
  return fetchJsonSafe<{ ok: true; review: Record<string, unknown> }>('/api/store/reviews', {
    method: 'POST',
    headers: authHeaders(idToken),
    body: JSON.stringify(payload),
  });
}

export async function previewCouponCode(idToken: string, bookSlug: string, code: string) {
  return fetchJsonSafe<{
    ok: true;
    evaluation: {
      valid: boolean;
      code: string;
      originalAmountPaise: number;
      discountPaise: number;
      finalAmountPaise: number;
    };
  }>('/api/store/coupon-preview', {
    method: 'POST',
    headers: authHeaders(idToken),
    body: JSON.stringify({ bookSlug, code }),
  });
}

export function trackStoreAnalytics(
  eventType:
    | 'book_view'
    | 'preview_start'
    | 'preview_complete'
    | 'wishlist_add'
    | 'checkout_start'
    | 'purchase_success'
    | 'reading_progress'
    | 'book_complete'
    | 'guest_registration',
  bookSlug = 'global',
): void {
  try {
    let sessionKey = sessionStorage.getItem('chitrayan.analytics.sid');
    if (!sessionKey) {
      sessionKey = Math.random().toString(36).slice(2, 12);
      sessionStorage.setItem('chitrayan.analytics.sid', sessionKey);
    }
    const dedupKey = `chitrayan.ev.${eventType}.${bookSlug}`;
    if (eventType !== 'purchase_success' && sessionStorage.getItem(dedupKey)) {
      return;
    }
    sessionStorage.setItem(dedupKey, '1');
    void fetch('/api/store/analytics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventType, bookSlug, sessionKey }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Ignore storage/network restrictions
  }
}

export function exportRowsToCsv(filename: string, rows: Array<Record<string, unknown>>): void {
  if (rows.length === 0) return;
  const headers = Array.from(
    rows.reduce((set, r) => {
      Object.keys(r).forEach((k) => set.add(k));
      return set;
    }, new Set<string>()),
  );
  const escape = (val: unknown) => {
    const str = val === null || val === undefined ? '' : typeof val === 'object' ? JSON.stringify(val) : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };
  const lines = [headers.join(','), ...rows.map((r) => headers.map((h) => escape(r[h])).join(','))];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
