import crypto from 'node:crypto';
import {
  enforceRateLimit,
  getClientIp,
  getSupabaseAdmin,
  hasSupabaseServerConfig,
  jsonNoStore,
} from '../_lib/supabaseAdmin.ts';
import {
  isRazorpayWebhookConfigured,
  verifyRazorpayWebhookRawSignature,
} from '../_lib/razorpayClient.ts';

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
  if (!hasSupabaseServerConfig() || !isRazorpayWebhookConfigured()) {
    return jsonNoStore(
      {
        ok: false,
        code: 'WEBHOOK_NOT_CONFIGURED',
        message: 'Razorpay webhook secret or Supabase backend is not configured yet.',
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
    console.error('[api/webhooks/razorpay] failed reading raw body', err);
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
    admin = getSupabaseAdmin();
  } catch (err) {
    console.error('[api/webhooks/razorpay] supabase init error', err);
    return jsonNoStore(
      { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend unavailable.' },
      503,
    );
  }

  const limited = await enforceRateLimit(
    admin,
    `webhook:ip:${getClientIp(request)}`,
    120,
    60,
  );
  if (limited) return limited;

  let parsed: WebhookEntityPayload;
  try {
    parsed = JSON.parse(rawBuffer.toString('utf8')) as WebhookEntityPayload;
  } catch {
    return jsonNoStore({ ok: false, code: 'INVALID_JSON', message: 'Malformed webhook JSON.' }, 400);
  }

  const eventType = typeof parsed.event === 'string' ? parsed.event.trim() : '';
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
  const eventId =
    headerEventId ||
    `rzp:${eventType}:${crypto.createHash('sha256').update(rawBuffer).digest('hex').slice(0, 32)}`;

  if (!eventType) {
    return jsonNoStore({ ok: false, code: 'MISSING_EVENT', message: 'Missing webhook event.' }, 400);
  }

  if (eventType === 'payment.captured' || eventType === 'order.paid' || eventType === 'payment.dispute.won') {
    const amountRaw = paymentEntity.amount ?? orderEntity.amount;
    const currencyRaw = paymentEntity.currency ?? orderEntity.currency ?? 'INR';
    const amountPaise = Number(amountRaw);
    const currency = String(currencyRaw).toUpperCase();

    if (!providerOrderId || !Number.isFinite(amountPaise) || amountPaise <= 0) {
      return jsonNoStore({ ok: true, ignored: true, reason: 'missing_order_or_amount' }, 200);
    }

    const { data: orderRow } = await admin
      .from('orders')
      .select('id')
      .eq('provider_order_id', providerOrderId)
      .maybeSingle();

    if (!orderRow) {
      return jsonNoStore({ ok: true, acknowledged: true, reason: 'unknown_provider_order' }, 200);
    }

    const { data: rpcRes, error: rpcErr } = await admin.rpc('chitrayan_record_verified_payment', {
      p_order_id: orderRow.id,
      p_provider_order_id: providerOrderId,
      p_provider_payment_id: providerPaymentId,
      p_amount_paise: Math.round(amountPaise),
      p_currency: currency,
      p_event_id: eventId,
      p_event_type: eventType,
      p_raw_payload: parsed as Record<string, unknown>,
    });

    if (rpcErr) {
      console.error('[api/webhooks/razorpay] record payment rpc error', {
        eventId,
        eventType,
        message: rpcErr.message,
      });
      return jsonNoStore({ ok: false, code: 'WEBHOOK_DB_ERROR', message: 'Processing error.' }, 500);
    }

    return jsonNoStore({ ok: true, eventId, eventType, result: rpcRes }, 200);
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
      const { data: orderRow } = await admin
        .from('orders')
        .select('id, status')
        .eq('provider_order_id', providerOrderId)
        .maybeSingle();

      if (orderRow) {
        orderId = orderRow.id;
        if (orderRow.status === 'pending') {
          await admin
            .from('orders')
            .update({
              status: 'failed',
              provider_payment_id: providerPaymentId,
              failure_reason: reason,
            })
            .eq('id', orderRow.id)
            .eq('status', 'pending');
        }
      }
    }

    await admin
      .from('payment_events')
      .upsert(
        {
          order_id: orderId,
          provider: 'razorpay',
          event_id: eventId,
          event_type: eventType,
          provider_order_id: providerOrderId,
          provider_payment_id: providerPaymentId,
          status: 'failed',
          raw_payload: parsed,
        },
        { onConflict: 'event_id', ignoreDuplicates: true },
      );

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

    const { data: rpcRes, error: rpcErr } = await admin.rpc('chitrayan_revoke_order_entitlement', {
      p_provider_order_id: providerOrderId,
      p_provider_payment_id: providerPaymentId,
      p_next_status: nextStatus,
      p_reason: reason,
      p_event_id: eventId,
      p_event_type: eventType,
      p_raw_payload: parsed as Record<string, unknown>,
    });

    if (rpcErr) {
      console.error('[api/webhooks/razorpay] revoke entitlement rpc error', {
        eventId,
        eventType,
        message: rpcErr.message,
      });
      return jsonNoStore({ ok: false, code: 'WEBHOOK_DB_ERROR', message: 'Revocation error.' }, 500);
    }

    return jsonNoStore({ ok: true, eventId, eventType, result: rpcRes }, 200);
  }

  return jsonNoStore({ ok: true, eventId, eventType, ignored: true }, 200);
}
