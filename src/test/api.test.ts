// @vitest-environment node
import crypto from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const USER_A = { id: '11111111-1111-4111-8111-111111111111', email: 'user-a@example.com' };
const USER_B = { id: '22222222-2222-4222-8222-222222222222', email: 'user-b@example.com' };
const ADMIN_U = { id: '33333333-3333-4333-8333-333333333333', email: 'admin@example.com' };

const BOOK_ID = 'aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaa1';

interface MockDbState {
  books: Array<Record<string, unknown>>;
  profiles: Array<Record<string, unknown>>;
  orders: Array<Record<string, unknown>>;
  entitlements: Array<Record<string, unknown>>;
  paymentEvents: Array<Record<string, unknown>>;
  previewPages: Array<Record<string, unknown>>;
  protectedPages: Array<Record<string, unknown>>;
  rateLimits: Map<string, number>;
  razorpayOrders: Array<Record<string, unknown>>;
  razorpayPaymentsById: Map<string, Record<string, unknown>>;
  storageFiles: Set<string>;
}

const db: MockDbState = {
  books: [],
  profiles: [],
  orders: [],
  entitlements: [],
  paymentEvents: [],
  previewPages: [],
  protectedPages: [],
  rateLimits: new Map(),
  razorpayOrders: [],
  razorpayPaymentsById: new Map(),
  storageFiles: new Set(),
};

function resetMockDb() {
  db.books = [
    {
      id: BOOK_ID,
      slug: 'samudra-ke-us-paar',
      title: 'Samudra Ke Us Paar',
      hindi_title: 'समुद्र के उस पार',
      total_pages: 10,
      sample_page_count: 3,
      price_paise: 4900,
      currency: 'INR',
      availability: 'available',
      is_published: true,
    },
  ];
  db.profiles = [
    { id: USER_A.id, display_name: 'Aarav', role: 'reader' },
    { id: USER_B.id, display_name: 'Meera', role: 'reader' },
    { id: ADMIN_U.id, display_name: 'Curator', role: 'admin' },
  ];
  db.orders = [];
  db.entitlements = [];
  db.paymentEvents = [];
  db.previewPages = [
    {
      book_id: BOOK_ID,
      page_number: 1,
      hindi_title: 'सागर तट पर मौन',
      english_subtitle: 'Silence by the southern shore',
      hindi_text: 'दक्षिण के विशाल सागर तट पर वानर दल ठिठक गया।',
      image_path: '/art/library-shoreline-hanuman.webp',
      mobile_image_path: '/art/library-shoreline-hanuman.webp',
      vignette_image_path: null,
      alt_text: 'Shoreline preview',
    },
  ];
  db.protectedPages = [
    {
      book_id: BOOK_ID,
      page_number: 7,
      hindi_title: 'अब बारी मेरी है',
      english_subtitle: 'Now it is my turn',
      hindi_text: 'हवा का एक झोंका आया। हनुमान उठ खड़े हुए।',
      storage_bucket: 'book-assets',
      storage_path: 'samudra-ke-us-paar/pages/page-07.webp',
      pdf_storage_path: 'samudra-ke-us-paar/samudra-ke-us-paar.pdf',
      vignette_image_path: null,
      alt_text: 'Page 7 art',
    },
  ];
  db.rateLimits.clear();
  db.razorpayOrders = [];
  db.razorpayPaymentsById.clear();
  db.storageFiles = new Set(['samudra-ke-us-paar/pages/page-07.webp']);
}

