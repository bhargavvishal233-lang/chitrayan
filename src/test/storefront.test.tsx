import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Session, User } from '@supabase/supabase-js';
import { MemoryRouter } from 'react-router-dom';
import { sanitizeReturnTo } from '../lib/authRedirect';

const BOOK_ID = 'aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const KRISHNA_ID = 'bbbbbbb2-bbbb-4bbb-8bbb-bbbbbbbbbbb2';

const USER_A: User = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'aarav@example.com',
  app_metadata: {},
  user_metadata: { full_name: 'Aarav Reader' },
  aud: 'authenticated',
  created_at: '2026-01-01T00:00:00Z',
};

const USER_B: User = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'meera@example.com',
  app_metadata: {},
  user_metadata: { full_name: 'Meera Reader' },
  aud: 'authenticated',
  created_at: '2026-01-01T00:00:00Z',
};

const ADMIN_USER: User = {
  id: '33333333-3333-4333-8333-333333333333',
  email: 'curator@chitrayan.example',
  app_metadata: {},
  user_metadata: { full_name: 'Chitrayan Curator' },
  aud: 'authenticated',
  created_at: '2026-01-01T00:00:00Z',
};

const SAMPLE_PAGES_TEST = [
  {
    pageNumber: 1,
    hindiTitle: 'सागर तट पर मौन',
    englishSubtitle: 'Silence by the southern shore',
    hindiText: 'दक्षिण के विशाल सागर तट पर वानर दल ठिठक गया।',
    image: '/art/library-shoreline-hanuman.webp',
    alt: 'Page 1',
  },
  {
    pageNumber: 2,
    hindiTitle: 'भूली हुई शक्ति',
    englishSubtitle: 'Forgotten strength',
    hindiText: 'जामवंत ने पूछा, हनुमान, तुम्हें अपने बचपन की वह उड़ान याद है?',
    image: '/art/reader-jamvant-hanuman.webp',
    alt: 'Page 2',
  },
  {
    pageNumber: 3,
    hindiTitle: 'सूर्य की ओर छलाँग',
    englishSubtitle: 'Leap toward the sun',
    hindiText: 'बाल हनुमान ने चमकते सूर्य को फल समझ लिया।',
    image: '/art/preview-bal-hanuman-sun.webp',
    alt: 'Page 3',
  },
];

const PROTECTED_PAGES_TEST = [
  {
    pageNumber: 4,
    hindiTitle: 'जामवंत का प्रश्न',
    hindiText: 'पृष्ठ चार की सुरक्षित कथा।',
    image: 'https://signed.test/page-04.webp',
    alt: 'Page 4',
  },
  {
    pageNumber: 5,
    hindiTitle: 'हथेली में एक वचन',
    hindiText: 'पृष्ठ पाँच की सुरक्षित कथा।',
    image: 'https://signed.test/page-05.webp',
    alt: 'Page 5',
  },
  {
    pageNumber: 6,
    hindiTitle: 'आशीर्वाद',
    hindiText: 'पृष्ठ छह की सुरक्षित कथा।',
    image: 'https://signed.test/page-06.webp',
    alt: 'Page 6',
  },
  {
    pageNumber: 7,
    hindiTitle: 'अब बारी मेरी है',
    hindiText: 'पृष्ठ सात: हनुमान उठ खड़े हुए।',
    image: 'https://signed.test/page-07.webp',
    alt: 'Page 7',
  },
  {
    pageNumber: 8,
    hindiTitle: 'मेघों के ऊपर उड़ान',
    hindiText: 'पृष्ठ आठ की सुरक्षित कथा।',
    image: 'https://signed.test/page-08.webp',
    alt: 'Page 8',
  },
  {
    pageNumber: 9,
    hindiTitle: 'अशोक वाटिका में आशा',
    hindiText: 'पृष्ठ नौ की सुरक्षित कथा।',
    image: 'https://signed.test/page-09.webp',
    alt: 'Page 9',
  },
  {
    pageNumber: 10,
    hindiTitle: 'सागर के उस पार सेतु',
    hindiText: 'पृष्ठ दस की सुरक्षित कथा।',
    image: 'https://signed.test/page-10.webp',
    alt: 'Page 10',
  },
];

