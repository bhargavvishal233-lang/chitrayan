// @vitest-environment node
import crypto from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const USER_A_UID = 'firebase-uid-user-a-111';
const USER_B_UID = 'firebase-uid-user-b-222';
const ADMIN_UID = 'firebase-uid-admin-999';
const OWNER_UID = 'firebase-uid-owner-000';
const EDITOR_UID = 'firebase-uid-editor-555';

interface MockDocNode {
  data: Record<string, unknown>;
}

const storeMap = new Map<string, MockDocNode>();
const authUsers = new Map<string, { uid: string; email: string; emailVerified: boolean; name: string; disabled?: boolean; secondFactor?: string | null }>();
const revokedUids = new Set<string>();
let rzpOrdersCreated: Array<Record<string, unknown>> = [];
const rzpPaymentsById = new Map<string, Record<string, unknown>>();
let currentAuthTimeOffsetSec = 10;

function resetFirebaseMockState() {
  storeMap.clear();
  authUsers.clear();
  revokedUids.clear();
  rzpOrdersCreated = [];
  rzpPaymentsById.clear();
  currentAuthTimeOffsetSec = 10;
  delete process.env.REQUIRE_ADMIN_MFA;

  authUsers.set('token-user-a', {
    uid: USER_A_UID,
    email: 'aarav@example.com',
    emailVerified: true,
    name: 'Aarav',
  });
  authUsers.set('token-user-b', {
    uid: USER_B_UID,
    email: 'meera@example.com',
    emailVerified: true,
    name: 'Meera',
  });
  authUsers.set('token-admin', {
    uid: ADMIN_UID,
    email: 'admin@chitrayan.example',
    emailVerified: true,
    name: 'Curator',
  });
  authUsers.set('token-admin-unverified', {
    uid: 'admin-unverified-uid',
    email: 'unverified@chitrayan.example',
    emailVerified: false,
    name: 'Unverified',
  });
  authUsers.set('token-owner', {
    uid: OWNER_UID,
    email: 'owner@chitrayan.example',
    emailVerified: true,
    name: 'Founder Owner',
  });
  authUsers.set('token-editor', {
    uid: EDITOR_UID,
    email: 'editor@chitrayan.example',
    emailVerified: true,
    name: 'Content Editor',
  });

  storeMap.set(`users/${USER_A_UID}`, {
    data: { uid: USER_A_UID, email: 'aarav@example.com', displayName: 'Aarav', role: 'reader', disabled: false },
  });
  storeMap.set(`users/${USER_B_UID}`, {
    data: { uid: USER_B_UID, email: 'meera@example.com', displayName: 'Meera', role: 'reader', disabled: false },
  });
  storeMap.set(`users/${ADMIN_UID}`, {
    data: { uid: ADMIN_UID, email: 'admin@chitrayan.example', displayName: 'Curator', role: 'admin', disabled: false, emailVerified: true },
  });
  storeMap.set(`users/admin-unverified-uid`, {
    data: { uid: 'admin-unverified-uid', email: 'unverified@chitrayan.example', displayName: 'Unverified', role: 'admin', disabled: false, emailVerified: false },
  });
  storeMap.set(`users/${OWNER_UID}`, {
    data: { uid: OWNER_UID, email: 'owner@chitrayan.example', displayName: 'Founder Owner', role: 'owner', disabled: false, emailVerified: true },
  });
  storeMap.set(`users/${EDITOR_UID}`, {
    data: { uid: EDITOR_UID, email: 'editor@chitrayan.example', displayName: 'Content Editor', role: 'content_editor', disabled: false, emailVerified: true },
  });

  storeMap.set('books/samudra-ke-us-paar', {
    data: {
      id: 'samudra-ke-us-paar',
      slug: 'samudra-ke-us-paar',
      sku: 'CHIT-RAM-001',
      title: 'Samudra Ke Us Paar',
      hindiTitle: 'समुद्र के उस पार',
      collection: 'Ramayana',
      totalPages: 10,
      plannedExtendedPages: 27,
      samplePageCount: 3,
      pricePaise: 4900,
      currency: 'INR',
      availability: 'available',
      published: true,
    },
  });

  storeMap.set('books/samudra-ke-us-paar/previewPages/page-01', {
    data: {
      pageId: 'page-01',
      pageNumber: 1,
      hindiTitle: 'सागर तट पर मौन',
      englishSubtitle: 'Silence by the southern shore',
      hindiText: 'दक्षिण के विशाल सागर तट पर वानर दल ठिठक गया।',
      imagePath: '/art/library-shoreline-hanuman.webp',
      altText: 'Page 1',
    },
  });

  storeMap.set('protectedBooks/samudra-ke-us-paar/pages/page-07', {
    data: {
      pageId: 'page-07',
      pageNumber: 7,
      hindiTitle: 'अब बारी मेरी है',
      englishSubtitle: 'Now it is my turn',
      hindiText: 'हवा का एक झोंका आया। हनुमान उठ खड़े हुए।',
      assetFileName: 'page-07.webp',
      pdfFileName: 'samudra-ke-us-paar.pdf',
      altText: 'Page 7 art',
    },
  });
}

function applyFieldTransforms(
  base: Record<string, unknown>,
  incoming: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(incoming)) {
    if (v && typeof v === 'object' && '__inc' in v) {
      out[k] = Number(out[k] || 0) + Number((v as { __inc: number }).__inc);
    } else if (v && typeof v === 'object' && '__serverTs' in v) {
      out[k] = new Date().toISOString();
    } else {
      out[k] = v;
    }
  }
  return out;
}

function makeDocRef(docPath: string) {
  const parts = docPath.split('/');
  const id = parts[parts.length - 1];
  const parentPath = parts.slice(0, -1).join('/');
  const grandParentPath = parts.slice(0, -2).join('/');
  return {
    id,
    path: docPath,
    parent: parentPath
      ? {
          id: parts[parts.length - 2],
          path: parentPath,
          parent: grandParentPath
            ? { id: parts[parts.length - 3], path: grandParentPath }
            : null,
        }
      : null,
    collection(sub: string) {
      return makeCollectionRef(`${docPath}/${sub}`);
    },
    async get() {
      const node = storeMap.get(docPath);
      return {
        id,
        ref: makeDocRef(docPath),
        exists: Boolean(node),
        data: () => (node ? { ...node.data } : undefined),
      };
    },
    async set(data: Record<string, unknown>, opts?: { merge?: boolean }) {
      const existing = opts?.merge ? storeMap.get(docPath)?.data ?? {} : {};
      storeMap.set(docPath, { data: applyFieldTransforms(existing, data) });
    },
    async update(data: Record<string, unknown>) {
      const existing = storeMap.get(docPath)?.data ?? {};
      storeMap.set(docPath, { data: applyFieldTransforms(existing, data) });
    },
    async delete() {
      storeMap.delete(docPath);
    },
  };
}