function createQueryBuilder(tableName: string) {
  const filters: Array<(row: Record<string, unknown>) => boolean> = [];
  let operation: 'select' | 'insert' | 'update' | 'upsert' = 'select';
  let insertPayload: Record<string, unknown> | null = null;
  let updatePayload: Record<string, unknown> | null = null;
  let wantCount = false;

  const getRows = (): Array<Record<string, unknown>> => {
    switch (tableName) {
      case 'books':
        return db.books;
      case 'profiles':
        return db.profiles;
      case 'orders':
        return db.orders;
      case 'entitlements':
        return db.entitlements;
      case 'payment_events':
        return db.paymentEvents;
      case 'book_preview_pages':
        return db.previewPages;
      case 'book_protected_pages':
        return db.protectedPages;
      default:
        return [];
    }
  };

  const execute = async (): Promise<{ data: unknown; error: { message: string; code?: string } | null; count?: number }> => {
    const rows = getRows();

    if (operation === 'insert' && insertPayload) {
      if (tableName === 'orders') {
        const dupPending = db.orders.find(
          (o) =>
            o.user_id === insertPayload?.user_id &&
            o.book_id === insertPayload?.book_id &&
            o.status === 'pending',
        );
        if (dupPending) {
          return { data: null, error: { message: 'duplicate key', code: '23505' } };
        }
      }
      const created = {
        id: insertPayload.id || crypto.randomUUID(),
        created_at: new Date().toISOString(),
        ...insertPayload,
      };
      rows.push(created);
      return { data: created, error: null };
    }

    if (operation === 'upsert' && insertPayload) {
      if (tableName === 'payment_events') {
        const exists = db.paymentEvents.find((e) => e.event_id === insertPayload?.event_id);
        if (!exists) {
          db.paymentEvents.push({
            id: crypto.randomUUID(),
            created_at: new Date().toISOString(),
            ...insertPayload,
          });
        }
        return { data: exists || insertPayload, error: null };
      }
    }

    const matched = rows.filter((r) => filters.every((fn) => fn(r)));

    if (operation === 'update' && updatePayload) {
      for (const r of matched) {
        Object.assign(r, updatePayload);
      }
      return { data: matched, error: null };
    }

    if (wantCount) {
      return { data: matched, error: null, count: matched.length };
    }

    return { data: matched, error: null };
  };

  const builder: Record<string, unknown> = {
    select(_cols?: string, opts?: { count?: string; head?: boolean }) {
      if (opts?.count === 'exact') wantCount = true;
      return builder;
    },
    insert(payload: Record<string, unknown>) {
      operation = 'insert';
      insertPayload = payload;
      return builder;
    },
    upsert(payload: Record<string, unknown>) {
      operation = 'upsert';
      insertPayload = payload;
      return builder;
    },
    update(payload: Record<string, unknown>) {
      operation = 'update';
      updatePayload = payload;
      return builder;
    },
    eq(col: string, val: unknown) {
      filters.push((r) => r[col] === val);
      return builder;
    },
    is(col: string, val: unknown) {
      filters.push((r) => (r[col] ?? null) === val);
      return builder;
    },
    not(col: string, op: string, val: unknown) {
      if (op === 'is' && val === null) {
        filters.push((r) => r[col] !== null && r[col] !== undefined);
      }
      return builder;
    },
    order() {
      return builder;
    },
    limit(n: number) {
      const prev = filters.slice();
      void prev;
      void n;
      return builder;
    },
    async single() {
      const res = await execute();
      if (res.error) return res;
      const arr = Array.isArray(res.data) ? res.data : [res.data];
      return { data: arr[0] ?? null, error: null };
    },
    async maybeSingle() {
      const res = await execute();
      if (res.error) return res;
      const arr = Array.isArray(res.data) ? res.data : [res.data];
      return { data: arr[0] ?? null, error: null };
    },
    then(onFulfilled: (val: unknown) => unknown, onRejected?: (err: unknown) => unknown) {
      return execute().then(onFulfilled, onRejected);
    },
  };

  return builder;
}

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {
      async getUser(token: string) {
        if (token === 'token-user-a') return { data: { user: USER_A }, error: null };
        if (token === 'token-user-b') return { data: { user: USER_B }, error: null };
        if (token === 'token-admin') return { data: { user: ADMIN_U }, error: null };
        return { data: { user: null }, error: { message: 'Invalid JWT' } };
      },
    },
    from: (table: string) => createQueryBuilder(table),
    storage: {
      from: (_bucket: string) => ({
        async createSignedUrl(storagePath: string, expiresIn: number, opts?: { download?: string }) {
          if (!db.storageFiles.has(storagePath)) {
            return { data: null, error: { message: 'Object not found' } };
          }
          const dl = opts?.download ? `&download=${encodeURIComponent(opts.download)}` : '';
          return {
            data: {
              signedUrl: `https://signed.supabase.local/${storagePath}?token=sig_${expiresIn}${dl}`,
            },
            error: null,
          };
        },
      }),
    },
    async rpc(fnName: string, args: Record<string, unknown>) {
      if (fnName === 'chitrayan_check_rate_limit') {
        const key = String(args.p_key);
        const maxHits = Number(args.p_max_hits);
        const next = (db.rateLimits.get(key) ?? 0) + 1;
        db.rateLimits.set(key, next);
        return { data: next <= maxHits, error: null };
      }
      if (fnName === 'chitrayan_record_verified_payment') {
        const orderId = String(args.p_order_id);
        const rzpOrderId = args.p_provider_order_id as string | null;
        const rzpPaymentId = args.p_provider_payment_id as string | null;
        const amountPaise = Number(args.p_amount_paise);
        const currency = String(args.p_currency);
        const eventId = String(args.p_event_id);
        const eventType = String(args.p_event_type);

        const order = db.orders.find(
          (o) => o.id === orderId || (rzpOrderId && o.provider_order_id === rzpOrderId),
        );
        if (!order) return { data: { ok: false, reason: 'order_not_found' }, error: null };
        if (order.amount_paise !== amountPaise || order.currency !== currency) {
          return { data: { ok: false, reason: 'amount_or_currency_mismatch' }, error: null };
        }

        const existingEv = db.paymentEvents.find((e) => e.event_id === eventId);
        if (!existingEv) {
          db.paymentEvents.push({
            id: crypto.randomUUID(),
            order_id: order.id,
            event_id: eventId,
            event_type: eventType,
            status: 'captured',
            amount_paise: amountPaise,
            currency,
            created_at: new Date().toISOString(),
          });
        }

        if ((order.status === 'refunded' || order.status === 'disputed') && eventType !== 'payment.dispute.won') {
          return {
            data: { ok: true, order_id: order.id, status: order.status, duplicate_event: Boolean(existingEv) },
            error: null,
          };
        }

        order.status = 'paid';
        order.provider_payment_id = order.provider_payment_id || rzpPaymentId;
        order.paid_at = new Date().toISOString();

        const existingEnt = db.entitlements.find(
          (e) => e.user_id === order.user_id && e.book_id === order.book_id,
        );
        if (existingEnt) {
          existingEnt.order_id = order.id;
          existingEnt.status = 'active';
          existingEnt.revoked_at = null;
          existingEnt.revoke_reason = null;
        } else {
          db.entitlements.push({
            id: crypto.randomUUID(),
            user_id: order.user_id,
            book_id: order.book_id,
            order_id: order.id,
            status: 'active',
            granted_at: new Date().toISOString(),
            revoked_at: null,
            revoke_reason: null,
          });
        }

        return {
          data: { ok: true, order_id: order.id, status: 'paid', duplicate_event: Boolean(existingEv) },
          error: null,
        };
      }
      if (fnName === 'chitrayan_revoke_order_entitlement') {
        const rzpOrderId = args.p_provider_order_id as string | null;
        const rzpPaymentId = args.p_provider_payment_id as string | null;
        const nextStatus = String(args.p_next_status);
        const reason = String(args.p_reason);
        const eventId = String(args.p_event_id);
        const eventType = String(args.p_event_type);

        const order = db.orders.find(
          (o) =>
            (rzpPaymentId && o.provider_payment_id === rzpPaymentId) ||
            (rzpOrderId && o.provider_order_id === rzpOrderId),
        );
        if (!order) return { data: { ok: false, reason: 'order_not_found' }, error: null };

        if (!db.paymentEvents.find((e) => e.event_id === eventId)) {
          db.paymentEvents.push({
            id: crypto.randomUUID(),
            order_id: order.id,
            event_id: eventId,
            event_type: eventType,
            status: nextStatus,
            created_at: new Date().toISOString(),
          });
        }

        order.status = nextStatus;
        order.failure_reason = reason;
        const ent = db.entitlements.find(
          (e) => e.user_id === order.user_id && e.book_id === order.book_id && e.order_id === order.id,
        );
        if (ent) {
          ent.status = 'revoked';
          ent.revoked_at = new Date().toISOString();
          ent.revoke_reason = reason;
        }
        return { data: { ok: true, order_id: order.id, status: nextStatus }, error: null };
      }
      return { data: null, error: { message: 'Unknown RPC' } };
    },
  }),
}));