interface HarnessState {
  supabaseEnabled: boolean;
  razorpayEnabled: boolean;
  currentSession: Session | null;
  authListeners: Set<(event: string, session: Session | null) => void>;
  profiles: Record<string, { id: string; display_name: string; avatar_url: string | null; role: 'reader' | 'admin' }>;
  orders: Array<{
    id: string;
    user_id: string;
    book_id: string;
    amount_paise: number;
    currency: 'INR';
    status: string;
    provider_order_id: string;
    receipt: string;
    failure_reason: string | null;
    paid_at: string | null;
    refunded_at: string | null;
    created_at: string;
  }>;
  entitlements: Array<{
    user_id: string;
    book_id: string;
    order_id: string;
    status: 'active' | 'revoked';
    granted_at: string;
    revoked_at: string | null;
    revoke_reason: string | null;
  }>;
  wishlists: Array<{ user_id: string; book_id: string }>;
  progress: Array<{ user_id: string; book_id: string; last_page: number; updated_at: string }>;
  bookmarks: Array<{ user_id: string; book_id: string; page_number: number }>;
  lastOAuthOptions: { redirectTo?: string; prompt?: string } | null;
}

const harness: HarnessState = {
  supabaseEnabled: true,
  razorpayEnabled: true,
  currentSession: null,
  authListeners: new Set(),
  profiles: {},
  orders: [],
  entitlements: [],
  wishlists: [],
  progress: [],
  bookmarks: [],
  lastOAuthOptions: null,
};

function makeSessionFor(user: User): Session {
  return {
    access_token: `token:${user.id}`,
    refresh_token: `refresh:${user.id}`,
    expires_in: 3600,
    token_type: 'bearer',
    user,
  };
}

function resetHarness(opts?: { supabaseEnabled?: boolean; razorpayEnabled?: boolean }) {
  harness.supabaseEnabled = opts?.supabaseEnabled ?? true;
  harness.razorpayEnabled = opts?.razorpayEnabled ?? true;
  harness.currentSession = null;
  harness.authListeners.clear();
  harness.profiles = {
    [USER_A.id]: { id: USER_A.id, display_name: 'Aarav Reader', avatar_url: null, role: 'reader' },
    [USER_B.id]: { id: USER_B.id, display_name: 'Meera Reader', avatar_url: null, role: 'reader' },
    [ADMIN_USER.id]: { id: ADMIN_USER.id, display_name: 'Chitrayan Curator', avatar_url: null, role: 'admin' },
  };
  harness.orders = [];
  harness.entitlements = [];
  harness.wishlists = [];
  harness.progress = [];
  harness.bookmarks = [];
  harness.lastOAuthOptions = null;
}

function emitAuth(event: string, sess: Session | null) {
  harness.currentSession = sess;
  for (const cb of harness.authListeners) {
    cb(event, sess);
  }
}

function resolveUserFromToken(token?: string | null): User | null {
  if (!token) return null;
  if (token === `token:${USER_A.id}`) return USER_A;
  if (token === `token:${USER_B.id}`) return USER_B;
  if (token === `token:${ADMIN_USER.id}`) return ADMIN_USER;
  return null;
}

