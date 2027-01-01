import crypto from 'node:crypto';
import { isBookCurrentlyFree, loadAccessPolicy } from '../accessControl.js';
import {
  applyCouponReservationInTx,
  evaluateCouponForUser,
  normalizeCouponRecord,
} from '../couponsHelper.js';
import {
  enforceRateLimit,
  getClientIp,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  jsonNoStore,
  readJsonBody,
  requireAuthUser,
  SLUG_PATTERN,
} from '../firebaseAdmin.js';
import { getRazorpayClient, isRazorpayConfigured } from '../razorpayClient.js';

export async function POST(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore(
      {
        ok: false,
        code: 'BACKEND_NOT_CONFIGURED',
        message: 'Firebase backend environment variables are not configured yet.',
      },
      503,
    );
  }

  let admin;
  try {
    admin = getFirebaseAdmin();
  } catch (err) {
    console.error('[api/checkout/create-order] firebase init error', err);
    return jsonNoStore(
      {
        ok: false,
        code: 'BACKEND_NOT_CONFIGURED',
        message: 'Firebase backend environment variables are not configured yet.',
      },
      503,
    );
  }

  const authRes = await requireAuthUser(request, admin);
  if ('response' in authRes) return authRes.response;
  const { uid } = authRes.ctx;

  const ip = getClientIp(request);
  const limitedUser = await enforceRateLimit(admin.db, `create-order:u:${uid}`, 15, 60);
  if (limitedUser) return limitedUser;
  const limitedIp = await enforceRateLimit(admin.db, `create-order:ip:${ip}`, 30, 60);
  if (limitedIp) return limitedIp;

  const bodyRes = await readJsonBody(request, 8192);
  if ('response' in bodyRes) return bodyRes.response;
  const body = bodyRes.data;

  // Reject client price, currency, uid, or status manipulation cleanly.
  if (
    body.amountPaise !== undefined ||
    body.pricePaise !== undefined ||
    body.amount !== undefined ||
    body.currency !== undefined ||
    body.uid !== undefined ||
    body.userId !== undefined ||
    body.status !== undefined
  ) {
    return jsonNoStore(
      {
        ok: false,
        code: 'CLIENT_PRICE_FORBIDDEN',
        message: 'Pricing, currency, and account identity are enforced exclusively by the server.',
      },
      400,
    );
  }

  const rawSlug =
    typeof body.bookSlug === 'string'
      ? body.bookSlug
      : typeof body.slug === 'string'
        ? body.slug
        : '';
  const bookSlug = rawSlug.trim().toLowerCase();

  if (!SLUG_PATTERN.test(bookSlug)) {
    return jsonNoStore(
      { ok: false, code: 'INVALID_BOOK_SLUG', message: 'Invalid book identifier.' },
      400,
    );
  }

  if (!isRazorpayConfigured()) {
    return jsonNoStore(
      {
        ok: false,
        code: 'PAYMENT_NOT_CONFIGURED',
        message:
          'Razorpay Test Mode credentials are not configured yet. Checkout is temporarily disabled and no ownership was granted.',
      },
      503,
    );
  }

  const { db } = admin;
  const [policy, bookSnap] = await Promise.all([
    loadAccessPolicy(db),
    db.collection('books').doc(bookSlug).get(),
  ]);
  const book = bookSnap.data();

  if (policy.freeLaunchMode) {
    return jsonNoStore(
      {
        ok: false,
        code: 'FREE_LAUNCH_MODE_ACTIVE',
        message: 'All published stories are free to read during Free Launch Mode. Payments are disabled.',
      },
      409,
    );
  }

  if (!bookSnap.exists || !book || book.published !== true) {
    return jsonNoStore(
      { ok: false, code: 'BOOK_NOT_FOUND', message: 'Requested book was not found.' },
      404,
    );
  }

  if (isBookCurrentlyFree(book, policy)) {
    return jsonNoStore(
      {
        ok: false,
        code: 'BOOK_IS_FREE',
        message: 'This story is currently marked as free to read by Chitrayan.',
      },
      409,
    );
  }

  if (book.availability !== 'available' || !book.pricePaise || Number(book.pricePaise) <= 0) {
    return jsonNoStore(
      {
        ok: false,
        code: 'BOOK_NOT_FOR_SALE',
        message: 'This forthcoming title is not open for purchase yet.',
      },
      409,
    );
  }

  const rawCoupon = typeof body.couponCode === 'string' ? body.couponCode.trim().toUpperCase() : '';
  const pricePaise = Number(book.pricePaise);
  const currency = String(book.currency || 'INR');

  // Atomically check entitlement, validate optional coupon, & reuse/lock single pending order per (uid, book).
  const txResult = await db.runTransaction(async (tx) => {
    const entSnap = await tx.get(
      db.collection('users').doc(uid).collection('entitlements').doc(bookSlug),
    );
    const ent = entSnap.data();
    if (entSnap.exists && ent?.status === 'active' && !ent?.revokedAt) {
      return { kind: 'already_owned' as const };
    }

    const pendingSnap = await tx.get(
      db
        .collection('orders')
        .where('uid', '==', uid)
        .where('bookId', '==', bookSlug)
        .where('status', '==', 'pending')
        .limit(1),
    );

    if (!pendingSnap.empty) {
      const docSnap = pendingSnap.docs[0];
      const existing = docSnap.data();
      if (existing.providerOrderId) {
        return {
          kind: 'reused' as const,
          orderId: docSnap.id,
          data: existing,
        };
      }
      return {
        kind: 'pending_uninitialized' as const,
        orderId: docSnap.id,
        data: existing,
      };
    }

    let finalAmountPaise = pricePaise;
    let discountPaise = 0;
    let appliedCoupon: string | null = null;
    const newOrderId = crypto.randomUUID();

    if (rawCoupon) {
      const evalRes = await evaluateCouponForUser({
        db,
        tx,
        rawCode: rawCoupon,
        uid,
        bookSlug,
        pricePaise,
      });
      if (!evalRes.valid) {
        return {
          kind: 'coupon_invalid' as const,
          reason: evalRes.reason || 'Coupon is not valid.',
        };
      }
      finalAmountPaise = evalRes.finalAmountPaise;
      discountPaise = evalRes.discountPaise;
      appliedCoupon = evalRes.code;

      const cSnap = await tx.get(db.collection('coupons').doc(evalRes.code));
      const uRedeemSnap = await tx.get(
        db.collection('couponRedemptions').doc(`${evalRes.code}__user__${uid}`),
      );
      const normCoupon = normalizeCouponRecord(evalRes.code, (cSnap.data() ?? {}) as Record<string, unknown>);
      applyCouponReservationInTx({
        db,
        tx,
        code: evalRes.code,
        uid,
        orderId: newOrderId,
        bookSlug,
        discountPaise,
        existingCouponUsedCount: normCoupon.usedCount,
        existingUserRedeemCount: Number(uRedeemSnap.data()?.count || 0),
      });
    }

    const receipt = `ch_${crypto.randomBytes(12).toString('hex')}`;
    const nowIso = new Date().toISOString();
    const orderPayload = {
      id: newOrderId,
      uid,
      bookId: bookSlug,
      bookSlug,
      bookTitle: String(book.title),
      originalAmountPaise: pricePaise,
      discountPaise,
      couponCode: appliedCoupon,
      amountPaise: finalAmountPaise,
      currency,
      status: 'pending',
      provider: 'razorpay',
      providerOrderId: null,
      providerPaymentId: null,
      receipt,
      failureReason: null,
      paidAt: null,
      refundedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    tx.set(db.collection('orders').doc(newOrderId), orderPayload);
    return {
      kind: 'created' as const,
      orderId: newOrderId,
      data: orderPayload,
    };
  });

  if (txResult.kind === 'already_owned') {
    return jsonNoStore(
      { ok: false, code: 'ALREADY_OWNED', message: 'You already own this edition in My Books.' },
      409,
    );
  }

  if (txResult.kind === 'coupon_invalid') {
    return jsonNoStore(
      { ok: false, code: 'INVALID_COUPON', message: txResult.reason },
      400,
    );
  }

  const { client: razorpay, keyId } = getRazorpayClient();

  if (txResult.kind === 'reused') {
    return jsonNoStore(
      {
        ok: true,
        reused: true,
        keyId,
        mode: 'test',
        order: {
          id: txResult.orderId,
          providerOrderId: String(txResult.data.providerOrderId),
          bookSlug,
          bookTitle: String(txResult.data.bookTitle || book.title),
          amountPaise: Number(txResult.data.amountPaise),
          currency: String(txResult.data.currency || 'INR'),
          status: 'pending',
          receipt: String(txResult.data.receipt),
          createdAtIso: String(txResult.data.createdAt),
        },
      },
      200,
    );
  }

  const receipt = String(txResult.data.receipt);
  const chargeAmountPaise = Number(txResult.data.amountPaise ?? pricePaise);

  try {
    const rzpOrder = await razorpay.orders.create({
      amount: chargeAmountPaise,
      currency,
      receipt,
      notes: {
        order_id: txResult.orderId,
        uid,
        book_id: bookSlug,
        book_slug: bookSlug,
      },
    });

    await db.collection('orders').doc(txResult.orderId).update({
      providerOrderId: rzpOrder.id,
      updatedAt: new Date().toISOString(),
    });

    return jsonNoStore(
      {
        ok: true,
        reused: false,
        keyId,
        mode: 'test',
        order: {
          id: txResult.orderId,
          providerOrderId: rzpOrder.id,
          bookSlug,
          bookTitle: String(book.title),
          amountPaise: chargeAmountPaise,
          originalAmountPaise: pricePaise,
          discountPaise: Number(txResult.data.discountPaise || 0),
          couponCode: txResult.data.couponCode ?? null,
          currency,
          status: 'pending',
          receipt,
          createdAtIso: String(txResult.data.createdAt),
        },
      },
      201,
    );
  } catch (err) {
    console.error('[api/checkout/create-order] razorpay orders.create failed', {
      orderId: txResult.orderId,
      error: err instanceof Error ? err.message : String(err),
    });

    await db.collection('orders').doc(txResult.orderId).update({
      status: 'failed',
      failureReason: 'Gateway order initialization failed',
      updatedAt: new Date().toISOString(),
    });

    return jsonNoStore(
      {
        ok: false,
        code: 'PAYMENT_GATEWAY_ERROR',
        message: 'Payment gateway could not initialize the order. Please try again.',
      },
      502,
    );
  }
}