vi.mock('razorpay', () => {
  return {
    default: class MockRazorpay {
      orders = {
        async create(opts: Record<string, unknown>) {
          const order = {
            id: `order_test_${db.razorpayOrders.length + 1}`,
            amount: opts.amount,
            currency: opts.currency,
            receipt: opts.receipt,
            status: 'created',
          };
          db.razorpayOrders.push(order);
          return order;
        },
        async fetchPayments(orderId: string) {
          const items = Array.from(db.razorpayPaymentsById.values()).filter(
            (p) => p.order_id === orderId,
          );
          return { items };
        },
      };
      payments = {
        async fetch(paymentId: string) {
          const found = db.razorpayPaymentsById.get(paymentId);
          if (!found) throw new Error('Payment not found');
          return found;
        },
      };
    },
  };
});

import { GET as healthGet } from '../../api/health.ts';
import { POST as createOrderPost } from '../../api/checkout/create-order.ts';
import { POST as verifyPost } from '../../api/checkout/verify.ts';
import { POST as cancelPost } from '../../api/checkout/cancel.ts';
import { POST as reconcilePost } from '../../api/checkout/reconcile.ts';
import { POST as webhookPost } from '../../api/webhooks/razorpay.ts';
import { GET as readerPagesGet } from '../../api/reader/pages.ts';
import { GET as adminOverviewGet } from '../../api/admin/overview.ts';