const BOOK_ROWS = [
  {
    id: BOOK_ID,
    slug: 'samudra-ke-us-paar',
    sku: 'CHIT-RAM-001',
    title: 'Samudra Ke Us Paar',
    hindi_title: 'समुद्र के उस पार',
    collection: 'Ramayana',
    language: 'Hindi',
    total_pages: 10,
    sample_page_count: 3,
    format: 'Illustrated PDF',
    checkout_format_label: 'Hindi · Digital PDF',
    price_paise: 4900,
    availability: 'available',
    synopsis: 'Jamvant reminds Hanuman of a strength he had forgotten.',
    about_paragraphs: ['Illustrated storybook edition.'],
    cover_image: '/art/book-cover-samudra-3d.webp',
    cover_portrait_image: '/art/cover-samudra-portrait.webp',
    hero_image: '/art/hero-jamvant-hanuman.webp',
    hero_mobile_image: '/art/hero-jamvant-hanuman-mobile.webp',
    wishlist_image: '/art/wishlist-samudra.webp',
    shoreline_image: '/art/library-shoreline-hanuman.webp',
    gallery: [],
    search_keywords: ['samudra', 'hanuman'],
    is_published: true,
  },
  {
    id: KRISHNA_ID,
    slug: 'little-krishna',
    sku: 'CHIT-KRI-001',
    title: 'Little Krishna',
    hindi_title: null,
    collection: 'Krishna',
    language: 'Hindi',
    total_pages: 8,
    sample_page_count: 0,
    format: 'Illustrated PDF',
    checkout_format_label: 'Hindi · Digital PDF',
    price_paise: null,
    availability: 'coming_soon',
    synopsis: 'Coming soon.',
    about_paragraphs: ['Upcoming edition.'],
    cover_image: '/art/cover-krishna-portrait.webp',
    cover_portrait_image: '/art/cover-krishna-portrait.webp',
    hero_image: null,
    hero_mobile_image: null,
    wishlist_image: '/art/wishlist-krishna-butter.webp',
    shoreline_image: null,
    gallery: [],
    search_keywords: ['krishna'],
    is_published: true,
  },
];

function bookRefById(bookId: string) {
  const b = BOOK_ROWS.find((x) => x.id === bookId);
  return b ? { slug: b.slug, title: b.title, total_pages: b.total_pages } : null;
}

