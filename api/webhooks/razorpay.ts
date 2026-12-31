import crypto from 'node:crypto';
import {
  enforceRateLimit,
  getClientIp,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  jsonNoStore,
} from '../_lib/firebaseAdmin.js';
import {
  isRazorpayWebhookConfigured,
  verifyRazorpayWebhookRawSignature,
} from '../_lib/razorpayClient.js';
import {
  recordVerifiedPaymentTransaction,
  revokeOrderEntitlementTransaction,
} from '../_lib/paymentTransactions.js';

interface WebhookEntityPayload {
  payload?: {
    payment?: { entity?: Record<string, unknown> };
    order?: { entity?: Record<string, unknown> };
    refund?: { entity?: Record<string, unknown> };
    dispute?: { entity?: Record<string, unknown> };
  };
  event?: string;
}

export async function POST(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig() || !isRazorpayWebhookConfigured()) {
    return jsonNoStore(
      {
        ok: false,
        code: 'WEBHOOK_NOT_CONFIGURED',
        message: 'Razorpay webhook secret or Firebase backend is not configured yet.',
      },
      503,
    );
  }

  let rawBuffer: Buffer;
  try {
    const ab = await request.arrayBuffer();
    if (ab.byteLength > 262144) {
      return jsonNoStore(
        { ok: false, code: 'PAYLOAD_TOO_LARGE', message: 'Webhook payload too large.' },
        413,
      );
    }
    rawBuffer = Buffer.from(ab);
  } catch (err) {
    console.error('[api/webhooks/razorpay] raw body read error', err);
    return jsonNoStore({ ok: false, code: 'INVALID_BODY', message: 'Invalid raw body.' }, 400);
  }

  const signature = request.headers.get('x-razorpay-signature');
  if (!verifyRazorpayWebhookRawSignature(rawBuffer, signature)) {
    console.error('[api/webhooks/razorpay] invalid webhook signature');
    return jsonNoStore(
      { ok: false, code: 'INVALID_WEBHOOK_SIGNATURE', message: 'Invalid webhook signature.' },
      401,
    );
  }

  let admin;
  try {
    admin = getFirebaseAdmin();
  } catch (err) {
    console.error('[api/webhooks/razorpay] firebase init error', err);
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend unavailable.' }, 503);
  }

  const limited = await enforceRateLimit(admin.db, `webhook:ip:${getClientIp(request)}`, 120, 60);
  if (limited) return limited;

  let parsed: WebhookEntityPayload;
  try {
    parsed = JSON.parse(rawBuffer.toString('utf8')) as WebhookEntityPayload;
  } catch {
    return jsonNoStore({ ok: false, code: 'INVALID_JSON', message: 'Malformed webhook JSON.' }, 400);
  }

  const eventType = typeof parsed.event === 'string' ? parsed.event.trim() : '';
  if (!eventType) {
    return jsonNoStore({ ok: false, code: 'MISSING_EVENT', message: 'Missing webhook event.' }, 400);
  }

  const paymentEntity = parsed.payload?.payment?.entity ?? {};
  const orderEntity = parsed.payload?.order?.entity ?? {};
  const refundEntity = parsed.payload?.refund?.entity ?? {};
  const disputeEntity = parsed.payload?.dispute?.entity ?? {};

  const providerPaymentId =
    typeof paymentEntity.id === 'string'
      ? paymentEntity.id
      : typeof refundEntity.payment_id === 'string'
        ? refundEntity.payment_id
        : typeof disputeEntity.payment_id === 'string'
          ? disputeEntity.payment_id
          : null;

  const providerOrderId =
    typeof paymentEntity.order_id === 'string'
      ? paymentEntity.order_id
      : typeof orderEntity.id === 'string'
        ? orderEntity.id
        : null;

  const headerEventId = request.headers.get('x-razorpay-event-id')?.trim();
  const safeHeaderId = headerEventId ? headerEventId.replace(/[^a-zA-Z0-9:_-]/g, '_') : null;
  const eventId =
    safeHeaderId ||
    `rzp_${eventType}_${crypto.createHash('sha256').update(rawBuffer).digest('hex').slice(0, 28)}`;

  if (eventType === 'payment.captured' || eventType === 'order.paid' || eventType === 'payment.dispute.won') {
    const amountRaw = paymentEntity.amount ?? orderEntity.amount;
    const currencyRaw = paymentEntity.currency ?? orderEntity.currency ?? 'INR';
    const amountPaise = Number(amountRaw);
    const currency = String(currencyRaw).toUpperCase();

    if (!providerOrderId || !Number.isFinite(amountPaise) || amountPaise <= 0) {
      return jsonNoStore({ ok: true, ignored: true, reason: 'missing_order_or_amount' }, 200);
    }

    const res = await recordVerifiedPaymentTransaction({
      db: admin.db,
      providerOrderId,
      providerPaymentId,
      amountPaise: Math.round(amountPaise),
      currency,
      eventId,
      eventType,
      rawPayload: parsed as Record<string, unknown>,
    });

    if (!res.ok && res.reason === 'order_not_found') {
      return jsonNoStore({ ok: true, acknowledged: true, reason: 'unknown_provider_order' }, 200);
    }

    if (!res.ok) {
      console.error('[api/webhooks/razorpay] record mismatch', res);
      return jsonNoStore({ ok: false, code: 'WEBHOOK_REJECTED', message: res.reason || 'Rejected' }, 400);
    }

    return jsonNoStore({ ok: true, eventId, eventType, result: res }, 200);
  }

  if (eventType === 'payment.failed') {
    const reason =
      typeof paymentEntity.error_description === 'string'
        ? paymentEntity.error_description
        : typeof paymentEntity.error_reason === 'string'
          ? paymentEntity.error_reason
          : 'Payment failed';

    let orderId: string | null = null;
    if (providerOrderId) {
      const snap = await admin.db
        .collection('orders')
        .where('providerOrderId', '==', providerOrderId)
        .limit(1)
        .get();

      if (!snap.empty) {
        const orderDoc = snap.docs[0];
        orderId = orderDoc.id;
        if (orderDoc.data().status === 'pending') {
          await orderDoc.ref.update({
            status: 'failed',
            providerPaymentId,
            failureReason: reason,
            updatedAt: new Date().toISOString(),
          });
        }
      }
    }

    const evRef = admin.db.collection('paymentEvents').doc(eventId);
    const evSnap = await evRef.get();
    if (!evSnap.exists) {
      const nowIso = new Date().toISOString();
      await evRef.set({
        id: eventId,
        orderId,
        provider: 'razorpay',
        eventId,
        eventType,
        providerOrderId,
        providerPaymentId,
        status: 'failed',
        rawPayload: parsed,
        processedAt: nowIso,
        createdAt: nowIso,
      });
    }

    return jsonNoStore({ ok: true, eventId, eventType, status: 'failed' }, 200);
  }

  if (
    eventType === 'refund.processed' ||
    eventType === 'refund.created' ||
    eventType === 'payment.dispute.created' ||
    eventType === 'payment.dispute.lost'
  ) {
    const nextStatus = eventType.startsWith('refund.') ? 'refunded' : 'disputed';
    const reason =
      nextStatus === 'refunded'
        ? 'Refund processed via Razorpay'
        : 'Chargeback dispute opened via Razorpay';

    const res = await revokeOrderEntitlementTransaction({
      db: admin.db,
      providerOrderId,
      providerPaymentId,
      nextStatus,
      reason,
      eventId,
      eventType,
      rawPayload: parsed as Record<string, unknown>,
    });

    if (!res.ok && res.reason === 'order_not_found') {
      return jsonNoStore({ ok: true, acknowledged: true, reason: 'unknown_order' }, 200);
    }

    return jsonNoStore({ ok: true, eventId, eventType, result: res }, 200);
  }

  return jsonNoStore({ ok: true, eventId, eventType, ignored: true }, 200);
}