function setFullTestEnv() {
  process.env.SUPABASE_URL = 'https://chitrayan-test.supabase.co';
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_test_only';
  process.env.RAZORPAY_KEY_ID = 'rzp_test_chitrayan123';
  process.env.RAZORPAY_KEY_SECRET = 'rzp_secret_test_only';
  process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_webhook_secret_test_only';
  delete process.env.RAZORPAY_ALLOW_LIVE;
}

describe('Vercel Serverless API security, checkout, webhooks & reader enforcement', () => {
  beforeEach(() => {
    resetMockDb();
    setFullTestEnv();
  });

  it('health endpoint exposes booleans without leaking secrets and enforces no-store', async () => {
    const res = await healthGet(new Request('http://localhost/api/health'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('no-store');
    const json = await res.json();
    expect(json).toMatchObject({
      ok: true,
      supabaseConfigured: true,
      razorpayConfigured: true,
      webhookConfigured: true,
      razorpayMode: 'test',
    });
    expect(JSON.stringify(json)).not.toContain('rzp_secret');
    expect(JSON.stringify(json)).not.toContain('sb_secret');
  });

  it('disables checkout cleanly with 503 and grants ZERO free ownership when Razorpay credentials are missing', async () => {
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;

    const req = new Request('http://localhost/api/checkout/create-order', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-user-a',
      },
      body: JSON.stringify({ bookSlug: 'samudra-ke-us-paar' }),
    });
    const res = await createOrderPost(req);
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.code).toBe('PAYMENT_NOT_CONFIGURED');
    expect(db.orders).toHaveLength(0);
    expect(db.entitlements).toHaveLength(0);
  });

  it('blocks live Razorpay keys unless RAZORPAY_ALLOW_LIVE=true', async () => {
    process.env.RAZORPAY_KEY_ID = 'rzp_live_blocked';
    const res = await createOrderPost(
      new Request('http://localhost/api/checkout/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-user-a',
        },
        body: JSON.stringify({ bookSlug: 'samudra-ke-us-paar' }),
      }),
    );
    expect(res.status).toBe(503);
  });

  it('rejects unauthenticated requests and client price tampering', async () => {
    const anonRes = await createOrderPost(
      new Request('http://localhost/api/checkout/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookSlug: 'samudra-ke-us-paar' }),
      }),
    );
    expect(anonRes.status).toBe(401);

    const tamperRes = await createOrderPost(
      new Request('http://localhost/api/checkout/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-user-a',
        },
        body: JSON.stringify({ bookSlug: 'samudra-ke-us-paar', pricePaise: 100 }),
      }),
    );
    expect(tamperRes.status).toBe(400);
    expect((await tamperRes.json()).code).toBe('CLIENT_PRICE_FORBIDDEN');
  });

  it('reuses pending orders, rejects forged HMAC signatures & cross-user verification, then unlocks after valid verification', async () => {
    const createReq1 = new Request('http://localhost/api/checkout/create-order', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-user-a',
      },
      body: JSON.stringify({ bookSlug: 'samudra-ke-us-paar' }),
    });
    const res1 = await createOrderPost(createReq1);
    expect(res1.status).toBe(201);
    const created1 = await res1.json();
    expect(created1.order.amountPaise).toBe(4900);
    expect(created1.reused).toBe(false);

    // Duplicate click reuses the same pending order
    const res2 = await createOrderPost(
      new Request('http://localhost/api/checkout/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-user-a',
        },
        body: JSON.stringify({ bookSlug: 'samudra-ke-us-paar' }),
      }),
    );
    expect(res2.status).toBe(200);
    const created2 = await res2.json();
    expect(created2.reused).toBe(true);
    expect(created2.order.id).toBe(created1.order.id);
    expect(db.orders).toHaveLength(1);

    const rzpOrderId = created1.order.providerOrderId;
    const rzpPaymentId = 'pay_test_captured_1';
    const validSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
      .update(`${rzpOrderId}|${rzpPaymentId}`)
      .digest('hex');

    db.razorpayPaymentsById.set(rzpPaymentId, {
      id: rzpPaymentId,
      order_id: rzpOrderId,
      amount: 4900,
      currency: 'INR',
      status: 'captured',
    });

    // Cross-account verify by User B must fail with 403
    const crossVerify = await verifyPost(
      new Request('http://localhost/api/checkout/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-user-b',
        },
        body: JSON.stringify({
          orderId: created1.order.id,
          razorpay_order_id: rzpOrderId,
          razorpay_payment_id: rzpPaymentId,
          razorpay_signature: validSig,
        }),
      }),
    );
    expect(crossVerify.status).toBe(403);

    // Bad signature fails 400 and leaves order locked
    const badSigVerify = await verifyPost(
      new Request('http://localhost/api/checkout/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-user-a',
        },
        body: JSON.stringify({
          orderId: created1.order.id,
          razorpay_order_id: rzpOrderId,
          razorpay_payment_id: rzpPaymentId,
          razorpay_signature: 'a'.repeat(64),
        }),
      }),
    );
    expect(badSigVerify.status).toBe(400);
    expect(db.entitlements).toHaveLength(0);

    // Valid signature + captured payment grants User A active entitlement
    const goodVerify = await verifyPost(
      new Request('http://localhost/api/checkout/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-user-a',
        },
        body: JSON.stringify({
          orderId: created1.order.id,
          razorpay_order_id: rzpOrderId,
          razorpay_payment_id: rzpPaymentId,
          razorpay_signature: validSig,
        }),
      }),
    );
    expect(goodVerify.status).toBe(200);
    expect((await goodVerify.json()).entitlementActive).toBe(true);

    // User A can fetch protected page 7 with 60s signed URL; User B gets 403!
    const readerA = await readerPagesGet(
      new Request('http://localhost/api/reader/pages?slug=samudra-ke-us-paar', {
        headers: { Authorization: 'Bearer token-user-a' },
      }),
    );
    expect(readerA.status).toBe(200);
    expect(readerA.headers.get('cache-control')).toContain('no-store');
    const readerAJson = await readerA.json();
    const page7 = readerAJson.pages.find((p: { pageNumber: number }) => p.pageNumber === 7);
    expect(page7.hindiTitle).toBe('अब बारी मेरी है');
    expect(page7.image).toContain('https://signed.supabase.local/samudra-ke-us-paar/pages/page-07.webp?token=sig_60');

    const readerB = await readerPagesGet(
      new Request('http://localhost/api/reader/pages?slug=samudra-ke-us-paar', {
        headers: { Authorization: 'Bearer token-user-b' },
      }),
    );
    expect(readerB.status).toBe(403);
    expect((await readerB.json()).code).toBe('ENTITLEMENT_REQUIRED');

    // Download returns 404 PDF_NOT_UPLOADED cleanly when PDF not uploaded to storage yet
    const dlA = await readerPagesGet(
      new Request('http://localhost/api/reader/pages?slug=samudra-ke-us-paar&mode=download', {
        headers: { Authorization: 'Bearer token-user-a' },
      }),
    );
    expect(dlA.status).toBe(404);
  });

  it('verifies raw webhook signatures, handles duplicates idempotently, and revokes access on refund.processed', async () => {
    const createRes = await createOrderPost(
      new Request('http://localhost/api/checkout/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-user-a',
        },
        body: JSON.stringify({ bookSlug: 'samudra-ke-us-paar' }),
      }),
    );
    const { order } = await createRes.json();

    const capturePayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_wh_1',
            order_id: order.providerOrderId,
            amount: 4900,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });

    // Reject forged signature over raw bytes
    const forgedWh = await webhookPost(
      new Request('http://localhost/api/webhooks/razorpay', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-razorpay-signature': 'f'.repeat(64),
          'x-razorpay-event-id': 'evt_1',
        },
        body: capturePayload,
      }),
    );
    expect(forgedWh.status).toBe(401);

    // Valid webhook unlocks order cleanly
    const validCaptureSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET!)
      .update(Buffer.from(capturePayload, 'utf8'))
      .digest('hex');

    const okWh = await webhookPost(
      new Request('http://localhost/api/webhooks/razorpay', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-razorpay-signature': validCaptureSig,
          'x-razorpay-event-id': 'evt_1',
        },
        body: capturePayload,
      }),
    );
    expect(okWh.status).toBe(200);
    expect(db.orders[0].status).toBe('paid');
    expect(db.entitlements[0].status).toBe('active');

    // Duplicate delivery is idempotent
    const dupWh = await webhookPost(
      new Request('http://localhost/api/webhooks/razorpay', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-razorpay-signature': validCaptureSig,
          'x-razorpay-event-id': 'evt_1',
        },
        body: capturePayload,
      }),
    );
    expect(dupWh.status).toBe(200);
    expect((await dupWh.json()).result.duplicate_event).toBe(true);

    // Refund webhook automatically revokes reading entitlement
    const refundPayload = JSON.stringify({
      event: 'refund.processed',
      payload: {
        refund: {
          entity: {
            id: 'rfnd_1',
            payment_id: 'pay_wh_1',
            amount: 4900,
          },
        },
      },
    });
    const refundSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET!)
      .update(Buffer.from(refundPayload, 'utf8'))
      .digest('hex');

    const refundWh = await webhookPost(
      new Request('http://localhost/api/webhooks/razorpay', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-razorpay-signature': refundSig,
          'x-razorpay-event-id': 'evt_refund_1',
        },
        body: refundPayload,
      }),
    );
    expect(refundWh.status).toBe(200);
    expect(db.orders[0].status).toBe('refunded');
    expect(db.entitlements[0].status).toBe('revoked');

    const readerAfterRefund = await readerPagesGet(
      new Request('http://localhost/api/reader/pages?slug=samudra-ke-us-paar', {
        headers: { Authorization: 'Bearer token-user-a' },
      }),
    );
    expect(readerAfterRefund.status).toBe(403);
  });

  it('reconciles pending orders, cancels pending orders, enforces admin RBAC, and enforces rate limits', async () => {
    const res1 = await createOrderPost(
      new Request('http://localhost/api/checkout/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-user-a',
        },
        body: JSON.stringify({ bookSlug: 'samudra-ke-us-paar' }),
      }),
    );
    const { order } = await res1.json();

    // Cancel works on pending order for owner
    const cancelRes = await cancelPost(
      new Request('http://localhost/api/checkout/cancel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-user-a',
        },
        body: JSON.stringify({ orderId: order.id }),
      }),
    );
    expect(cancelRes.status).toBe(200);
    expect((await cancelRes.json()).status).toBe('cancelled');

    // Create fresh pending order & reconcile captured payment
    const res2 = await createOrderPost(
      new Request('http://localhost/api/checkout/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-user-a',
        },
        body: JSON.stringify({ bookSlug: 'samudra-ke-us-paar' }),
      }),
    );
    const { order: order2 } = await res2.json();
    db.razorpayPaymentsById.set('pay_rec_1', {
      id: 'pay_rec_1',
      order_id: order2.providerOrderId,
      amount: 4900,
      currency: 'INR',
      status: 'captured',
    });

    const recRes = await reconcilePost(
      new Request('http://localhost/api/checkout/reconcile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-user-a',
        },
        body: JSON.stringify({ orderId: order2.id }),
      }),
    );
    expect(recRes.status).toBe(200);
    expect((await recRes.json()).status).toBe('paid');

    // Admin endpoint denies regular reader with 403 and allows admin with 200
    const readerAdminRes = await adminOverviewGet(
      new Request('http://localhost/api/admin/overview', {
        headers: { Authorization: 'Bearer token-user-a' },
      }),
    );
    expect(readerAdminRes.status).toBe(403);

    const trueAdminRes = await adminOverviewGet(
      new Request('http://localhost/api/admin/overview', {
        headers: { Authorization: 'Bearer token-admin' },
      }),
    );
    expect(trueAdminRes.status).toBe(200);
    expect((await trueAdminRes.json()).stats.paidOrdersCount).toBe(1);

    // Rate limit enforcement triggers 429
    db.rateLimits.set(`create-order:u:${USER_B.id}`, 15);
    const rlRes = await createOrderPost(
      new Request('http://localhost/api/checkout/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-user-b',
        },
        body: JSON.stringify({ bookSlug: 'samudra-ke-us-paar' }),
      }),
    );
    expect(rlRes.status).toBe(429);
    expect((await rlRes.json()).code).toBe('RATE_LIMITED');
  });
});