function createFakeSupabaseClient() {
  return {
    auth: {
      async getSession() {
        return { data: { session: harness.currentSession }, error: null };
      },
      async getUser(token?: string) {
        const u = token ? resolveUserFromToken(token) : harness.currentSession?.user ?? null;
        return u ? { data: { user: u }, error: null } : { data: { user: null }, error: { message: 'Invalid' } };
      },
      onAuthStateChange(cb: (event: string, sess: Session | null) => void) {
        harness.authListeners.add(cb);
        return {
          data: {
            subscription: {
              unsubscribe: () => harness.authListeners.delete(cb),
            },
          },
        };
      },
      async signInWithOAuth(opts: { provider: string; options?: { redirectTo?: string; queryParams?: { prompt?: string } } }) {
        harness.lastOAuthOptions = {
          redirectTo: opts.options?.redirectTo,
          prompt: opts.options?.queryParams?.prompt,
        };
        return { data: { url: opts.options?.redirectTo }, error: null };
      },
      async signInWithPassword({ email }: { email: string }) {
        const target = email.includes('meera')
          ? USER_B
          : email.includes('curator')
            ? ADMIN_USER
            : USER_A;
        const sess = makeSessionFor(target);
        emitAuth('SIGNED_IN', sess);
        return { data: { session: sess, user: target }, error: null };
      },
      async signUp({ email }: { email: string }) {
        return { data: { user: { id: 'new-uuid', email }, session: null }, error: null };
      },
      async resetPasswordForEmail() {
        return { data: {}, error: null };
      },
      async updateUser() {
        return { data: { user: harness.currentSession?.user ?? null }, error: null };
      },
      async exchangeCodeForSession(code: string) {
        const target = code === 'code-user-b' ? USER_B : USER_A;
        const sess = makeSessionFor(target);
        emitAuth('SIGNED_IN', sess);
        return { data: { session: sess, user: target }, error: null };
      },
      async verifyOtp() {
        const sess = makeSessionFor(USER_A);
        emitAuth('SIGNED_IN', sess);
        return { data: { session: sess, user: USER_A }, error: null };
      },
      async signOut() {
        emitAuth('SIGNED_OUT', null);
        return { error: null };
      },
    },
    from(table: string) {
      const filters: Array<[string, unknown]> = [];
      let op: 'select' | 'insert' | 'upsert' | 'delete' = 'select';
      let payload: Record<string, unknown> | null = null;

      const exec = async () => {
        const uid = harness.currentSession?.user.id;
        const findFilter = (k: string) => filters.find(([col]) => col === k)?.[1];

        if (table === 'books') {
          const slugF = findFilter('slug');
          const rows = BOOK_ROWS.filter((b) => (!slugF || b.slug === slugF));
          return { data: rows, error: null };
        }
        if (table === 'book_preview_pages') {
          return {
            data: SAMPLE_PAGES_TEST.map((p) => ({
              book_id: BOOK_ID,
              page_number: p.pageNumber,
              hindi_title: p.hindiTitle,
              english_subtitle: p.englishSubtitle ?? null,
              hindi_text: p.hindiText,
              image_path: p.image,
              mobile_image_path: null,
              vignette_image_path: null,
              alt_text: p.alt,
            })),
            error: null,
          };
        }
        if (table === 'profiles') {
          const id = String(findFilter('id') ?? uid ?? '');
          const p = harness.profiles[id];
          return { data: p ? [p] : [], error: null };
        }
        if (table === 'orders') {
          const targetUid = String(findFilter('user_id') ?? uid ?? '');
          return {
            data: harness.orders
              .filter((o) => o.user_id === targetUid)
              .map((o) => ({ ...o, books: bookRefById(o.book_id) })),
            error: null,
          };
        }
        if (table === 'entitlements') {
          const targetUid = String(findFilter('user_id') ?? uid ?? '');
          return {
            data: harness.entitlements
              .filter((e) => e.user_id === targetUid)
              .map((e) => ({ ...e, books: bookRefById(e.book_id) })),
            error: null,
          };
        }
        if (table === 'wishlists') {
          if (op === 'insert' && payload) {
            harness.wishlists.push({
              user_id: String(payload.user_id),
              book_id: String(payload.book_id),
            });
            return { data: payload, error: null };
          }
          if (op === 'delete') {
            const dUid = findFilter('user_id');
            const dBid = findFilter('book_id');
            harness.wishlists = harness.wishlists.filter(
              (w) => !(w.user_id === dUid && w.book_id === dBid),
            );
            return { data: [], error: null };
          }
          const targetUid = String(findFilter('user_id') ?? uid ?? '');
          return {
            data: harness.wishlists
              .filter((w) => w.user_id === targetUid)
              .map((w) => ({ ...w, books: bookRefById(w.book_id) })),
            error: null,
          };
        }
        if (table === 'reading_progress') {
          if (op === 'upsert' && payload) {
            const pUid = String(payload.user_id);
            const pBid = String(payload.book_id);
            const existing = harness.progress.find((r) => r.user_id === pUid && r.book_id === pBid);
            if (existing) {
              existing.last_page = Number(payload.last_page);
              existing.updated_at = new Date().toISOString();
            } else {
              harness.progress.push({
                user_id: pUid,
                book_id: pBid,
                last_page: Number(payload.last_page),
                updated_at: new Date().toISOString(),
              });
            }
            return { data: payload, error: null };
          }
          const targetUid = String(findFilter('user_id') ?? uid ?? '');
          return {
            data: harness.progress
              .filter((p) => p.user_id === targetUid)
              .map((p) => ({ ...p, books: bookRefById(p.book_id) })),
            error: null,
          };
        }
        if (table === 'bookmarks') {
          if (op === 'insert' && payload) {
            harness.bookmarks.push({
              user_id: String(payload.user_id),
              book_id: String(payload.book_id),
              page_number: Number(payload.page_number),
            });
            return { data: payload, error: null };
          }
          if (op === 'delete') {
            const dUid = findFilter('user_id');
            const dBid = findFilter('book_id');
            const dPage = findFilter('page_number');
            harness.bookmarks = harness.bookmarks.filter(
              (b) => !(b.user_id === dUid && b.book_id === dBid && b.page_number === dPage),
            );
            return { data: [], error: null };
          }
          const targetUid = String(findFilter('user_id') ?? uid ?? '');
          return {
            data: harness.bookmarks
              .filter((b) => b.user_id === targetUid)
              .map((b) => ({ ...b, books: bookRefById(b.book_id) })),
            error: null,
          };
        }
        return { data: [], error: null };
      };

      const q: Record<string, unknown> = {
        select() {
          return q;
        },
        insert(p: Record<string, unknown>) {
          op = 'insert';
          payload = p;
          return q;
        },
        upsert(p: Record<string, unknown>) {
          op = 'upsert';
          payload = p;
          return q;
        },
        delete() {
          op = 'delete';
          return q;
        },
        eq(c: string, v: unknown) {
          filters.push([c, v]);
          return q;
        },
        lte() {
          return q;
        },
        order() {
          return q;
        },
        async single() {
          const r = await exec();
          return { data: Array.isArray(r.data) ? r.data[0] ?? null : r.data, error: r.error };
        },
        async maybeSingle() {
          const r = await exec();
          return { data: Array.isArray(r.data) ? r.data[0] ?? null : r.data, error: r.error };
        },
        then(onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) {
          return exec().then(onFulfilled, onRejected);
        },
      };
      return q;
    },
  };
}

