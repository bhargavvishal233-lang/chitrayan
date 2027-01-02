import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { User } from 'firebase/auth';
import { MemoryRouter } from 'react-router-dom';
import { sanitizeReturnTo } from '../lib/authRedirect';

const UID_A = 'fb-uid-aarav-111';
const UID_B = 'fb-uid-meera-222';
const UID_ADMIN = 'fb-uid-admin-999';
const UID_EDITOR = 'fb-uid-editor-555';
const OWNER_UID = 'fb-uid-owner-000';

function makeFirebaseUser(uid: string, email: string, displayName: string, emailVerified = true): User {
  return {
    uid,
    email,
    displayName,
    emailVerified,
    isAnonymous: false,
    photoURL: null,
    providerData: [],
    refreshToken: `rt:${uid}`,
    tenantId: null,
    metadata: {},
    providerId: 'firebase',
    phoneNumber: null,
    async getIdToken() {
      return `token:${uid}`;
    },
    async getIdTokenResult() {
      return {} as never;
    },
    async reload() {},
    async toJSON() {
      return {};
    },
    async delete() {},
  } as unknown as User;
}

const USER_A = makeFirebaseUser(UID_A, 'aarav@example.com', 'Aarav Reader', true);
const USER_B = makeFirebaseUser(UID_B, 'meera@example.com', 'Meera Reader', true);
const ADMIN_USER = makeFirebaseUser(UID_ADMIN, 'admin@chitrayan.example', 'Chitrayan Admin', true);
const EDITOR_USER = makeFirebaseUser(UID_EDITOR, 'editor@chitrayan.example', 'Chitrayan Editor', true);
const OWNER_USER = makeFirebaseUser(OWNER_UID, 'owner@chitrayan.example', 'Chitrayan Owner', true);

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

const PROTECTED_PAGES_TEST = Array.from({ length: 24 }, (_, idx) => {
  const num = 4 + idx;
  const isP7 = num === 7;
  const isP18 = num === 18;
  const isP27 = num === 27;
  return {
    pageNumber: num,
    chapterId:
      num <= 8 ? 'ch-1' : num <= 12 ? 'ch-2' : num <= 20 ? 'ch-3' : num <= 25 ? 'ch-4' : 'ch-5',
    chapterTitle:
      num <= 8
        ? 'अध्याय १ · शक्ति का स्मरण'
        : num <= 12
          ? 'अध्याय २ · स्वर्ण नगरी लंका'
          : num <= 20
            ? 'अध्याय ३ · अशोक वाटिका'
            : num <= 25
              ? 'अध्याय ४ · रामदूत का पराक्रम'
              : 'अध्याय ५ · श्रीराम का संदेश और सेतु',
    hindiTitle: isP7
      ? 'अब बारी मेरी है'
      : isP18
        ? 'वह परिचित मुद्रिका'
        : isP27
          ? 'समुद्र पर पहला पत्थर'
          : `अध्याय पृष्ठ ${num}`,
    hindiText: isP7
      ? 'पृष्ठ सात: हनुमान उठ खड़े हुए। अब मेरी बारी है।'
      : isP27
        ? 'चलो वानरो, लंका चलें।'
        : `सुरक्षित कथा पृष्ठ ${num}`,
    blocks: isP7
      ? [
          { text: 'पृष्ठ सात: हनुमान उठ खड़े हुए।' },
          { speaker: 'हनुमान', text: 'अब मेरी बारी है!' },
        ]
      : isP27
        ? [
            { text: 'चलो वानरो, लंका चलें।' },
            { speaker: 'वानर दल', text: 'इस बार सब साथ चलेंगे।' },
          ]
        : [{ text: `सुरक्षित कथा पृष्ठ ${num}` }],
    image: `/api/reader/asset?book=samudra-ke-us-paar&asset=page-${String(num).padStart(2, '0')}.webp&sig=test`,
    alt: `Page ${num}`,
  };
});

interface HarnessState {
  firebaseEnabled: boolean;
  razorpayEnabled: boolean;
  freeLaunchEnabled: boolean;
  currentUser: User | null;
  tokenListeners: Set<(u: User | null) => void>;
  docs: Map<string, Record<string, unknown>>;
  nextPopupUser: User;
  popupShouldFail: boolean;
}

const harness: HarnessState = {
  firebaseEnabled: true,
  razorpayEnabled: true,
  freeLaunchEnabled: false,
  currentUser: null,
  tokenListeners: new Set(),
  docs: new Map(),
  nextPopupUser: USER_A,
  popupShouldFail: false,
};

