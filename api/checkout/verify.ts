import {
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  ID_PATTERN,
  jsonNoStore,
  readJsonBody,
  requireAuthUser,
} from '../_lib/firebaseAdmin.js';
import {
  getRazorpayClient,
  isRazorpayConfigured,
  verifyCheckoutPaymentSignature,
} from '../_lib/razorpayClient.js';
import { recordVerifiedPaymentTransaction } from '../_lib/paymentTransactions.js';

export async function POST(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore(
      { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Firebase backend is not configured.' },
      503,
    );
  }

  let admin;
  try {
    admin = getFirebaseAdmin();
  } catch (err) {
    console.error('[api/checkout/verify] firebase init error', err);
    return jsonNoStore(
      { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Firebase backend is not configured.' },
      503,
    );
  }

  const authRes = await requireAuthUser(request, admin);
  if ('response' in authRes) return authRes.response;
  const { uid } = authRes.ctx;

  const limited = await enforceRateLimit(admin.db, `verify:u:${uid}`, 25, 60);
  if (limited) return limited;

  if (!isRazorpayConfigured()) {
    return jsonNoStore(
      {
        ok: false,
        code: 'PAYMENT_NOT_CONFIGURED',
        message: 'Razorpay credentials are missing. Verification is disabled.',
      },
      503,
    );
  }

  const bodyRes = await readJsonBody(request, 8192);
  if ('response' in bodyRes) return bodyRes.response;
  const body = bodyRes.data;

  const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
  const rzpOrderId =
    typeof body.razorpay_order_id === 'string'
      ? body.razorpay_order_id.trim()
      : typeof body.razorpayOrderId === 'string'
        ? body.razorpayOrderId.trim()
        : '';
  const rzpPaymentId =
    typeof body.razorpay_payment_id === 'string'
      ? body.razorpay_payment_id.trim()
      : typeof body.razorpayPaymentId === 'string'
        ? body.razorpayPaymentId.trim()
        : '';
  const rzpSignature =
    typeof body.razorpay_signature === 'string'
      ? body.razorpay_signature.trim()
      : typeof body.razorpaySignature === 'string'
        ? body.razorpaySignature.trim()
        : '';

  if (
    !ID_PATTERN.test(orderId) ||
    !rzpOrderId ||
    !rzpPaymentId ||
    !rzpSignature ||
    rzpOrderId.length > 100 ||
    rzpPaymentId.length > 100
  ) {
    return jsonNoStore(
      {
        ok: false,
        code: 'INVALID_VERIFY_PAYLOAD',
        message: 'Missing or malformed Razorpay verification parameters.',
      },
      400,
    );
  }

  const { db } = admin;
  const orderSnap = await db.collection('orders').doc(orderId).get();
  if (!orderSnap.exists) {
    return jsonNoStore({ ok: false, code: 'ORDER_NOT_FOUND', message: 'Order reference not found.' }, 404);
  }

  const order = orderSnap.data()!;
  if (order.uid !== uid) {
    console.error('[api/checkout/verify] cross-account verify rejected', { orderId, actorUid: uid });
    return jsonNoStore(
      { ok: false, code: 'FORBIDDEN', message: 'This order does not belong to your account.' },
      403,
    );
  }

  if (order.status === 'refunded' || order.status === 'disputed') {
    return jsonNoStore(
      { ok: false, code: 'ORDER_REVOKED', message: 'This order has already been refunded or disputed.' },
      409,
    );
  }

  if (order.providerOrderId !== rzpOrderId) {
    return jsonNoStore(
      { ok: false, code: 'ORDER_MISMATCH', message: 'Razorpay order ID mismatch.' },
      400,
    );
  }

  if (order.status === 'paid') {
    return jsonNoStore(
      {
        ok: true,
        alreadyVerified: true,
        orderId: orderSnap.id,
        status: 'paid',
        entitlementActive: true,
      },
      200,
    );
  }

  const sigValid = verifyCheckoutPaymentSignature({
    orderId: rzpOrderId,
    paymentId: rzpPaymentId,
    signature: rzpSignature,
  });

  if (!sigValid) {
    console.error('[api/checkout/verify] signature mismatch', {
      orderId: orderSnap.id,
      uid,
      rzpOrderId,
    });
    return jsonNoStore(
      {
        ok: false,
        code: 'INVALID_SIGNATURE',
        message: 'Payment signature verification failed. Access was not granted.',
      },
      400,
    );
  }

  try {
    const { client: razorpay } = getRazorpayClient();
    const payment = await razorpay.payments.fetch(rzpPaymentId);
    const paymentCurrency = String(payment.currency || '').toUpperCase();
    const paymentAmount = Number(payment.amount);

    if (
      payment.order_id !== rzpOrderId ||
      paymentAmount !== Number(order.amountPaise) ||
      paymentCurrency !== String(order.currency)
    ) {
      console.error('[api/checkout/verify] payment metadata mismatch', {
        orderId: orderSnap.id,
        expectedAmount: order.amountPaise,
        gotAmount: paymentAmount,
        gotCurrency: paymentCurrency,
      });
      return jsonNoStore(
        {
          ok: false,
          code: 'PAYMENT_MISMATCH',
          message: 'Payment amount, currency, or order ID did not match server record.',
        },
        400,
      );
    }

    if (payment.status === 'failed') {
      await orderSnap.ref.update({
        status: 'failed',
        providerPaymentId: payment.id,
        failureReason: payment.error_description || payment.error_reason || 'Payment failed',
        updatedAt: new Date().toISOString(),
      });
      return jsonNoStore(
        { ok: false, code: 'PAYMENT_FAILED', message: 'Payment was reported as failed by gateway.' },
        402,
      );
    }

    if (payment.status !== 'captured') {
      return jsonNoStore(
        {
          ok: true,
          orderId: orderSnap.id,
          status: 'pending',
          entitlementActive: false,
          message: 'Payment authorized and awaiting settlement capture.',
        },
        202,
      );
    }

    const txRes = await recordVerifiedPaymentTransaction({
      db,
      orderId: orderSnap.id,
      providerOrderId: rzpOrderId,
      providerPaymentId: payment.id,
      amountPaise: Number(order.amountPaise),
      currency: String(order.currency),
      eventId: `verify_${payment.id}`,
      eventType: 'checkout.verify',
      rawPayload: {
        payment_id: payment.id,
        order_id: rzpOrderId,
        amount: paymentAmount,
        currency: paymentCurrency,
        status: payment.status,
      },
    });

    if (!txRes.ok) {
      return jsonNoStore(
        { ok: false, code: 'ENTITLEMENT_GRANT_FAILED', message: 'Unable to reconcile purchase.' },
        500,
      );
    }

    return jsonNoStore(
      {
        ok: true,
        orderId: orderSnap.id,
        providerOrderId: rzpOrderId,
        providerPaymentId: payment.id,
        status: txRes.status || 'paid',
        entitlementActive: (txRes.status || 'paid') === 'paid',
      },
      200,
    );
  } catch (err) {
    console.error('[api/checkout/verify] gateway verify error', {
      orderId: orderSnap.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return jsonNoStore(
      {
        ok: false,
        code: 'PAYMENT_VERIFY_GATEWAY_ERROR',
        message: 'Unable to verify payment status with gateway right now.',
      },
      502,
    );
  }
}