const fakeSupabase = createFakeSupabaseClient();

vi.mock('../lib/supabaseClient', () => ({
  isSupabaseConfigured: () => harness.supabaseEnabled,
  getSupabaseConfigError: () =>
    harness.supabaseEnabled
      ? null
      : 'Account and purchase features are waiting on Supabase backend configuration.',
  getSupabaseClient: () => (harness.supabaseEnabled ? fakeSupabase : null),
  __resetSupabaseClientForTests: () => {},
}));

import { StoreProvider } from '../state/storeContext';
import { AppRoutes } from '../App';

function setupFetchMock() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const headers = new Headers(init?.headers);
      const authHeader = headers.get('Authorization') || headers.get('authorization');
      const token = authHeader?.replace(/^Bearer\s+/i, '');
      const user = resolveUserFromToken(token);

      const jsonRes = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), {
          status,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        });

      if (url.startsWith('/api/health')) {
        return jsonRes({
          ok: true,
          supabaseConfigured: harness.supabaseEnabled,
          razorpayConfigured: harness.razorpayEnabled,
          webhookConfigured: harness.razorpayEnabled,
          razorpayMode: harness.razorpayEnabled ? 'test' : 'unconfigured',
        });
      }

      if (url.startsWith('/api/checkout/create-order')) {
        if (!user) return jsonRes({ ok: false, code: 'UNAUTHORIZED', message: 'Sign in required.' }, 401);
        if (!harness.razorpayEnabled) {
          return jsonRes(
            {
              ok: false,
              code: 'PAYMENT_NOT_CONFIGURED',
              message: 'Razorpay Test Mode credentials are not configured yet.',
            },
            503,
          );
        }
        const orderId = `ord-${harness.orders.length + 1}`;
        const order = {
          id: orderId,
          user_id: user.id,
          book_id: BOOK_ID,
          amount_paise: 4900,
          currency: 'INR' as const,
          status: 'pending',
          provider_order_id: `rzp_ord_${harness.orders.length + 1}`,
          receipt: `ch_rcpt_${harness.orders.length + 1}`,
          failure_reason: null,
          paid_at: null,
          refunded_at: null,
          created_at: new Date().toISOString(),
        };
        harness.orders.unshift(order);
        return jsonRes(
          {
            ok: true,
            reused: false,
            keyId: 'rzp_test_123',
            mode: 'test',
            order: {
              id: order.id,
              providerOrderId: order.provider_order_id,
              bookSlug: 'samudra-ke-us-paar',
              bookTitle: 'Samudra Ke Us Paar',
              amountPaise: 4900,
              currency: 'INR',
              status: 'pending',
              receipt: order.receipt,
              createdAtIso: order.created_at,
            },
          },
          201,
        );
      }

      if (url.startsWith('/api/checkout/verify')) {
        if (!user) return jsonRes({ ok: false, code: 'UNAUTHORIZED', message: 'Unauthorized' }, 401);
        const body = JSON.parse(String(init?.body || '{}')) as { orderId: string };
        const ord = harness.orders.find((o) => o.id === body.orderId);
        if (!ord || ord.user_id !== user.id) {
          return jsonRes({ ok: false, code: 'FORBIDDEN', message: 'Forbidden' }, 403);
        }
        ord.status = 'paid';
        ord.paid_at = new Date().toISOString();
        harness.entitlements.push({
          user_id: user.id,
          book_id: ord.book_id,
          order_id: ord.id,
          status: 'active',
          granted_at: new Date().toISOString(),
          revoked_at: null,
          revoke_reason: null,
        });
        return jsonRes({
          ok: true,
          orderId: ord.id,
          status: 'paid',
          entitlementActive: true,
        });
      }

      if (url.startsWith('/api/reader/pages')) {
        if (!user) return jsonRes({ ok: false, code: 'UNAUTHORIZED', message: 'Sign in required' }, 401);
        const isAdmin = harness.profiles[user.id]?.role === 'admin';
        const hasEnt =
          isAdmin ||
          harness.entitlements.some(
            (e) => e.user_id === user.id && e.book_id === BOOK_ID && e.status === 'active',
          );
        if (!hasEnt) {
          return jsonRes(
            { ok: false, code: 'ENTITLEMENT_REQUIRED', message: 'Purchase required.' },
            403,
          );
        }
        if (url.includes('mode=download')) {
          return jsonRes(
            {
              ok: false,
              code: 'PDF_NOT_UPLOADED',
              message: 'Downloadable PDF edition is not available in private storage yet.',
            },
            404,
          );
        }
        return jsonRes({
          ok: true,
          bookSlug: 'samudra-ke-us-paar',
          signedUrlExpiresInSeconds: 60,
          pages: [...SAMPLE_PAGES_TEST, ...PROTECTED_PAGES_TEST],
        });
      }

      if (url.startsWith('/api/admin/overview')) {
        if (!user) return jsonRes({ ok: false, code: 'UNAUTHORIZED', message: 'Sign in required' }, 401);
        if (harness.profiles[user.id]?.role !== 'admin') {
          return jsonRes({ ok: false, code: 'FORBIDDEN', message: 'Admin privileges required.' }, 403);
        }
        return jsonRes({
          ok: true,
          stats: {
            booksCount: 4,
            paidOrdersCount: harness.orders.filter((o) => o.status === 'paid').length,
            activeEntitlementsCount: harness.entitlements.filter((e) => e.status === 'active').length,
          },
          recentEvents: [],
        });
      }

      return jsonRes({ ok: false, code: 'NOT_FOUND', message: 'Not found' }, 404);
    }),
  );
}