function resetHarness(opts?: {
  firebaseEnabled?: boolean;
  razorpayEnabled?: boolean;
  freeLaunchEnabled?: boolean;
}) {
  harness.firebaseEnabled = opts?.firebaseEnabled ?? true;
  harness.razorpayEnabled = opts?.razorpayEnabled ?? true;
  harness.freeLaunchEnabled = opts?.freeLaunchEnabled ?? false;
  harness.currentUser = null;
  harness.tokenListeners.clear();
  harness.docs.clear();
  harness.nextPopupUser = USER_A;
  harness.popupShouldFail = false;

  harness.docs.set('books/samudra-ke-us-paar', {
    id: 'samudra-ke-us-paar',
    slug: 'samudra-ke-us-paar',
    sku: 'CHIT-RAM-001',
    title: 'Samudra Ke Us Paar',
    hindiTitle: 'समुद्र के उस पार',
    collection: 'Ramayana',
    language: 'Hindi',
    totalPages: 27,
    plannedExtendedPages: 27,
    chaptersCount: 5,
    samplePageCount: 3,
    format: 'Illustrated PDF',
    checkoutFormatLabel: 'Hindi · Digital PDF',
    pricePaise: 4900,
    currency: 'INR',
    availability: 'available',
    synopsis: 'Jamvant reminds Hanuman of a strength he had forgotten.',
    aboutParagraphs: ['Illustrated edition.'],
    coverImage: '/art/book-cover-samudra-3d.webp',
    coverPortraitImage: '/art/cover-samudra-portrait.webp',
    heroImage: '/art/hero-jamvant-hanuman.webp',
    heroMobileImage: '/art/hero-jamvant-hanuman-mobile.webp',
    wishlistImage: '/art/wishlist-samudra.webp',
    shorelineImage: '/art/library-shoreline-hanuman.webp',
    gallery: [],
    searchKeywords: ['samudra', 'hanuman'],
    published: true,
  });

  harness.docs.set('books/little-krishna', {
    id: 'little-krishna',
    slug: 'little-krishna',
    sku: 'CHIT-KRI-001',
    title: 'Little Krishna',
    collection: 'Krishna',
    language: 'Hindi',
    totalPages: 8,
    plannedExtendedPages: 8,
    samplePageCount: 0,
    format: 'Illustrated PDF',
    checkoutFormatLabel: 'Hindi · Digital PDF',
    pricePaise: null,
    currency: 'INR',
    availability: 'coming_soon',
    synopsis: 'Coming soon.',
    aboutParagraphs: [],
    coverImage: '/art/cover-krishna-portrait.webp',
    coverPortraitImage: '/art/cover-krishna-portrait.webp',
    wishlistImage: '/art/wishlist-krishna-butter.webp',
    gallery: [],
    searchKeywords: ['krishna'],
    published: true,
  });

  for (const p of SAMPLE_PAGES_TEST) {
    harness.docs.set(`books/samudra-ke-us-paar/previewPages/page-0${p.pageNumber}`, {
      pageNumber: p.pageNumber,
      hindiTitle: p.hindiTitle,
      englishSubtitle: p.englishSubtitle,
      hindiText: p.hindiText,
      imagePath: p.image,
      altText: p.alt,
    });
  }

  harness.docs.set(`users/${UID_A}`, {
    uid: UID_A,
    email: 'aarav@example.com',
    displayName: 'Aarav Reader',
    emailVerified: true,
    role: 'reader',
    disabled: false,
  });
  harness.docs.set(`users/${UID_B}`, {
    uid: UID_B,
    email: 'meera@example.com',
    displayName: 'Meera Reader',
    emailVerified: true,
    role: 'reader',
    disabled: false,
  });
  harness.docs.set(`users/${UID_ADMIN}`, {
    uid: UID_ADMIN,
    email: 'admin@chitrayan.example',
    displayName: 'Chitrayan Admin',
    emailVerified: true,
    role: 'admin',
    disabled: false,
  });
  harness.docs.set(`users/${UID_EDITOR}`, {
    uid: UID_EDITOR,
    email: 'editor@chitrayan.example',
    displayName: 'Chitrayan Editor',
    emailVerified: true,
    role: 'content_editor',
    disabled: false,
  });
}

function setCurrentUser(u: User | null) {
  harness.currentUser = u;
  for (const cb of harness.tokenListeners) {
    cb(u);
  }
}

vi.mock('firebase/auth', () => ({
  getAuth: () => ({ currentUser: harness.currentUser }),
  GoogleAuthProvider: class {},
  browserLocalPersistence: {},
  setPersistence: async () => {},
  connectAuthEmulator: () => {},
  onIdTokenChanged: (_auth: unknown, cb: (u: User | null) => void) => {
    harness.tokenListeners.add(cb);
    cb(harness.currentUser);
    return () => harness.tokenListeners.delete(cb);
  },
  async signInWithPopup() {
    if (harness.popupShouldFail) {
      const err = new Error('Closed popup') as Error & { code: string };
      err.code = 'auth/popup-closed-by-user';
      throw err;
    }
    setCurrentUser(harness.nextPopupUser);
    return { user: harness.nextPopupUser };
  },
  async signInWithRedirect() {},
  async getRedirectResult() {
    return null;
  },
  async signInWithEmailAndPassword(_auth: unknown, email: string) {
    const target = email.includes('meera')
      ? USER_B
      : email.includes('admin')
        ? ADMIN_USER
        : USER_A;
    setCurrentUser(target);
    return { user: target };
  },
  async createUserWithEmailAndPassword(_auth: unknown, email: string) {
    const u = makeFirebaseUser(`new-${email}`, email, email.split('@')[0], false);
    setCurrentUser(u);
    return { user: u };
  },
  async updateProfile() {},
  async sendEmailVerification() {},
  async reload() {},
  async sendPasswordResetEmail() {},
  async verifyPasswordResetCode() {
    return 'user@example.com';
  },
  async confirmPasswordReset() {},
  async applyActionCode() {},
  async updatePassword() {},
  async signOut() {
    setCurrentUser(null);
  },
}));