function makeQuery(
  prefix: string,
  filters: Array<(d: Record<string, unknown>) => boolean> = [],
  orderField: { field: string; dir: 'asc' | 'desc' } | null = null,
  limitN: number | null = null,
  isCollectionGroup = false,
) {
  const q = {
    where(field: string, _op: string, val: unknown) {
      return makeQuery(
        prefix,
        [...filters, (d) => d[field] === val],
        orderField,
        limitN,
        isCollectionGroup,
      );
    },
    orderBy(field: string, dir: 'asc' | 'desc' = 'asc') {
      return makeQuery(prefix, filters, { field, dir }, limitN, isCollectionGroup);
    },
    limit(n: number) {
      return makeQuery(prefix, filters, orderField, n, isCollectionGroup);
    },
    async get() {
      const depthSegments = prefix.split('/').length + 1;
      const docs: Array<{ id: string; ref: ReturnType<typeof makeDocRef>; exists: boolean; data: () => Record<string, unknown> }> = [];
      for (const [k, v] of storeMap.entries()) {
        if (isCollectionGroup) {
          const segs = k.split('/');
          if (segs[segs.length - 2] !== prefix) continue;
        } else {
          if (!k.startsWith(prefix + '/')) continue;
          if (k.split('/').length !== depthSegments) continue;
        }
        if (filters.every((fn) => fn(v.data))) {
          const ref = makeDocRef(k);
          docs.push({
            id: ref.id,
            ref,
            exists: true,
            data: () => ({ ...v.data }),
          });
        }
      }
      if (orderField) {
        docs.sort((a, b) => {
          const av = a.data()[orderField.field];
          const bv = b.data()[orderField.field];
          if (av === bv) return 0;
          const cmp = String(av ?? '') < String(bv ?? '') || Number(av) < Number(bv) ? -1 : 1;
          return orderField.dir === 'desc' ? -cmp : cmp;
        });
      }
      const sliced = limitN ? docs.slice(0, limitN) : docs;
      return {
        empty: sliced.length === 0,
        size: sliced.length,
        docs: sliced,
      };
    },
  };
  return q;
}

function makeCollectionRef(colPath: string) {
  return {
    ...makeQuery(colPath),
    doc(id: string) {
      return makeDocRef(`${colPath}/${id}`);
    },
  };
}

const fakeFirestore = {
  collection: (name: string) => makeCollectionRef(name),
  collectionGroup: (sub: string) => makeQuery(sub, [], null, null, true),
  batch() {
    const ops: Array<() => void> = [];
    return {
      set(ref: ReturnType<typeof makeDocRef>, data: Record<string, unknown>, opts?: { merge?: boolean }) {
        ops.push(() => {
          const existing = opts?.merge ? storeMap.get(ref.path)?.data ?? {} : {};
          storeMap.set(ref.path, { data: { ...existing, ...data } });
        });
      },
      update(ref: ReturnType<typeof makeDocRef>, data: Record<string, unknown>) {
        ops.push(() => {
          const existing = storeMap.get(ref.path)?.data ?? {};
          storeMap.set(ref.path, { data: { ...existing, ...data } });
        });
      },
      delete(ref: ReturnType<typeof makeDocRef>) {
        ops.push(() => {
          storeMap.delete(ref.path);
        });
      },
      async commit() {
        for (const fn of ops) fn();
      },
    };
  },
  async runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
    const tx = {
      async get(target: { get?: () => Promise<unknown> }) {
        return target.get?.();
      },
      set(ref: ReturnType<typeof makeDocRef>, data: Record<string, unknown>, opts?: { merge?: boolean }) {
        const existing = opts?.merge ? storeMap.get(ref.path)?.data ?? {} : {};
        storeMap.set(ref.path, { data: applyFieldTransforms(existing, data) });
      },
      update(ref: ReturnType<typeof makeDocRef>, data: Record<string, unknown>) {
        const existing = storeMap.get(ref.path)?.data ?? {};
        storeMap.set(ref.path, { data: applyFieldTransforms(existing, data) });
      },
      delete(ref: ReturnType<typeof makeDocRef>) {
        storeMap.delete(ref.path);
      },
    };
    return fn(tx);
  },
};

vi.mock('firebase-admin/app', () => ({
  cert: vi.fn((c) => c),
  getApps: () => [{}],
  getApp: () => ({}),
  initializeApp: vi.fn(() => ({})),
}));

vi.mock('firebase-admin/auth', () => ({
  getAuth: () => ({
    async verifyIdToken(token: string, checkRevoked = false) {
      const u = authUsers.get(token);
      if (!u) throw new Error('Invalid Firebase ID token');
      if (checkRevoked && revokedUids.has(u.uid)) {
        throw new Error('Firebase ID token has been revoked');
      }
      return {
        uid: u.uid,
        email: u.email,
        email_verified: u.emailVerified,
        name: u.name,
        auth_time: Math.floor(Date.now() / 1000) - currentAuthTimeOffsetSec,
        firebase: u.secondFactor ? { sign_in_second_factor: u.secondFactor } : {},
      };
    },
    async revokeRefreshTokens(uid: string) {
      revokedUids.add(uid);
    },
    async deleteUser(uid: string) {
      for (const [k, v] of authUsers.entries()) {
        if (v.uid === uid) authUsers.delete(k);
      }
    },
    async updateUser(uid: string, props: Record<string, unknown>) {
      for (const v of authUsers.values()) {
        if (v.uid === uid && typeof props.disabled === 'boolean') {
          v.disabled = props.disabled;
        }
      }
    },
  }),
}));

vi.mock('firebase-admin/firestore', () => ({
  getFirestore: () => fakeFirestore,
  FieldValue: {
    increment: (n: number) => ({ __inc: n }),
    serverTimestamp: () => ({ __serverTs: true }),
  },
  Timestamp: {
    now: () => ({ toDate: () => new Date(), toMillis: () => Date.now() }),
    fromDate: (d: Date) => ({ toDate: () => d, toMillis: () => d.getTime() }),
  },
}));

vi.mock('razorpay', () => ({
  default: class MockRazorpay {
    orders = {
      async create(opts: Record<string, unknown>) {
        const ord = {
          id: `order_fb_${rzpOrdersCreated.length + 1}`,
          amount: opts.amount,
          currency: opts.currency,
          receipt: opts.receipt,
          status: 'created',
        };
        rzpOrdersCreated.push(ord);
        return ord;
      },
      async fetchPayments(orderId: string) {
        return {
          items: Array.from(rzpPaymentsById.values()).filter((p) => p.order_id === orderId),
        };
      },
    };
    payments = {
      async fetch(id: string) {
        const found = rzpPaymentsById.get(id);
        if (!found) throw new Error('Payment not found');
        return found;
      },
    };
  },
}));