function renderAt(initialRoute: string) {
  return render(
    <StoreProvider>
      <MemoryRouter initialEntries={[initialRoute]}>
        <AppRoutes />
      </MemoryRouter>
    </StoreProvider>,
  );
}

describe('Chitrayan Auth, Security & Two-Account Isolation', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    resetHarness();
    setupFetchMock();
  });

  it('ignores forged localStorage ownership claims, gates unauthenticated protected URLs, and strictly caps Free Preview to pages 1-3', async () => {
    window.localStorage.setItem(
      'chitrayan.store.state.v1',
      JSON.stringify({
        isSignedIn: true,
        ownedSlugs: ['samudra-ke-us-paar'],
        wishlistSlugs: ['samudra-ke-us-paar'],
      }),
    );

    // Direct URL to protected reader page 7 while signed out redirects cleanly without exposing protected text
    const { unmount } = renderAt('/read/samudra-ke-us-paar?page=7');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    });
    expect(screen.queryByText(/अब बारी मेरी है/i)).not.toBeInTheDocument();
    expect(window.localStorage.getItem('chitrayan.store.state.v1')).toBeNull();
    unmount();

    // Free Preview clamps page 7 strictly to page 3 lock screen
    renderAt('/books/samudra-ke-us-paar/preview?page=7');
    await waitFor(() => {
      expect(screen.getByText(/Free preview includes sample pages 1–3 only/i)).toBeInTheDocument();
    });
    expect(screen.getByText('3 / 3')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Continue the story' })).toBeInTheDocument();
  });

  it('disables authentication cleanly without demo fallback when Supabase config is absent and handles denied OAuth consent', async () => {
    resetHarness({ supabaseEnabled: false, razorpayEnabled: false });
    const { unmount } = renderAt('/sign-in');
    await waitFor(() => {
      expect(
        screen.getByText(/waiting on Supabase backend configuration/i),
      ).toBeInTheDocument();
    });
    expect(screen.queryByText(/Continue as demo reader/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeDisabled();
    unmount();

    resetHarness({ supabaseEnabled: true, razorpayEnabled: false });
    renderAt('/auth/callback?error=access_denied&next=%2Fmy-books');
    await waitFor(() => {
      expect(screen.getByText(/Google sign-in consent was cancelled/i)).toBeInTheDocument();
    });
    expect(harness.currentSession).toBeNull();
  });

  it('disables Razorpay checkout cleanly and grants ZERO ownership when Razorpay credentials are unset', async () => {
    resetHarness({ supabaseEnabled: true, razorpayEnabled: false });
    harness.currentSession = makeSessionFor(USER_A);

    renderAt('/checkout/samudra-ke-us-paar');
    await waitFor(() => {
      expect(screen.getByText(/Razorpay Test Mode credentials are not configured yet/i)).toBeInTheDocument();
    });
    const payBtn = screen.getByRole('button', { name: /Payments paused/i });
    expect(payBtn).toBeDisabled();
    expect(harness.entitlements).toHaveLength(0);
  });

  it('completes two-account isolation: User A buys ₹49 book & reads to page 7 + bookmarks page 6 -> User B logs in same device with 0 books/progress/wishlist & denied page 7', async () => {
    // Prepare mock Razorpay modal invocation
    (window as unknown as { Razorpay: unknown }).Razorpay = class MockCheckoutModal {
      private opts: Record<string, unknown>;
      constructor(opts: Record<string, unknown>) {
        this.opts = opts;
      }
      open() {
        const handler = this.opts.handler as ((r: Record<string, string>) => void) | undefined;
        handler?.({
          razorpay_order_id: String(this.opts.order_id),
          razorpay_payment_id: 'pay_ui_test_1',
          razorpay_signature: 'sig_verified_by_mock_server',
        });
      }
      on() {}
    };

    // 1. User A signs in via OAuth callback (PKCE code exchange)
    const { unmount } = renderAt('/auth/callback?code=code-user-a&next=%2Fcheckout%2Fsamudra-ke-us-paar');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Checkout' })).toBeInTheDocument();
    });
    expect(screen.getAllByText('₹49').length).toBeGreaterThanOrEqual(2);

    // 2. User A pays via Razorpay Checkout -> verified -> lands on Order Status confirmed
    fireEvent.click(screen.getByRole('button', { name: /Pay securely ₹49/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Payment successful' })).toBeInTheDocument();
    });

    // 3. First read starts at Page 1 (NOT any demo preset page), turn to Page 7, bookmark Page 6
    fireEvent.click(screen.getByRole('link', { name: 'Start reading' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'सागर तट पर मौन' })).toBeInTheDocument();
    });

    for (let step = 1; step < 7; step += 1) {
      if (step === 6) {
        fireEvent.click(screen.getByRole('button', { name: /Bookmark reading page 6/i }));
      }
      fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    }

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'अब बारी मेरी है' })).toBeInTheDocument();
    });
    expect(harness.progress.find((p) => p.user_id === USER_A.id)?.last_page).toBe(7);
    expect(harness.bookmarks.some((b) => b.user_id === USER_A.id && b.page_number === 6)).toBe(true);

    // Add Little Krishna to User A wishlist
    harness.wishlists.push({ user_id: USER_A.id, book_id: KRISHNA_ID });

    // 4. Sign out User A cleanly
    unmount();
    await fakeSupabase.auth.signOut();

    // 5. User B signs in on SAME device via email login -> starts completely clean!
    await fakeSupabase.auth.signInWithPassword({ email: 'meera@example.com' });

    const bHome = renderAt('/');
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /Account/i })).toBeInTheDocument();
    });
    expect(screen.queryByRole('region', { name: 'Continue reading' })).not.toBeInTheDocument();
    bHome.unmount();

    const bMyBooks = renderAt('/my-books');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'No books yet' })).toBeInTheDocument();
    });
    bMyBooks.unmount();

    const bWishlist = renderAt('/wishlist');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Wishlist empty' })).toBeInTheDocument();
    });
    bWishlist.unmount();

    // 6. User B navigating directly to /read/samudra-ke-us-paar?page=7 must see locked guard, ZERO page 7 text!
    const bDirectRead = renderAt('/read/samudra-ke-us-paar?page=7');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'This story is locked' })).toBeInTheDocument();
    });
    expect(screen.queryByText(/पृष्ठ सात/i)).not.toBeInTheDocument();
    bDirectRead.unmount();

    // 7. User B buys Samudra Ke Us Paar -> User B opens at Page 1 (NOT User A's Page 7!)
    const bCheckout = renderAt('/checkout/samudra-ke-us-paar');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Checkout' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Pay securely ₹49/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Payment successful' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('link', { name: 'Start reading' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'सागर तट पर मौन' })).toBeInTheDocument();
    });
    bCheckout.unmount();

    // 8. Switch back to User A -> User A still resumes strictly at Page 7!
    await fakeSupabase.auth.signOut();
    await fakeSupabase.auth.signInWithPassword({ email: 'aarav@example.com' });
    const aBooks = renderAt('/my-books');
    await waitFor(() => {
      expect(screen.getByText('Page 7 of 10')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: 'Resume reading' })).toHaveAttribute(
      'href',
      '/read/samudra-ke-us-paar?page=7',
    );
    fireEvent.click(screen.getByRole('button', { name: /Download PDF/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Protected PDF delivery' })).toBeInTheDocument();
    });
    aBooks.unmount();
  });

  it('enforces RBAC on /admin view and prevents open redirects in sanitizeReturnTo', async () => {
    expect(sanitizeReturnTo('https://evil.example/phish', '/my-books')).toBe('/my-books');
    expect(sanitizeReturnTo('//evil.example', '/my-books')).toBe('/my-books');
    expect(sanitizeReturnTo('/books/samudra-ke-us-paar', '/my-books')).toBe('/books/samudra-ke-us-paar');

    harness.currentSession = makeSessionFor(USER_A);
    const r = renderAt('/admin');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Admin access denied' })).toBeInTheDocument();
    });
    r.unmount();

    harness.currentSession = makeSessionFor(ADMIN_USER);
    renderAt('/admin');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Store Operations' })).toBeInTheDocument();
    });
  });
});