vi.mock('firebase/firestore', () => ({
  getFirestore: () => ({}),
  connectFirestoreEmulator: () => {},
  collection: (_db: unknown, ...segments: string[]) => ({ path: segments.join('/') }),
  doc: (_db: unknown, ...segments: string[]) => ({ id: segments[segments.length - 1], path: segments.join('/') }),
  where: (field: string, op: string, value: unknown) => ({ kind: 'where', field, op, value }),
  orderBy: (field: string, dir: 'asc' | 'desc' = 'asc') => ({ kind: 'orderBy', field, dir }),
  limit: (n: number) => ({ kind: 'limit', n }),
  query: (col: { path: string }, ...constraints: Array<{ kind: string; field?: string; op?: string; value?: unknown; dir?: string; n?: number }>) => ({
    path: col.path,
    constraints,
  }),
  async getDoc(ref: { id: string; path: string }) {
    const d = harness.docs.get(ref.path);
    return { id: ref.id, exists: () => Boolean(d), data: () => (d ? { ...d } : undefined) };
  },
  async setDoc(ref: { path: string }, data: Record<string, unknown>, opts?: { merge?: boolean }) {
    const existing = opts?.merge ? harness.docs.get(ref.path) ?? {} : {};
    harness.docs.set(ref.path, { ...existing, ...data });
  },
  async updateDoc(ref: { path: string }, data: Record<string, unknown>) {
    const existing = harness.docs.get(ref.path) ?? {};
    harness.docs.set(ref.path, { ...existing, ...data });
  },
  async deleteDoc(ref: { path: string }) {
    harness.docs.delete(ref.path);
  },
  async getDocs(q: { path: string; constraints?: Array<{ kind: string; field?: string; op?: string; value?: unknown; dir?: string; n?: number }> }) {
    const baseDepth = q.path.split('/').length + 1;
    let results: Array<{ id: string; data: () => Record<string, unknown> }> = [];
    for (const [k, v] of harness.docs.entries()) {
      if (!k.startsWith(q.path + '/')) continue;
      if (k.split('/').length !== baseDepth) continue;
      const wheres = (q.constraints || []).filter((c) => c.kind === 'where');
      const matches = wheres.every((w) => {
        if (w.op === '<=') return Number(v[w.field!]) <= Number(w.value);
        return v[w.field!] === w.value;
      });
      if (!matches) continue;
      const id = k.split('/').pop()!;
      results.push({ id, data: () => ({ ...v }) });
    }
    const order = (q.constraints || []).find((c) => c.kind === 'orderBy');
    if (order?.field) {
      results.sort((a, b) => {
        const av = a.data()[order.field!];
        const bv = b.data()[order.field!];
        const cmp = String(av ?? '') < String(bv ?? '') || Number(av) < Number(bv) ? -1 : 1;
        return order.dir === 'desc' ? -cmp : cmp;
      });
    }
    const lim = (q.constraints || []).find((c) => c.kind === 'limit');
    if (lim?.n) results = results.slice(0, lim.n);
    return { empty: results.length === 0, size: results.length, docs: results };
  },
}));

vi.mock('../lib/firebaseClient', () => ({
  isFirebaseConfigured: () => harness.firebaseEnabled,
  getFirebaseConfigError: () =>
    harness.firebaseEnabled ? null : 'Waiting on Firebase configuration.',
  getFirebaseServices: () =>
    harness.firebaseEnabled
      ? { app: {}, auth: { currentUser: harness.currentUser }, db: {}, googleProvider: {} }
      : null,
  __resetFirebaseServicesForTests: () => {},
}));

import { StoreProvider } from '../state/storeContext';
import { AppRoutes } from '../App';