import { GET as healthGet } from '../../api/health.js';
import { POST as sessionPost } from '../../api/auth/session.js';
import { POST as deleteAccountPost } from '../../api/account/delete.js';
import { POST as checkoutDispatchPost } from '../../api/checkout.js';
import { POST as webhookPost } from '../../api/webhooks/razorpay.js';
import { GET as readerPagesGet, POST as readerPagesPost } from '../../api/reader/pages.js';
import { GET as readerAssetGet } from '../../api/reader/asset.js';
import { GET as storeGet, POST as storePost } from '../../api/store.js';
import {
  DELETE as adminDispatchDelete,
  GET as adminDispatchGet,
  OPTIONS as adminDispatchOptions,
  PATCH as adminDispatchPatch,
  POST as adminDispatchPost,
} from '../../api/admin.js';

const createOrderPost = checkoutDispatchPost;
const verifyPost = checkoutDispatchPost;
const cancelPost = checkoutDispatchPost;
const reconcilePost = checkoutDispatchPost;
const adminOverviewGet = adminDispatchGet;
const adminBooksPost = adminDispatchPost;
const adminChaptersPost = adminDispatchPost;
const adminUsersPatch = adminDispatchPatch;

function setTestEnv() {
  process.env.FIREBASE_PROJECT_ID = 'chitrayan-test';
  process.env.FIREBASE_CLIENT_EMAIL = 'firebase-admin@chitrayan-test.iam.gserviceaccount.com';
  process.env.FIREBASE_PRIVATE_KEY = '-----BEGIN PRIVATE KEY-----\ntest\n-----END PRIVATE KEY-----\n';
  process.env.ASSET_SIGNING_SECRET = 'chitrayan_test_asset_signing_secret_32bytes';
  process.env.RAZORPAY_KEY_ID = 'rzp_test_chitrayan123';
  process.env.RAZORPAY_KEY_SECRET = 'rzp_secret_test_only';
  process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_webhook_secret_test_only';
  delete process.env.FREE_LAUNCH_MODE;
  delete process.env.RAZORPAY_ALLOW_LIVE;
}

describe('Firebase + Vercel API Security, Checkout, Webhooks, Protected Assets & Admin', () => {
  beforeEach(() => {
    resetFirebaseMockState();
    setTestEnv();
  });

  it('health endpoint reports Firebase readiness & keeps secrets private with no-store header', async () => {
    const res = await healthGet(new Request('http://localhost/api/health'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('no-store');
    const json = await res.json();
    expect(json).toMatchObject({
      ok: true,
      provider: 'firebase',
      firebaseConfigured: true,
      razorpayConfigured: true,
      webhookConfigured: true,
      razorpayMode: 'test',
    });
  });

  it('syncs Firebase user session safely without elevating roles and enforces recent auth for account deletion', async () => {
    const sessRes = await sessionPost(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { Authorization: 'Bearer token-user-a' },
      }),
    );
    expect(sessRes.status).toBe(200);
    expect((await sessRes.json()).user.role).toBe('reader');

    // Stale login (> 15 min) cannot delete account
    currentAuthTimeOffsetSec = 1800;
    const staleDel = await deleteAccountPost(
      new Request('http://localhost/api/account/delete', {
        method: 'POST',
        headers: { Authorization: 'Bearer token-user-a' },
      }),
    );
    expect(staleDel.status).toBe(401);
    expect((await staleDel.json()).code).toBe('RECENT_AUTH_REQUIRED');

    // Fresh login succeeds and wipes user profile cleanly
    currentAuthTimeOffsetSec = 5;
    const okDel = await deleteAccountPost(
      new Request('http://localhost/api/account/delete', {
        method: 'POST',
        headers: { Authorization: 'Bearer token-user-a' },
      }),
    );
    expect(okDel.status).toBe(200);
    expect(storeMap.has(`users/${USER_A_UID}`)).toBe(false);
  });

  it('fails closed (503) when Razorpay secrets are missing and rejects client price tampering', async () => {
    delete process.env.RAZORPAY_KEY_ID;
    const res503 = await createOrderPost(
      new Request('http://localhost/api/checkout/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-a' },
        body: JSON.stringify({ bookSlug: 'samudra-ke-us-paar' }),
      }),
    );
    expect(res503.status).toBe(503);
    expect(storeMap.has(`users/${USER_A_UID}/entitlements/samudra-ke-us-paar`)).toBe(false);

    setTestEnv();
    const tamperRes = await createOrderPost(
      new Request('http://localhost/api/checkout/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-a' },
        body: JSON.stringify({ bookSlug: 'samudra-ke-us-paar', pricePaise: 100 }),
      }),
    );
    expect(tamperRes.status).toBe(400);
    expect((await tamperRes.json()).code).toBe('CLIENT_PRICE_FORBIDDEN');
  });

  it('verifies checkout signature, unlocks entitlement, delivers signed protected image bytes, and revokes on refund webhook', async () => {
    const createRes = await createOrderPost(
      new Request('http://localhost/api/checkout/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-a' },
        body: JSON.stringify({ bookSlug: 'samudra-ke-us-paar' }),
      }),
    );
    expect(createRes.status).toBe(201);
    const { order } = await createRes.json();
    expect(order.amountPaise).toBe(4900);

    // Duplicate click reuses pending order cleanly
    const dupRes = await createOrderPost(
      new Request('http://localhost/api/checkout/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-a' },
        body: JSON.stringify({ bookSlug: 'samudra-ke-us-paar' }),
      }),
    );
    expect(dupRes.status).toBe(200);
    expect((await dupRes.json()).reused).toBe(true);

    const paymentId = 'pay_fb_test_1';
    rzpPaymentsById.set(paymentId, {
      id: paymentId,
      order_id: order.providerOrderId,
      amount: 4900,
      currency: 'INR',
      status: 'captured',
    });
    const validSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
      .update(`${order.providerOrderId}|${paymentId}`)
      .digest('hex');

    // User B cannot verify User A's order
    const crossVerify = await verifyPost(
      new Request('http://localhost/api/checkout/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-b' },
        body: JSON.stringify({
          orderId: order.id,
          razorpay_order_id: order.providerOrderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
        }),
      }),
    );
    expect(crossVerify.status).toBe(403);

    // Invalid signature rejected 400
    const badVerify = await verifyPost(
      new Request('http://localhost/api/checkout/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-a' },
        body: JSON.stringify({
          orderId: order.id,
          razorpay_order_id: order.providerOrderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: 'a'.repeat(64),
        }),
      }),
    );
    expect(badVerify.status).toBe(400);

    // Valid verify grants entitlement
    const goodVerify = await verifyPost(
      new Request('http://localhost/api/checkout/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-a' },
        body: JSON.stringify({
          orderId: order.id,
          razorpay_order_id: order.providerOrderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
        }),
      }),
    );
    expect(goodVerify.status).toBe(200);
    expect((await goodVerify.json()).entitlementActive).toBe(true);

    // User A loads protected pages & fetches real protected webp asset via signed URL
    const pagesA = await readerPagesGet(
      new Request('http://localhost/api/reader/pages?slug=samudra-ke-us-paar', {
        headers: { Authorization: 'Bearer token-user-a' },
      }),
    );
    expect(pagesA.status).toBe(200);
    const pagesAJson = await pagesA.json();
    const page7 = pagesAJson.pages.find((p: { pageNumber: number }) => p.pageNumber === 7);
    expect(page7.image).toContain('/api/reader/asset?');

    const assetRes = await readerAssetGet(new Request(`http://localhost${page7.image}`));
    expect(assetRes.status).toBe(200);
    expect(assetRes.headers.get('content-type')).toBe('image/webp');
    expect(assetRes.headers.get('cache-control')).toContain('no-store');

    // Path traversal or forged asset signature is blocked
    const tamperedAsset = await readerAssetGet(
      new Request(`http://localhost${page7.image.replace('page-07.webp', '../package.json')}`),
    );
    expect(tamperedAsset.status).toBe(400);

    // User B cannot fetch protected pages
    const pagesB = await readerPagesGet(
      new Request('http://localhost/api/reader/pages?slug=samudra-ke-us-paar', {
        headers: { Authorization: 'Bearer token-user-b' },
      }),
    );
    expect(pagesB.status).toBe(403);

    // Refund webhook revokes User A entitlement and invalidates active signed asset URLs
    const refundBody = JSON.stringify({
      event: 'refund.processed',
      payload: { refund: { entity: { id: 'rfnd_fb_1', payment_id: paymentId, amount: 4900 } } },
    });
    const refundSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET!)
      .update(Buffer.from(refundBody, 'utf8'))
      .digest('hex');

    const whRes = await webhookPost(
      new Request('http://localhost/api/webhooks/razorpay', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-razorpay-signature': refundSig,
          'x-razorpay-event-id': 'evt_fb_refund_1',
        },
        body: refundBody,
      }),
    );
    expect(whRes.status).toBe(200);

    const revokedAsset = await readerAssetGet(new Request(`http://localhost${page7.image}`));
    expect(revokedAsset.status).toBe(403);

    // Duplicate webhook event idempotency check
    const whDup = await webhookPost(
      new Request('http://localhost/api/webhooks/razorpay', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-razorpay-signature': refundSig,
          'x-razorpay-event-id': 'evt_fb_refund_1',
        },
        body: refundBody,
      }),
    );
    expect(whDup.status).toBe(200);
    expect((await whDup.json()).result.duplicateEvent).toBe(true);
  });

  it('supports cancel, reconcile, strict admin RBAC, extended 27-page chapters, and rate limiting', async () => {
    const c1 = await createOrderPost(
      new Request('http://localhost/api/checkout/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-b' },
        body: JSON.stringify({ bookSlug: 'samudra-ke-us-paar' }),
      }),
    );
    const { order: pending1 } = await c1.json();

    const cancelRes = await cancelPost(
      new Request('http://localhost/api/checkout/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-b' },
        body: JSON.stringify({ orderId: pending1.id }),
      }),
    );
    expect(cancelRes.status).toBe(200);

    const c2 = await createOrderPost(
      new Request('http://localhost/api/checkout/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-b' },
        body: JSON.stringify({ bookSlug: 'samudra-ke-us-paar' }),
      }),
    );
    const { order: pending2 } = await c2.json();
    rzpPaymentsById.set('pay_fb_rec_1', {
      id: 'pay_fb_rec_1',
      order_id: pending2.providerOrderId,
      amount: 4900,
      currency: 'INR',
      status: 'captured',
    });

    const recRes = await reconcilePost(
      new Request('http://localhost/api/checkout/reconcile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-b' },
        body: JSON.stringify({ orderId: pending2.id }),
      }),
    );
    expect(recRes.status).toBe(200);
    expect((await recRes.json()).status).toBe('paid');

    // Regular reader & unverified admin denied 403
    expect(
      (
        await adminOverviewGet(
          new Request('http://localhost/api/admin/overview', {
            headers: { Authorization: 'Bearer token-user-a' },
          }),
        )
      ).status,
    ).toBe(403);

    expect(
      (
        await adminOverviewGet(
          new Request('http://localhost/api/admin/overview', {
            headers: { Authorization: 'Bearer token-admin-unverified' },
          }),
        )
      ).status,
    ).toBe(403);

    // Verified admin can inspect overview, edit pricing, add extended chapter 11..27, and manage users
    const ovRes = await adminOverviewGet(
      new Request('http://localhost/api/admin/overview', {
        headers: { Authorization: 'Bearer token-admin' },
      }),
    );
    expect(ovRes.status).toBe(200);
    const ovJson = await ovRes.json();
    expect(ovJson.stats.grossRevenuePaise).toBe(4900);

    const bookUpdate = await adminBooksPost(
      new Request('http://localhost/api/admin/books', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-admin' },
        body: JSON.stringify({
          slug: 'samudra-ke-us-paar',
          title: 'Samudra Ke Us Paar',
          collection: 'Ramayana',
          availability: 'available',
          pricePaise: 4900,
          totalPages: 10,
          plannedExtendedPages: 27,
          samplePageCount: 3,
        }),
      }),
    );
    expect(bookUpdate.status).toBe(200);

    const addCh11 = await adminChaptersPost(
      new Request('http://localhost/api/admin/chapters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-admin' },
        body: JSON.stringify({
          bookSlug: 'samudra-ke-us-paar',
          tier: 'protected',
          pageNumber: 11,
          hindiTitle: 'लंका के द्वार पर',
          hindiText: 'विस्तारित संस्करण पृष्ठ ११।',
          assetFileName: 'page-11.webp',
        }),
      }),
    );
    expect(addCh11.status).toBe(200);
    expect(storeMap.get('books/samudra-ke-us-paar')?.data.totalPages).toBe(11);

    const roleUpdate = await adminUsersPatch(
      new Request('http://localhost/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-admin' },
        body: JSON.stringify({ targetUid: USER_A_UID, disabled: true }),
      }),
    );
    expect(roleUpdate.status).toBe(200);
    expect(storeMap.get(`users/${USER_A_UID}`)?.data.disabled).toBe(true);

    // Rate limit enforcement triggers 429
    storeMap.set(`rateLimits/create-order:u:${USER_A_UID}`, {
      data: { key: `create-order:u:${USER_A_UID}`, hits: 15, resetAtMs: Date.now() + 60000 },
    });
    // Re-enable User A first (simulating fresh re-login) to isolate rate limit check
    storeMap.get(`users/${USER_A_UID}`)!.data.disabled = false;
    revokedUids.delete(USER_A_UID);
    const rlRes = await createOrderPost(
      new Request('http://localhost/api/checkout/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-a' },
        body: JSON.stringify({ bookSlug: 'samudra-ke-us-paar' }),
      }),
    );
    expect(rlRes.status).toBe(429);
  });

  it('enforces Owner / Admin / Content Editor 3-tier RBAC, CMS lifecycle, 27-page Samudra migration, coupons, and audit logs', async () => {
    // 1. Clean database has zero mock revenue
    const cleanOv = await adminDispatchGet(
      new Request('http://localhost/api/admin/overview?range=30d', {
        headers: { Authorization: 'Bearer token-admin' },
      }),
    );
    expect(cleanOv.status).toBe(200);
    const cleanOvJson = await cleanOv.json();
    expect(cleanOvJson.stats.grossRevenuePaise).toBe(0);
    expect(cleanOvJson.stats.paidOrdersCount).toBe(0);

    // 2. Content Editor allowed editorial endpoints, receives redacted overview (no revenue/orders/users PII), denied admin endpoints
    const editorOv = await adminDispatchGet(
      new Request('http://localhost/api/admin/overview', {
        headers: { Authorization: 'Bearer token-editor' },
      }),
    );
    expect(editorOv.status).toBe(200);
    const editorOvJson = await editorOv.json();
    expect(editorOvJson.orders).toEqual([]);
    expect(editorOvJson.users).toEqual([]);
    expect(editorOvJson.stats.grossRevenuePaise).toBe(0);

    expect(
      (
        await adminDispatchGet(
          new Request('http://localhost/api/admin/users', {
            headers: { Authorization: 'Bearer token-editor' },
          }),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await adminDispatchGet(
          new Request('http://localhost/api/admin/coupons', {
            headers: { Authorization: 'Bearer token-editor' },
          }),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await adminDispatchGet(
          new Request('http://localhost/api/admin/audit-logs', {
            headers: { Authorization: 'Bearer token-editor' },
          }),
        )
      ).status,
    ).toBe(403);

    // 3. Admin CANNOT elevate a user to 'owner' or 'admin'; ONLY Owner can manage staff roles
    const adminRoleEsc = await adminDispatchPatch(
      new Request('http://localhost/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-admin' },
        body: JSON.stringify({ targetUid: USER_A_UID, role: 'content_editor' }),
      }),
    );
    expect(adminRoleEsc.status).toBe(403);
    expect((await adminRoleEsc.json()).code).toBe('OWNER_ROLE_REQUIRED');

    const ownerGrant = await adminDispatchPatch(
      new Request('http://localhost/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-owner' },
        body: JSON.stringify({ targetUid: USER_A_UID, role: 'content_editor' }),
      }),
    );
    expect(ownerGrant.status).toBe(200);
    expect(storeMap.get(`users/${USER_A_UID}`)?.data.role).toBe('content_editor');
    // Restore User A back to reader cleanly
    await adminDispatchPatch(
      new Request('http://localhost/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-owner' },
        body: JSON.stringify({ targetUid: USER_A_UID, role: 'reader' }),
      }),
    );

    // 4. Book CRUD, duplicate draft, publish/unpublish, and delete safeguard on purchased book
    const createBook = await adminDispatchPost(
      new Request('http://localhost/api/admin/books', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-editor' },
        body: JSON.stringify({
          slug: 'kumbhakarna-sleep',
          title: 'Kumbhakarna Awakens',
          hindiTitle: 'कुम्भकर्ण की निद्रा',
          author: 'Chitrayan Studio',
          collection: 'Ramayana',
          language: 'Hindi',
          availability: 'available',
          pricePaise: 5900,
          originalPricePaise: 9900,
          totalPages: 12,
          samplePageCount: 3,
          status: 'draft',
        }),
      }),
    );
    expect(createBook.status).toBe(200);
    expect(storeMap.get('books/kumbhakarna-sleep')?.data.published).toBe(false);

    const publishDraft = await adminDispatchPost(
      new Request('http://localhost/api/admin/books', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-editor' },
        body: JSON.stringify({ action: 'set_status', slug: 'kumbhakarna-sleep', status: 'published' }),
      }),
    );
    expect(publishDraft.status).toBe(200);
    expect(storeMap.get('books/kumbhakarna-sleep')?.data.published).toBe(true);

    // Seed an active entitlement on samudra-ke-us-paar and confirm DELETE rejects 409
    storeMap.set(`users/${USER_A_UID}/entitlements/samudra-ke-us-paar`, {
      data: { bookId: 'samudra-ke-us-paar', bookSlug: 'samudra-ke-us-paar', status: 'active', orderId: 'ord-existing' },
    });
    const delProtected = await adminDispatchDelete(
      new Request('http://localhost/api/admin/books?slug=samudra-ke-us-paar', {
        method: 'DELETE',
        headers: { Authorization: 'Bearer token-admin' },
      }),
    );
    expect(delProtected.status).toBe(409);

    const delUnpurchased = await adminDispatchDelete(
      new Request('http://localhost/api/admin/books?slug=kumbhakarna-sleep', {
        method: 'DELETE',
        headers: { Authorization: 'Bearer token-admin' },
      }),
    );
    expect(delUnpurchased.status).toBe(200);

    // 5. Story Builder: Preview & apply 27-page Extended Samudra migration keeping pages 1-8 intact
    const extPreview = await adminDispatchPost(
      new Request('http://localhost/api/admin/story', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-editor' },
        body: JSON.stringify({
          action: 'preview_extended_samudra',
          bookSlug: 'samudra-ke-us-paar',
        }),
      }),
    );
    expect(extPreview.status).toBe(200);
    const extPlan = await extPreview.json();
    expect(extPlan.preview.totalPages).toBe(27);
    expect(extPlan.preview.samplePageCount).toBe(3);

    const extApply = await adminDispatchPost(
      new Request('http://localhost/api/admin/story', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-editor' },
        body: JSON.stringify({
          action: 'apply_extended_samudra',
          bookSlug: 'samudra-ke-us-paar',
        }),
      }),
    );
    expect(extApply.status).toBe(200);
    expect(storeMap.get('bookDrafts/samudra-ke-us-paar/storyPages/page-27')?.data.chapterTitle).toMatch(
      /Ram Setu/i,
    );

    // 6. Coupons: Create FESTIVE20 (20% off), preview via /api/store/coupon-preview, apply in create-order
    const createCpn = await adminDispatchPost(
      new Request('http://localhost/api/admin/coupons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-admin' },
        body: JSON.stringify({
          code: 'FESTIVE20',
          type: 'percentage',
          value: 20,
          minOrderPaise: 1000,
          totalUsageLimit: 10,
          perUserUsageLimit: 1,
          active: true,
        }),
      }),
    );
    expect(createCpn.status).toBe(200);

    const cpnPreview = await storePost(
      new Request('http://localhost/api/store/coupon-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-b' },
        body: JSON.stringify({ bookSlug: 'samudra-ke-us-paar', code: 'FESTIVE20' }),
      }),
    );
    expect(cpnPreview.status).toBe(200);
    const cpnPrevJson = await cpnPreview.json();
    expect(cpnPrevJson.evaluation.discountPaise).toBe(980);
    expect(cpnPrevJson.evaluation.finalAmountPaise).toBe(3920);

    const discountedOrder = await createOrderPost(
      new Request('http://localhost/api/checkout/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-b' },
        body: JSON.stringify({ bookSlug: 'samudra-ke-us-paar', couponCode: 'FESTIVE20' }),
      }),
    );
    expect(discountedOrder.status).toBe(201);
    const discOrdJson = await discountedOrder.json();
    expect(discOrdJson.order.amountPaise).toBe(3920);

    // 7. Website CMS draft -> publish -> rollback + Reviews moderation + Audit logs
    const saveCmsDraft = await adminDispatchPost(
      new Request('http://localhost/api/admin/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-editor' },
        body: JSON.stringify({
          action: 'save_draft',
          content: { announcementEnabled: true, announcementText: 'Extended Lanka edition preview!' },
        }),
      }),
    );
    expect(saveCmsDraft.status).toBe(200);

    const pubCms = await adminDispatchPost(
      new Request('http://localhost/api/admin/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-editor' },
        body: JSON.stringify({ action: 'publish' }),
      }),
    );
    expect(pubCms.status).toBe(200);

    const publicCms = await storeGet(new Request('http://localhost/api/store/site-content'));
    expect((await publicCms.json()).content.announcementText).toContain('Extended Lanka');

    const revPost = await storePost(
      new Request('http://localhost/api/store/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-b' },
        body: JSON.stringify({
          bookSlug: 'samudra-ke-us-paar',
          rating: 5,
          comment: 'Luminous brushwork and moving narration.',
        }),
      }),
    );
    expect(revPost.status).toBe(201);
    const reviewId = (await revPost.json()).review.id as string;

    const revApprove = await adminDispatchPatch(
      new Request('http://localhost/api/admin/reviews', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-editor' },
        body: JSON.stringify({ reviewId, status: 'approved' }),
      }),
    );
    expect(revApprove.status).toBe(200);

    const revPublicList = await storeGet(
      new Request('http://localhost/api/store/reviews?bookSlug=samudra-ke-us-paar'),
    );
    expect((await revPublicList.json()).totalReviews).toBe(1);

    const auditLogsRes = await adminDispatchGet(
      new Request('http://localhost/api/admin/audit-logs', {
        headers: { Authorization: 'Bearer token-owner' },
      }),
    );
    expect(auditLogsRes.status).toBe(200);
    const logsBody = await auditLogsRes.json();
    expect(logsBody.auditLogs.length).toBeGreaterThan(0);
    expect(logsBody.auditLogs[0]).toHaveProperty('result');

    // Clear User A revocation from earlier role-change test before next test block if needed
    revokedUids.delete(USER_A_UID);
  });

  it('enforces recent auth, owner-only refunds, restricted CORS/CSRF, token revocation, MFA enforcement, and secret-free audit logs', async () => {
    // 1. CORS & CSRF origin enforcement (deny unknown origin 403, allow Vercel preview / localhost origin)
    const badCors = await adminDispatchOptions(
      new Request('http://localhost/api/admin/overview', {
        method: 'OPTIONS',
        headers: { Origin: 'https://evil-attacker.example' },
      }),
    );
    expect(badCors.status).toBe(403);
    expect(
      (
        await adminDispatchPost(
          new Request('http://localhost/api/admin/books', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer token-owner',
              Origin: 'https://evil-attacker.example',
            },
            body: JSON.stringify({ slug: 'x' }),
          }),
        )
      ).status,
    ).toBe(403);

    const goodOriginRes = await adminDispatchGet(
      new Request('http://localhost/api/admin/overview', {
        headers: {
          Authorization: 'Bearer token-owner',
          Origin: 'https://chitrayan-tau.vercel.app',
        },
      }),
    );
    expect(goodOriginRes.status).toBe(200);
    expect(goodOriginRes.headers.get('access-control-allow-origin')).toBe('https://chitrayan-tau.vercel.app');
    expect(goodOriginRes.headers.get('x-frame-options')).toBe('DENY');

    // 2. Owner-only refunds & recent auth check (`auth_time <= 900s`)
    storeMap.set('orders/ord-refund-test', {
      data: {
        id: 'ord-refund-test',
        uid: USER_A_UID,
        bookId: 'samudra-ke-us-paar',
        bookSlug: 'samudra-ke-us-paar',
        amountPaise: 4900,
        status: 'paid',
        providerOrderId: 'order_fb_ref',
        providerPaymentId: 'pay_fb_ref',
        createdAt: new Date().toISOString(),
      },
    });
    const adminRefundDenied = await adminDispatchPost(
      new Request('http://localhost/api/admin/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-admin' },
        body: JSON.stringify({ action: 'refund', orderId: 'ord-refund-test', reason: 'Test' }),
      }),
    );
    expect(adminRefundDenied.status).toBe(403);
    expect((await adminRefundDenied.json()).code).toBe('OWNER_ROLE_REQUIRED');

    // Stale auth_time (>15 min) rejected 401 RECENT_AUTH_REQUIRED for Owner refund / role change / security settings
    currentAuthTimeOffsetSec = 1200;
    const staleRefund = await adminDispatchPost(
      new Request('http://localhost/api/admin/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-owner' },
        body: JSON.stringify({ action: 'refund', orderId: 'ord-refund-test', reason: 'Test' }),
      }),
    );
    expect(staleRefund.status).toBe(401);
    expect((await staleRefund.json()).code).toBe('RECENT_AUTH_REQUIRED');

    const staleSettings = await adminDispatchPost(
      new Request('http://localhost/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-owner' },
        body: JSON.stringify({ maintenanceMode: true }),
      }),
    );
    expect(staleSettings.status).toBe(401);

    currentAuthTimeOffsetSec = 10;
    const freshSettings = await adminDispatchPost(
      new Request('http://localhost/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-owner' },
        body: JSON.stringify({ storeName: 'Chitrayan', maintenanceMode: false, allowNewRegistrations: true }),
      }),
    );
    expect(freshSettings.status).toBe(200);

    // 3. Immediate token revocation effect (`revoke_sessions` rejects subsequent requests 401 INVALID_SESSION)
    const revSess = await adminDispatchPost(
      new Request('http://localhost/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-owner' },
        body: JSON.stringify({ action: 'revoke_sessions', targetUid: EDITOR_UID }),
      }),
    );
    expect(revSess.status).toBe(200);
    const revokedEditorCall = await adminDispatchGet(
      new Request('http://localhost/api/admin/overview', {
        headers: { Authorization: 'Bearer token-editor' },
      }),
    );
    expect(revokedEditorCall.status).toBe(401);
    expect((await revokedEditorCall.json()).code).toBe('INVALID_SESSION');

    // 4. REQUIRE_ADMIN_MFA=true blocks non-MFA tokens 403 and allows TOTP second-factor tokens 200
    process.env.REQUIRE_ADMIN_MFA = 'true';
    const noMfaRes = await adminDispatchGet(
      new Request('http://localhost/api/admin/overview', {
        headers: { Authorization: 'Bearer token-owner' },
      }),
    );
    expect(noMfaRes.status).toBe(403);
    expect((await noMfaRes.json()).code).toBe('MFA_REQUIRED');

    authUsers.get('token-owner')!.secondFactor = 'totp';
    const mfaOkRes = await adminDispatchGet(
      new Request('http://localhost/api/admin/overview', {
        headers: { Authorization: 'Bearer token-owner' },
      }),
    );
    expect(mfaOkRes.status).toBe(200);
    delete process.env.REQUIRE_ADMIN_MFA;

    // 5. Audit log secret redaction check
    const auditLogs = Array.from(storeMap.entries())
      .filter(([k]) => k.startsWith('auditLogs/'))
      .map(([, v]) => JSON.stringify(v.data));
    expect(auditLogs.some((s) => s.includes('"previousValues"'))).toBe(true);
    expect(auditLogs.every((s) => !s.includes('BEGIN PRIVATE KEY') && !s.includes('rzp_secret'))).toBe(true);
  });

  it('validates 27-page Samudra bundle on disk and executes idempotent, reversible legacy customer migration', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { loadValidatedSamudra27Bundle } = await import('../../api/_lib/samudra27Edition');

    const bundle = loadValidatedSamudra27Bundle();
    expect(bundle.manifest.pageCount).toBe(27);
    expect(bundle.pages.length).toBe(27);
    expect(bundle.previewPages.map((p) => p.pageNumber)).toEqual([1, 2, 3]);
    expect(bundle.protectedPages.map((p) => p.pageNumber)).toEqual(
      Array.from({ length: 24 }, (_, i) => i + 4),
    );
    expect(bundle.chapters.length).toBe(5);
    expect(bundle.chapters.map((c) => [c.startPage, c.endPage])).toEqual([
      [1, 8],
      [9, 12],
      [13, 20],
      [21, 25],
      [26, 27],
    ]);

    for (let p = 4; p <= 27; p++) {
      const assetPath = path.join(
        process.cwd(),
        'server-assets',
        'protected-books',
        'samudra-ke-us-paar',
        `page-${String(p).padStart(2, '0')}.webp`,
      );
      expect(fs.existsSync(assetPath)).toBe(true);
    }

    // Re-seed legacy 10-page Samudra state + unrelated Little Krishna + User A (p9 + bm9) + User C (p10 completed)
    storeMap.set('books/samudra-ke-us-paar', {
      data: {
        id: 'samudra-ke-us-paar',
        slug: 'samudra-ke-us-paar',
        title: 'Samudra Ke Us Paar',
        totalPages: 10,
        samplePageCount: 3,
        pricePaise: 4900,
        availability: 'available',
        published: true,
      },
    });
    storeMap.set('books/little-krishna', {
      data: {
        id: 'little-krishna',
        slug: 'little-krishna',
        title: 'Little Krishna',
        totalPages: 8,
        samplePageCount: 0,
        availability: 'coming_soon',
        published: true,
      },
    });

    const userCUid = 'firebase-uid-user-c-333';
    storeMap.set(`users/${userCUid}`, {
      data: {
        uid: userCUid,
        email: 'userc@example.com',
        displayName: 'User C',
        role: 'reader',
        emailVerified: true,
        disabled: false,
      },
    });
    storeMap.set(`users/${USER_A_UID}/entitlements/samudra-ke-us-paar`, {
      data: { bookId: 'samudra-ke-us-paar', bookSlug: 'samudra-ke-us-paar', status: 'active' },
    });
    storeMap.set(`users/${USER_A_UID}/readingProgress/samudra-ke-us-paar`, {
      data: {
        bookId: 'samudra-ke-us-paar',
        bookSlug: 'samudra-ke-us-paar',
        lastPage: 9,
        totalPages: 10,
        completedAt: null,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    });
    storeMap.set(`users/${USER_A_UID}/bookmarks/samudra-ke-us-paar_9`, {
      data: {
        bookId: 'samudra-ke-us-paar',
        bookSlug: 'samudra-ke-us-paar',
        pageNumber: 9,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    });
    storeMap.set(`users/${userCUid}/entitlements/samudra-ke-us-paar`, {
      data: { bookId: 'samudra-ke-us-paar', bookSlug: 'samudra-ke-us-paar', status: 'active' },
    });
    storeMap.set(`users/${userCUid}/readingProgress/samudra-ke-us-paar`, {
      data: {
        bookId: 'samudra-ke-us-paar',
        bookSlug: 'samudra-ke-us-paar',
        lastPage: 10,
        totalPages: 10,
        completedAt: '2026-01-02T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
      },
    });

    // Apply #1 -> migrates 10->27, A: 9->18 + bm 9->18, C: 10->27 keeping completedAt
    const apply1 = await adminDispatchPost(
      new Request('http://localhost/api/admin/story', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-admin' },
        body: JSON.stringify({ action: 'apply_extended_samudra', bookSlug: 'samudra-ke-us-paar' }),
      }),
    );
    expect(apply1.status).toBe(200);
    expect(storeMap.get('books/samudra-ke-us-paar')?.data.totalPages).toBe(27);
    expect(storeMap.get('books/samudra-ke-us-paar')?.data.chaptersCount).toBe(5);
    expect(storeMap.get('books/little-krishna')?.data.totalPages).toBe(8);
    expect(storeMap.get(`users/${USER_A_UID}/readingProgress/samudra-ke-us-paar`)?.data.lastPage).toBe(18);
    expect(storeMap.get(`users/${USER_A_UID}/readingProgress/samudra-ke-us-paar`)?.data.totalPages).toBe(27);
    expect(storeMap.has(`users/${USER_A_UID}/bookmarks/samudra-ke-us-paar_18`)).toBe(true);
    expect(storeMap.get(`users/${userCUid}/readingProgress/samudra-ke-us-paar`)?.data.lastPage).toBe(27);
    expect(storeMap.get(`users/${userCUid}/readingProgress/samudra-ke-us-paar`)?.data.completedAt).toBe(
      '2026-01-02T00:00:00.000Z',
    );

    // Apply #2 -> idempotent, must NOT double-remap User A away from page 18
    const apply2 = await adminDispatchPost(
      new Request('http://localhost/api/admin/story', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-admin' },
        body: JSON.stringify({ action: 'apply_extended_samudra', bookSlug: 'samudra-ke-us-paar' }),
      }),
    );
    expect(apply2.status).toBe(200);
    expect(storeMap.get(`users/${USER_A_UID}/readingProgress/samudra-ke-us-paar`)?.data.lastPage).toBe(18);

    // Rollback -> restores backup cleanly (User A -> 9, totalPages -> 10)
    const rollbackRes = await adminDispatchPost(
      new Request('http://localhost/api/admin/story', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-admin' },
        body: JSON.stringify({ action: 'rollback_extended_samudra', bookSlug: 'samudra-ke-us-paar' }),
      }),
    );
    expect(rollbackRes.status).toBe(200);
    expect(storeMap.get('books/samudra-ke-us-paar')?.data.totalPages).toBe(10);
    expect(storeMap.get(`users/${USER_A_UID}/readingProgress/samudra-ke-us-paar`)?.data.lastPage).toBe(9);
  });

  it('enforces Free Launch Mode access, blocks payments, isolates UID progress/library, restricts Owner toggles, restores Paid Mode cleanly, and computes real Reader Analytics', async () => {
    // 0. Default when FREE_LAUNCH_MODE is unset -> restricted (false)
    const defaultHealth = await healthGet(new Request('http://localhost/api/health'));
    expect((await defaultHealth.json()).freeLaunchMode).toBe(false);

    const lockedRes = await readerPagesGet(
      new Request('http://localhost/api/reader/pages?slug=samudra-ke-us-paar', {
        headers: { Authorization: 'Bearer token-user-b' },
      }),
    );
    expect(lockedRes.status).toBe(403);

    // 1. Enable FREE_LAUNCH_MODE=true
    process.env.FREE_LAUNCH_MODE = 'true';
    const launchHealth = await healthGet(new Request('http://localhost/api/health'));
    const launchHealthJson = await launchHealth.json();
    expect(launchHealthJson.freeLaunchMode).toBe(true);
    expect(launchHealthJson.paymentsActive).toBe(false);

    // Payment & coupon previews blocked with 409; zero Razorpay orders created
    const blockedOrder = await createOrderPost(
      new Request('http://localhost/api/checkout/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-b' },
        body: JSON.stringify({ bookSlug: 'samudra-ke-us-paar' }),
      }),
    );
    expect(blockedOrder.status).toBe(409);
    expect((await blockedOrder.json()).code).toBe('FREE_LAUNCH_MODE_ACTIVE');
    expect(rzpOrdersCreated.length).toBe(0);

    // Guest cannot fetch full reader pages while registration requirement defaults true
    const guestBlocked = await readerPagesGet(
      new Request('http://localhost/api/reader/pages?slug=samudra-ke-us-paar'),
    );
    expect(guestBlocked.status).toBe(401);

    // Signed-in User B reads all pages freely, populates library (NOT paid entitlements/orders)
    const freeReadB = await readerPagesGet(
      new Request('http://localhost/api/reader/pages?slug=samudra-ke-us-paar', {
        headers: { Authorization: 'Bearer token-user-b' },
      }),
    );
    expect(freeReadB.status).toBe(200);
    const freeReadBJson = await freeReadB.json();
    expect(freeReadBJson.isFreeAccess).toBe(true);
    expect(storeMap.has(`users/${USER_B_UID}/library/samudra-ke-us-paar`)).toBe(true);
    expect(storeMap.has(`users/${USER_B_UID}/entitlements/samudra-ke-us-paar`)).toBe(false);

    // Server progress & bookmark persistence stay isolated per UID
    const progRes = await readerPagesPost(
      new Request('http://localhost/api/reader/pages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-b' },
        body: JSON.stringify({
          action: 'progress',
          bookSlug: 'samudra-ke-us-paar',
          pageNumber: 7,
          addReadingSeconds: 65,
        }),
      }),
    );
    expect(progRes.status).toBe(200);
    expect(storeMap.get(`users/${USER_B_UID}/readingProgress/samudra-ke-us-paar`)?.data.maxPageReached).toBe(7);
    expect(storeMap.has(`users/${USER_A_UID}/readingProgress/samudra-ke-us-paar`)).toBe(false);

    // Non-owner Admin cannot flip Free Launch settings or per-book monetization
    const adminAttempt = await adminDispatchPost(
      new Request('http://localhost/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-admin' },
        body: JSON.stringify({ freeLaunchMode: false }),
      }),
    );
    expect(adminAttempt.status).toBe(403);

    // Owner toggles requireRegistrationForFullRead=false -> guest can read + load signed asset
    const ownerGuestRes = await adminDispatchPost(
      new Request('http://localhost/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-owner' },
        body: JSON.stringify({
          freeLaunchMode: true,
          requireRegistrationForFullRead: false,
          freeAccessEndingNotice: 'Free launch week ends Sunday night.',
        }),
      }),
    );
    expect(ownerGuestRes.status).toBe(200);

    const guestAllowed = await readerPagesGet(
      new Request('http://localhost/api/reader/pages?slug=samudra-ke-us-paar'),
    );
    expect(guestAllowed.status).toBe(200);
    const guestPagesJson = await guestAllowed.json();
    const guestProtectedPage = guestPagesJson.pages.find((p: { image?: string }) =>
      String(p.image || '').startsWith('/api/reader/asset'),
    );
    expect(guestProtectedPage).toBeTruthy();
    const assetRes = await readerAssetGet(new Request(`http://localhost${guestProtectedPage.image}`));
    expect(assetRes.status).toBe(200);

    // Owner seeds a genuine paid entitlement for User A, switches Free Launch Mode OFF, and keeps second book free
    storeMap.set(`users/${USER_A_UID}/entitlements/samudra-ke-us-paar`, {
      data: { bookId: 'samudra-ke-us-paar', bookSlug: 'samudra-ke-us-paar', status: 'active', orderId: 'ord-paid-a' },
    });
    const ownerPaidRes = await adminDispatchPost(
      new Request('http://localhost/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-owner' },
        body: JSON.stringify({
          freeLaunchMode: false,
          requireRegistrationForFullRead: true,
        }),
      }),
    );
    expect(ownerPaidRes.status).toBe(200);

    // Previous guest signed asset link immediately stops working once Free Launch Mode is turned off
    const assetRevokedAfterLaunch = await readerAssetGet(
      new Request(`http://localhost${guestProtectedPage.image}`),
    );
    expect(assetRevokedAfterLaunch.status).toBe(403);

    // Non-entitled User B now loses access (403) while genuine buyer User A keeps full access (200)
    const userBAfterEnd = await readerPagesGet(
      new Request('http://localhost/api/reader/pages?slug=samudra-ke-us-paar', {
        headers: { Authorization: 'Bearer token-user-b' },
      }),
    );
    expect(userBAfterEnd.status).toBe(403);

    const userAAfterEnd = await readerPagesGet(
      new Request('http://localhost/api/reader/pages?slug=samudra-ke-us-paar', {
        headers: { Authorization: 'Bearer token-user-a' },
      }),
    );
    expect(userAAfterEnd.status).toBe(200);

    // Admin overview returns real Reader Analytics metrics (DAU, MAU, duration, drop-off, popular stories)
    await sessionPost(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { Authorization: 'Bearer token-user-b' },
      }),
    );
    await storePost(
      new Request('http://localhost/api/store/analytics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventType: 'guest_registration', bookSlug: 'samudra-ke-us-paar' }),
      }),
    );
    const overviewRes = await adminOverviewGet(
      new Request('http://localhost/api/admin/overview', {
        headers: { Authorization: 'Bearer token-owner' },
      }),
    );
    expect(overviewRes.status).toBe(200);
    const overviewJson = await overviewRes.json();
    expect(overviewJson.stats.dailyActiveReaders).toBeGreaterThanOrEqual(1);
    expect(overviewJson.stats.avgReadingDurationSeconds).toBe(65);
    expect(overviewJson.readingAnalytics[0].pageDropOff.length).toBeGreaterThanOrEqual(1);
  });
});