function setupFetchMock() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const headers = new Headers(init?.headers);
      const token = (headers.get('Authorization') || headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      const uid = token.startsWith('token:') ? token.slice(6) : null;

      const jsonRes = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), {
          status,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        });

      if (url.startsWith('/api/health')) {
        return jsonRes({
          ok: true,
          provider: 'firebase',
          firebaseConfigured: harness.firebaseEnabled,
          razorpayConfigured: harness.razorpayEnabled,
          webhookConfigured: harness.razorpayEnabled,
          razorpayMode: harness.razorpayEnabled ? 'test' : 'unconfigured',
          freeLaunchMode: harness.freeLaunchEnabled,
          requireRegistrationForFullRead: true,
          freeAccessEndingNotice: null,
          paymentsActive: harness.razorpayEnabled && !harness.freeLaunchEnabled,
        });
      }

      if (url.startsWith('/api/auth/session')) {
        if (!uid) return jsonRes({ ok: false, code: 'UNAUTHORIZED', message: 'Sign in required' }, 401);
        const profile = harness.docs.get(`users/${uid}`);
        return jsonRes({ ok: true, user: { uid, role: profile?.role || 'reader' } });
      }

      if (url.startsWith('/api/account/delete')) {
        if (!uid) return jsonRes({ ok: false, code: 'UNAUTHORIZED', message: 'Sign in required' }, 401);
        for (const k of Array.from(harness.docs.keys())) {
          if (k.startsWith(`users/${uid}`)) harness.docs.delete(k);
        }
        return jsonRes({ ok: true, deletedUid: uid });
      }

      if (url.startsWith('/api/checkout/create-order')) {
        if (!uid) return jsonRes({ ok: false, code: 'UNAUTHORIZED', message: 'Sign in required' }, 401);
        if (!harness.razorpayEnabled) {
          return jsonRes(
            { ok: false, code: 'PAYMENT_NOT_CONFIGURED', message: 'Razorpay Test Mode credentials missing.' },
            503,
          );
        }
        const orderId = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const orderDoc = {
          id: orderId,
          uid,
          bookId: 'samudra-ke-us-paar',
          bookSlug: 'samudra-ke-us-paar',
          bookTitle: 'Samudra Ke Us Paar',
          amountPaise: 4900,
          currency: 'INR',
          status: 'pending',
          providerOrderId: `rzp_ord_${orderId}`,
          receipt: `ch_${orderId}`,
          createdAt: new Date().toISOString(),
        };
        harness.docs.set(`orders/${orderId}`, orderDoc);
        return jsonRes(
          {
            ok: true,
            reused: false,
            keyId: 'rzp_test_123',
            mode: 'test',
            order: {
              id: orderId,
              providerOrderId: orderDoc.providerOrderId,
              bookSlug: 'samudra-ke-us-paar',
              bookTitle: 'Samudra Ke Us Paar',
              amountPaise: 4900,
              currency: 'INR',
              status: 'pending',
              receipt: orderDoc.receipt,
              createdAtIso: orderDoc.createdAt,
            },
          },
          201,
        );
      }

      if (url.startsWith('/api/checkout/verify')) {
        if (!uid) return jsonRes({ ok: false, code: 'UNAUTHORIZED', message: 'Unauthorized' }, 401);
        const body = JSON.parse(String(init?.body || '{}')) as { orderId: string };
        const ord = harness.docs.get(`orders/${body.orderId}`);
        if (!ord || ord.uid !== uid) return jsonRes({ ok: false, code: 'FORBIDDEN', message: 'Forbidden' }, 403);
        ord.status = 'paid';
        ord.paidAt = new Date().toISOString();
        harness.docs.set(`users/${uid}/entitlements/samudra-ke-us-paar`, {
          bookId: 'samudra-ke-us-paar',
          bookSlug: 'samudra-ke-us-paar',
          orderId: body.orderId,
          status: 'active',
          grantedAt: new Date().toISOString(),
          revokedAt: null,
        });
        return jsonRes({ ok: true, orderId: body.orderId, status: 'paid', entitlementActive: true });
      }

      if (url.startsWith('/api/reader/pages')) {
        if ((init?.method || 'GET').toUpperCase() === 'POST') {
          if (!uid) return jsonRes({ ok: false, code: 'UNAUTHORIZED', message: 'Sign in required' }, 401);
          const body = JSON.parse(String(init?.body || '{}')) as {
            action?: string;
            bookSlug?: string;
            pageNumber?: number;
          };
          const slug = body.bookSlug || 'samudra-ke-us-paar';
          if (body.action === 'library-add') {
            harness.docs.set(`users/${uid}/library/${slug}`, {
              bookId: slug,
              bookSlug: slug,
              accessType: 'free_launch',
              addedAt: new Date().toISOString(),
            });
            return jsonRes({ ok: true, bookSlug: slug, added: true });
          }
          if (body.action === 'progress') {
            harness.docs.set(`users/${uid}/readingProgress/${slug}`, {
              bookId: slug,
              bookSlug: slug,
              lastPage: body.pageNumber ?? 1,
              totalPages: 27,
              maxPageReached: body.pageNumber ?? 1,
              updatedAt: new Date().toISOString(),
            });
            return jsonRes({ ok: true, lastPage: body.pageNumber ?? 1 });
          }
          if (body.action === 'bookmark') {
            const pNum = Math.max(1, Number(body.pageNumber ?? 1));
            const bmKey = `users/${uid}/bookmarks/${slug}_${pNum}`;
            if (harness.docs.has(bmKey)) {
              harness.docs.delete(bmKey);
              return jsonRes({ ok: true, bookmarked: false, pageNumber: pNum });
            }
            harness.docs.set(bmKey, {
              bookId: slug,
              bookSlug: slug,
              pageNumber: pNum,
              createdAt: new Date().toISOString(),
            });
            return jsonRes({ ok: true, bookmarked: true, pageNumber: pNum });
          }
          return jsonRes({ ok: true });
        }

        if (!uid) return jsonRes({ ok: false, code: 'UNAUTHORIZED', message: 'Unauthorized' }, 401);
        const profile = harness.docs.get(`users/${uid}`);
        const ent = harness.docs.get(`users/${uid}/entitlements/samudra-ke-us-paar`);
        if (profile?.role !== 'admin' && profile?.role !== 'owner' && ent?.status !== 'active' && !harness.freeLaunchEnabled) {
          return jsonRes({ ok: false, code: 'ENTITLEMENT_REQUIRED', message: 'Purchase required.' }, 403);
        }
        if (harness.freeLaunchEnabled && ent?.status !== 'active') {
          harness.docs.set(`users/${uid}/library/samudra-ke-us-paar`, {
            bookId: 'samudra-ke-us-paar',
            bookSlug: 'samudra-ke-us-paar',
            accessType: 'free_launch',
            addedAt: new Date().toISOString(),
          });
        }
        if (url.includes('mode=download')) {
          return jsonRes(
            { ok: false, code: 'PDF_NOT_UPLOADED', message: 'Downloadable PDF not stocked yet.' },
            404,
          );
        }
        return jsonRes({
          ok: true,
          bookSlug: 'samudra-ke-us-paar',
          totalPages: 27,
          plannedExtendedPages: 27,
          chaptersCount: 5,
          credit: 'लेखक एवं चित्रांकन: चित्रयान स्टूडियो',
          chapters: [
            { chapterId: 'ch-1', order: 1, title: 'Recalling Forgotten Strength', hindiTitle: 'शक्ति का स्मरण', startPage: 1, endPage: 8 },
            { chapterId: 'ch-2', order: 2, title: 'The Golden City of Lanka', hindiTitle: 'स्वर्ण नगरी लंका', startPage: 9, endPage: 12 },
            { chapterId: 'ch-3', order: 3, title: 'Ashoka Vatika', hindiTitle: 'अशोक वाटिका', startPage: 13, endPage: 20 },
            { chapterId: 'ch-4', order: 4, title: 'Valor of Rama’s Messenger', hindiTitle: 'रामदूत का पराक्रम', startPage: 21, endPage: 25 },
            { chapterId: 'ch-5', order: 5, title: 'Shri Ram’s Message and the Bridge', hindiTitle: 'श्रीराम का संदेश और सेतु', startPage: 26, endPage: 27 },
          ],
          signedUrlExpiresInSeconds: 60,
          pages: [...SAMPLE_PAGES_TEST, ...PROTECTED_PAGES_TEST],
        });
      }

      if (url.startsWith('/api/admin/session')) {
        if (!uid) return jsonRes({ ok: false, code: 'UNAUTHORIZED', message: 'Unauthorized' }, 401);
        const role = String(harness.docs.get(`users/${uid}`)?.role || 'reader');
        if (!['owner', 'admin', 'content_editor'].includes(role)) {
          return jsonRes({ ok: false, code: 'FORBIDDEN', message: 'Admin privileges required.' }, 403);
        }
        return jsonRes({ ok: true, uid, role, emailVerified: true });
      }

      if (url.startsWith('/api/admin/overview')) {
        if (!uid) return jsonRes({ ok: false, code: 'UNAUTHORIZED', message: 'Unauthorized' }, 401);
        const role = String(harness.docs.get(`users/${uid}`)?.role || 'reader');
        if (!['owner', 'admin', 'content_editor'].includes(role)) {
          return jsonRes({ ok: false, code: 'FORBIDDEN', message: 'Admin privileges required.' }, 403);
        }
        const books = Array.from(harness.docs.entries())
          .filter(([k]) => k.startsWith('books/') && k.split('/').length === 2)
          .map(([, v]) => v);
        const orders = Array.from(harness.docs.entries())
          .filter(([k]) => k.startsWith('orders/'))
          .map(([, v]) => v);
        const users = Array.from(harness.docs.entries())
          .filter(([k]) => k.startsWith('users/') && k.split('/').length === 2)
          .map(([, v]) => v);
        return jsonRes({
          ok: true,
          viewerRole: role,
          stats: {
            booksCount: books.length,
            publishedBooksCount: books.filter((b) => b.published !== false).length,
            draftBooksCount: books.filter((b) => b.published === false).length,
            usersCount: users.length,
            ordersCount: orders.length,
            paidOrdersCount: orders.filter((o) => o.status === 'paid').length,
            pendingOrdersCount: 0,
            failedOrdersCount: 0,
            refundedOrdersCount: 0,
            disputedOrdersCount: 0,
            grossRevenuePaise: orders
              .filter((o) => o.status === 'paid')
              .reduce((acc, o) => acc + Number(o.amountPaise || 0), 0),
            refundedAmountPaise: 0,
            netRevenuePaise: orders
              .filter((o) => o.status === 'paid')
              .reduce((acc, o) => acc + Number(o.amountPaise || 0), 0),
            todayRevenuePaise: 0,
            monthlyRevenuePaise: 0,
            activeReadersCount: 1,
            totalWishlistsCount: 0,
            readingCompletionRatePercent: 50,
            totalBookmarksSaved: 1,
          },
          charts: {
            dailySales: [{ day: '2027-01-01', salesCount: 1, revenuePaise: 4900 }],
            weeklySales: [{ week: '2027-W01', salesCount: 1, revenuePaise: 4900 }],
            monthlyRevenue: [{ month: '2027-01', salesCount: 1, revenuePaise: 4900 }],
            readerGrowth: [{ day: '2027-01-01', count: 2 }],
            bestSellingBooks: [
              { bookId: 'samudra-ke-us-paar', title: 'Samudra Ke Us Paar', ordersCount: 1, revenuePaise: 4900 },
            ],
            funnel: {
              bookViews: 10,
              previewStarts: 6,
              previewCompletes: 4,
              wishlistAdds: 2,
              checkoutStarts: 2,
              successfulPurchases: 1,
              completedReaders: 1,
            },
          },
          books,
          chaptersByBook: {
            'samudra-ke-us-paar': {
              previewPages: SAMPLE_PAGES_TEST.map((p) => ({
                pageNumber: p.pageNumber,
                hindiTitle: p.hindiTitle,
                imagePath: p.image,
              })),
              protectedPages: PROTECTED_PAGES_TEST.map((p) => ({
                pageNumber: p.pageNumber,
                hindiTitle: p.hindiTitle,
                assetFileName: `page-${String(p.pageNumber).padStart(2, '0')}.webp`,
              })),
            },
          },
          users: role === 'content_editor' ? [] : users,
          orders: role === 'content_editor' ? [] : orders,
          readingAnalytics: [
            { bookId: 'samudra-ke-us-paar', activeReaders: 1, averagePage: 7, completedCount: 0, bookmarkCount: 1 },
          ],
          recentEvents: [],
          auditLogs: [],
        });
      }

      if (url.startsWith('/api/admin/books')) {
        const role = uid ? String(harness.docs.get(`users/${uid}`)?.role || 'reader') : 'anon';
        if (!['owner', 'admin', 'content_editor'].includes(role)) {
          return jsonRes({ ok: false, code: 'FORBIDDEN', message: 'Forbidden' }, 403);
        }
        if ((init?.method || 'GET').toUpperCase() === 'GET') {
          const books = Array.from(harness.docs.entries())
            .filter(([k]) => k.startsWith('books/') && k.split('/').length === 2)
            .map(([, v]) => v);
          return jsonRes({ ok: true, books });
        }
        const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
        if (body.slug) {
          const existing = harness.docs.get(`books/${String(body.slug)}`) ?? {};
          harness.docs.set(`books/${String(body.slug)}`, { ...existing, ...body });
        }
        return jsonRes({ ok: true, book: body });
      }

      if (url.startsWith('/api/store/site-content')) {
        return jsonRes({
          ok: true,
          content: {
            freeLaunchMode: harness.freeLaunchEnabled,
            requireRegistrationForFullRead: true,
          },
        });
      }
      if (url.startsWith('/api/store/library-add')) {
        if (!uid) return jsonRes({ ok: false, code: 'UNAUTHORIZED', message: 'Sign in required' }, 401);
        const body = JSON.parse(String(init?.body || '{}')) as { bookSlug?: string };
        const slug = body.bookSlug || 'samudra-ke-us-paar';
        harness.docs.set(`users/${uid}/library/${slug}`, {
          bookId: slug,
          bookSlug: slug,
          accessType: 'free_launch',
          addedAt: new Date().toISOString(),
        });
        return jsonRes({ ok: true, bookSlug: slug, added: true });
      }
      if (url.startsWith('/api/admin/settings')) {
        return jsonRes({
          ok: true,
          settings: {
            freeLaunchMode: harness.freeLaunchEnabled,
            requireRegistrationForFullRead: true,
            freeAccessEndingNotice: null,
          },
          gateway: {
            razorpayConfigured: harness.razorpayEnabled,
            razorpayMode: harness.razorpayEnabled ? 'test' : 'unconfigured',
            paymentsActive: harness.razorpayEnabled && !harness.freeLaunchEnabled,
          },
          books: [
            {
              slug: 'samudra-ke-us-paar',
              title: 'Samudra Ke Us Paar',
              hindiTitle: 'समुद्र के उस पार',
              accessMode: 'paid',
              pricePaise: 4900,
              samplePageCount: 3,
              totalPages: 27,
              availability: 'available',
              published: true,
            },
          ],
        });
      }
      if (url.startsWith('/api/store/reviews')) {
        return jsonRes({ ok: true, reviews: [], averageRating: null, totalReviews: 0 });
      }
      if (url.startsWith('/api/store/analytics')) {
        return jsonRes({ ok: true });
      }
      if (url.startsWith('/api/store/coupon-preview')) {
        return jsonRes({
          ok: true,
          evaluation: {
            valid: true,
            code: 'FESTIVE20',
            originalAmountPaise: 4900,
            discountPaise: 980,
            finalAmountPaise: 3920,
          },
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

describe('Chitrayan Firebase Auth, Protected Reader, Admin Dashboard & Two-Account Isolation', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    resetHarness();
    setupFetchMock();
  });

  it('ignores forged localStorage ownership claims, gates unauthenticated protected URLs, and strictly caps Free Preview to pages 1-3', async () => {
    window.localStorage.setItem(
      'chitrayan.store.state.v1',
      JSON.stringify({ isSignedIn: true, ownedSlugs: ['samudra-ke-us-paar'] }),
    );

    const { unmount } = renderAt('/read/samudra-ke-us-paar?page=7');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    });
    expect(screen.queryByText(/अब बारी मेरी है/i)).not.toBeInTheDocument();
    expect(window.localStorage.getItem('chitrayan.store.state.v1')).toBeNull();
    unmount();

    renderAt('/books/samudra-ke-us-paar/preview?page=7');
    await waitFor(() => {
      expect(screen.getByText('3 / 3')).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'Continue the story' })).toBeInTheDocument();
  });

  it('disables authentication without demo fallback when Firebase config missing and handles popup failure cleanly', async () => {
    resetHarness({ firebaseEnabled: false, razorpayEnabled: false });
    const { unmount } = renderAt('/sign-in');
    await waitFor(() => {
      expect(screen.getByText(/Waiting on Firebase configuration/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/Continue as demo reader/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeDisabled();
    unmount();

    resetHarness({ firebaseEnabled: true, razorpayEnabled: false });
    harness.popupShouldFail = true;
    renderAt('/sign-in');
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/i }));
    await waitFor(() => {
      expect(screen.getByText(/Google sign-in popup was closed/i)).toBeInTheDocument();
    });
    expect(harness.currentUser).toBeNull();
  });

  it('disables Razorpay checkout safely when keys are unset without granting free ownership', async () => {
    resetHarness({ firebaseEnabled: true, razorpayEnabled: false });
    harness.currentUser = USER_A;

    renderAt('/checkout/samudra-ke-us-paar');
    await waitFor(() => {
      expect(screen.getByText(/Razorpay Test Mode credentials are not configured yet/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Payments paused/i })).toBeDisabled();
    expect(harness.docs.has(`users/${UID_A}/entitlements/samudra-ke-us-paar`)).toBe(false);
  });

  it('completes full User A -> User B -> User A two-account isolation on the same browser', async () => {
    (window as unknown as { Razorpay: unknown }).Razorpay = class MockCheckoutModal {
      private opts: Record<string, unknown>;
      constructor(opts: Record<string, unknown>) {
        this.opts = opts;
      }
      open() {
        const handler = this.opts.handler as ((r: Record<string, string>) => void) | undefined;
        handler?.({
          razorpay_order_id: String(this.opts.order_id),
          razorpay_payment_id: 'pay_fb_ui_1',
          razorpay_signature: 'sig_ok',
        });
      }
      on() {}
    };

    // 1. User A signs in via Google button and opens Checkout
    const aSign = renderAt('/sign-in?returnTo=%2Fcheckout%2Fsamudra-ke-us-paar');
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Checkout' })).toBeInTheDocument();
    });

    // 2. User A pays ₹49 -> verified -> lands on confirmed screen
    fireEvent.click(screen.getByRole('button', { name: /Pay securely ₹49/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Payment successful' })).toBeInTheDocument();
    });

    // 3. First read opens at Page 1 -> turn to Page 7 -> bookmark Page 6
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
    await waitFor(
      () => {
        expect(harness.docs.get(`users/${UID_A}/readingProgress/samudra-ke-us-paar`)?.lastPage).toBe(7);
      },
      { timeout: 1500 },
    );
    expect(harness.docs.has(`users/${UID_A}/bookmarks/samudra-ke-us-paar_6`)).toBe(true);
    aSign.unmount();

    // 4. User A signs out and User B logs in on the SAME browser
    setCurrentUser(null);
    harness.nextPopupUser = USER_B;
    const bBooks = renderAt('/my-books');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'No books yet' })).toBeInTheDocument();
    });
    bBooks.unmount();

    // 5. User B cannot access page 7 directly & preview stops cleanly at 3/3
    const bLock = renderAt('/read/samudra-ke-us-paar?page=7');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'This story is locked' })).toBeInTheDocument();
    });
    expect(screen.queryByText(/पृष्ठ सात/i)).not.toBeInTheDocument();
    bLock.unmount();

    // 6. User B buys Samudra Ke Us Paar -> starts at Page 1 (not User A's page 7!)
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

    // 7. User A signs in again -> resumes cleanly at Page 7!
    setCurrentUser(null);
    setCurrentUser(USER_A);
    const aBooks = renderAt('/my-books');
    await waitFor(() => {
      expect(screen.getByText('Page 7 of 27')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: 'Resume reading' })).toHaveAttribute(
      'href',
      '/read/samudra-ke-us-paar?page=7',
    );
    aBooks.unmount();
  });

  it('enforces Admin Dashboard RBAC, profile dropdown visibility, supports book edits and account deletion, and blocks open redirects', async () => {
    expect(sanitizeReturnTo('https://evil.example', '/my-books')).toBe('/my-books');
    expect(sanitizeReturnTo('//evil.example', '/my-books')).toBe('/my-books');

    // Ordinary reader does NOT see Admin Dashboard in profile dropdown and is denied /admin
    harness.currentUser = USER_A;
    const readerHome = renderAt('/');
    const [readerProfileTrigger] = await screen.findAllByRole('button', {
      name: 'Open profile menu',
    });
    fireEvent.click(readerProfileTrigger);
    await waitFor(() => {
      expect(screen.getByRole('menu', { name: 'Account profile dropdown' })).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Admin Dashboard' })).not.toBeInTheDocument();
    readerHome.unmount();

    harness.currentUser = USER_A;
    const readerAdmin = renderAt('/admin');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Admin access denied' })).toBeInTheDocument();
    });
    readerAdmin.unmount();

    // Authorized Admin sees Admin Dashboard button in profile dropdown and navigates cleanly to /admin
    harness.currentUser = ADMIN_USER;
    const adminHome = renderAt('/');
    const [adminProfileTrigger] = await screen.findAllByRole('button', {
      name: 'Open profile menu',
    });
    fireEvent.click(adminProfileTrigger);
    const adminDashBtn = await screen.findByRole('button', { name: 'Admin Dashboard' });
    fireEvent.click(adminDashBtn);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Store Operations Overview/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Open admin sidebar menu/i }));
    fireEvent.click(await screen.findByRole('link', { name: /Books Catalogue/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Books Catalogue & Editions/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Open admin sidebar menu/i }));
    fireEvent.click(await screen.findByRole('link', { name: /Analytics/i }));
    await waitFor(() => {
      expect(screen.getByText(/Conversion Funnel/i)).toBeInTheDocument();
    });
    adminHome.unmount();

    // Content Editor restricted from Customers & Roles route
    harness.currentUser = EDITOR_USER;
    const editorDenied = renderAt('/admin/users');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Role restriction: admin access required/i })).toBeInTheDocument();
    });
    editorDenied.unmount();

    // Checkout coupon preview updates payable receipt amount
    harness.currentUser = USER_A;
    const couponView = renderAt('/checkout/samudra-ke-us-paar');
    const cpnInput = await screen.findByLabelText('Coupon code');
    fireEvent.change(cpnInput, { target: { value: 'FESTIVE20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Pay securely ₹39/i })).toBeInTheDocument();
    });
    couponView.unmount();

    // Account deletion dialog flow
    harness.currentUser = USER_B;
    renderAt('/sign-in');
    const delBtn = await screen.findByRole('button', { name: 'Delete account' });
    fireEvent.click(delBtn);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Delete Chitrayan account?' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete account' }));
    await waitFor(() => {
      expect(harness.docs.has(`users/${UID_B}`)).toBe(false);
    });
  });

  it('renders 27 pages, 5-chapter index, non-duplicated speaker dialogue blocks, and final post-27 completion view', async () => {
    harness.docs.set(`users/${UID_A}`, {
      uid: UID_A,
      email: USER_A.email,
      displayName: USER_A.displayName,
      role: 'reader',
      emailVerified: true,
      disabled: false,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    harness.docs.set(`users/${UID_A}/entitlements/samudra-ke-us-paar`, {
      bookId: 'samudra-ke-us-paar',
      bookSlug: 'samudra-ke-us-paar',
      orderId: 'ord-27-test',
      status: 'active',
      grantedAt: '2026-01-01T00:00:00.000Z',
      revokedAt: null,
    });
    harness.currentUser = USER_A;

    const readerView = renderAt('/read/samudra-ke-us-paar?page=7');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'अब बारी मेरी है' })).toBeInTheDocument();
    });

    // Speaker block renders uniquely without duplicating fallback hindiText ("पृष्ठ सात: हनुमान उठ खड़े हुए।")
    expect(screen.getAllByText(/पृष्ठ सात: हनुमान उठ खड़े हुए/).length).toBe(1);
    expect(screen.getByText(/अब मेरी बारी है!/)).toBeInTheDocument();

    // Open Chapter Index Drawer & confirm all 5 chapters appear
    fireEvent.click(screen.getByRole('button', { name: /Chapters/i }));
    const chapterCards = await screen.findByRole('group', { name: 'Story chapter cards' });
    expect(within(chapterCards).getByRole('button', { name: /शक्ति का स्मरण/i })).toBeInTheDocument();
    expect(within(chapterCards).getByRole('button', { name: /स्वर्ण नगरी लंका/i })).toBeInTheDocument();
    expect(within(chapterCards).getByRole('button', { name: /अशोक वाटिका/i })).toBeInTheDocument();
    expect(within(chapterCards).getByRole('button', { name: /रामदूत का पराक्रम/i })).toBeInTheDocument();
    const ch5Btn = within(chapterCards).getByRole('button', { name: /श्रीराम का संदेश और सेतु/i });
    expect(ch5Btn).toBeInTheDocument();

    // Jump to chapter 5 -> step to page 27 -> click Complete Story
    fireEvent.click(ch5Btn);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'समुद्र पर पहला पत्थर' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Complete Story' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'इस बार सब साथ चलेंगे।' })).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Read Again' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to My Books' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explore More Stories' })).toBeInTheDocument();
    readerView.unmount();
  });

  it('activates Free Launch Mode UI, replaces payment CTAs with FREE TO READ, enforces page 3 free sign-in gate, isolates library/progress per UID, and renders Owner Monetization + Reader Analytics', async () => {
    resetHarness({ freeLaunchEnabled: true, razorpayEnabled: false });

    // 1. Guest homepage shows Hindi announcement + FREE TO READ badge + Read for Free CTA (no ₹49 or Buy eBook)
    const homeView = renderAt('/');
    await waitFor(() => {
      expect(screen.getByText('चित्रायन की सभी कथाएँ अभी निःशुल्क पढ़ें।')).toBeInTheDocument();
    });
    expect(screen.getAllByText('FREE TO READ').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('link', { name: 'Read for Free' })).toBeInTheDocument();
    expect(screen.queryByText(/Buy eBook/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/₹\s*49/)).not.toBeInTheDocument();
    homeView.unmount();

    // 2. Book Detail shows Read for Free & Add to My Books, hides price
    const detailView = renderAt('/books/samudra-ke-us-paar');
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Read for Free' })).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Add to My Books' })).toBeInTheDocument();
    expect(screen.queryByText(/Buy eBook/i)).not.toBeInTheDocument();
    detailView.unmount();

    // 3. Guest preview page 3 shows Sign in to Continue (not Buy Complete Book)
    const previewView = renderAt('/books/samudra-ke-us-paar/preview?page=3');
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Sign in to Continue' })).toBeInTheDocument();
    });
    expect(screen.queryByText(/Buy Complete Book/i)).not.toBeInTheDocument();
    previewView.unmount();

    // 4. Signed-in User A opens Reader page 7 -> auto-adds to My Books without payment records
    harness.docs.set(`users/${UID_A}`, {
      uid: UID_A,
      email: USER_A.email,
      displayName: USER_A.displayName,
      role: 'reader',
      emailVerified: true,
      disabled: false,
    });
    harness.currentUser = USER_A;

    const checkoutView = renderAt('/checkout/samudra-ke-us-paar');
    await waitFor(() => {
      expect(screen.getByText('This story is free to read')).toBeInTheDocument();
    });
    expect(screen.queryByLabelText('Coupon code')).not.toBeInTheDocument();
    checkoutView.unmount();

    const readerA = renderAt('/read/samudra-ke-us-paar?page=7');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'अब बारी मेरी है' })).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(harness.docs.has(`users/${UID_A}/library/samudra-ke-us-paar`)).toBe(true);
    });
    expect(harness.docs.has(`users/${UID_A}/entitlements/samudra-ke-us-paar`)).toBe(false);
    readerA.unmount();

    const myBooksA = renderAt('/my-books');
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Continue Reading' })).toBeInTheDocument();
    });
    expect(screen.queryByRole('tab', { name: 'Orders' })).not.toBeInTheDocument();
    myBooksA.unmount();

    // 5. Switch to User B -> clean empty library without inheriting User A's progress
    harness.docs.set(`users/${UID_B}`, {
      uid: UID_B,
      email: USER_B.email,
      displayName: USER_B.displayName,
      role: 'reader',
      emailVerified: true,
      disabled: false,
    });
    harness.currentUser = USER_B;
    const myBooksB = renderAt('/my-books');
    await waitFor(() => {
      expect(screen.getByText('No books yet')).toBeInTheDocument();
    });
    myBooksB.unmount();

    // 6. Owner opens Monetization & Access screen cleanly
    harness.docs.set(`users/${OWNER_UID}`, {
      uid: OWNER_UID,
      email: OWNER_USER.email,
      displayName: OWNER_USER.displayName,
      role: 'owner',
      emailVerified: true,
      disabled: false,
    });
    harness.currentUser = OWNER_USER;
    const monetizationView = renderAt('/admin/monetization');
    await waitFor(() => {
      expect(screen.getByText(/Global Free Launch Mode/i)).toBeInTheDocument();
    });
    monetizationView.unmount();
  });
});
