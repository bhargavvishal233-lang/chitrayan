import {
  enforceRateLimit,
  getSupabaseAdmin,
  hasSupabaseServerConfig,
  jsonNoStore,
  readJsonBody,
  requireAuthUser,
  UUID_PATTERN,
} from '../_lib/supabaseAdmin.js';
import {
  getRazorpayClient,
  isRazorpayConfigured,
  verifyCheckoutPaymentSignature,
} from '../_lib/razorpayClient.js';

export async function POST(request: Request): Promise<Response> {
  if (!hasSupabaseServerConfig()) {
    return jsonNoStore(
      { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend is not configured yet.' },
      503,
    );
  }

  let admin;
  try {
    admin = getSupabaseAdmin();
  } catch (err) {
    console.error('[api/checkout/verify] supabase init error', err);
    return jsonNoStore(
      { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend is not configured yet.' },
      503,
    );
  }

  const auth = await requireAuthUser(request, admin);
  if ('response' in auth) return auth.response;
  const { user } = auth.ctx;

  const limited = await enforceRateLimit(admin, `verify:u:${user.id}`, 25, 60);
  if (limited) return limited;

  if (!isRazorpayConfigured()) {
    return jsonNoStore(
      {
        ok: false,
        code: 'PAYMENT_NOT_CONFIGURED',
        message: 'Razorpay credentials are missing. Payment verification is disabled.',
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
    !UUID_PATTERN.test(orderId) ||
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

  const { data: order, error: orderErr } = await admin
    .from('orders')
    .select('id, user_id, book_id, amount_paise, currency, status, provider_order_id, provider_payment_id')
    .eq('id', orderId)
    .maybeSingle();

  if (orderErr) {
    console.error('[api/checkout/verify] order lookup failed', { orderId, message: orderErr.message });
    return jsonNoStore(
      { ok: false, code: 'ORDER_LOOKUP_FAILED', message: 'Unable to load order.' },
      500,
    );
  }

  if (!order) {
    return jsonNoStore(
      { ok: false, code: 'ORDER_NOT_FOUND', message: 'Order reference not found.' },
      404,
    );
  }

  if (order.user_id !== user.id) {
    console.error('[api/checkout/verify] cross-account verification rejected', {
      orderId,
      actorUserId: user.id,
    });
    return jsonNoStore(
      { ok: false, code: 'FORBIDDEN', message: 'This order does not belong to your account.' },
      403,
    );
  }

  if (order.status === 'refunded' || order.status === 'disputed') {
    return jsonNoStore(
      {
        ok: false,
        code: 'ORDER_REVOKED',
        message: 'This order has already been refunded or disputed.',
      },
      409,
    );
  }

  if (order.provider_order_id !== rzpOrderId) {
    return jsonNoStore(
      {
        ok: false,
        code: 'ORDER_MISMATCH',
        message: 'Razorpay order ID does not match this Chitrayan order.',
      },
      400,
    );
  }

  if (order.status === 'paid') {
    return jsonNoStore(
      {
        ok: true,
        alreadyVerified: true,
        orderId: order.id,
        status: 'paid',
        entitlementActive: true,
      },
      200,
    );
  }

  const signatureOk = verifyCheckoutPaymentSignature({
    orderId: rzpOrderId,
    paymentId: rzpPaymentId,
    signature: rzpSignature,
  });

  if (!signatureOk) {
    console.error('[api/checkout/verify] signature mismatch', {
      orderId: order.id,
      userId: user.id,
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
      paymentAmount !== order.amount_paise ||
      paymentCurrency !== order.currency
    ) {
      console.error('[api/checkout/verify] payment metadata mismatch', {
        orderId: order.id,
        expectedAmount: order.amount_paise,
        gotAmount: paymentAmount,
        gotCurrency: paymentCurrency,
      });
      return jsonNoStore(
        {
          ok: false,
          code: 'PAYMENT_MISMATCH',
          message: 'Payment amount, currency, or order binding did not match server record.',
        },
        400,
      );
    }

    if (payment.status === 'failed') {
      await admin
        .from('orders')
        .update({
          status: 'failed',
          provider_payment_id: payment.id,
          failure_reason: payment.error_description || payment.error_reason || 'Payment failed',
        })
        .eq('id', order.id)
        .eq('status', 'pending');

      return jsonNoStore(
        {
          ok: false,
          code: 'PAYMENT_FAILED',
          message: 'Payment was reported as failed by the gateway.',
        },
        402,
      );
    }

    if (payment.status !== 'captured') {
      return jsonNoStore(
        {
          ok: true,
          orderId: order.id,
          status: 'pending',
          entitlementActive: false,
          message: 'Payment is authorized and awaiting capture settlement.',
        },
        202,
      );
    }

    const { data: rpcRes, error: rpcErr } = await admin.rpc('chitrayan_record_verified_payment', {
      p_order_id: order.id,
      p_provider_order_id: rzpOrderId,
      p_provider_payment_id: payment.id,
      p_amount_paise: order.amount_paise,
      p_currency: order.currency,
      p_event_id: `verify:${payment.id}`,
      p_event_type: 'checkout.verify',
      p_raw_payload: {
        payment_id: payment.id,
        order_id: rzpOrderId,
        amount: paymentAmount,
        currency: paymentCurrency,
        status: payment.status,
      },
    });

    if (rpcErr || !rpcRes || rpcRes.ok !== true) {
      console.error('[api/checkout/verify] rpc failure', {
        orderId: order.id,
        rpcErr: rpcErr?.message,
        rpcRes,
      });
      return jsonNoStore(
        {
          ok: false,
          code: 'ENTITLEMENT_GRANT_FAILED',
          message: 'Payment could not be reconciled cleanly. Check order status shortly.',
        },
        500,
      );
    }

    return jsonNoStore(
      {
        ok: true,
        orderId: order.id,
        providerOrderId: rzpOrderId,
        providerPaymentId: payment.id,
        status: rpcRes.status || 'paid',
        entitlementActive: (rpcRes.status || 'paid') === 'paid',
      },
      200,
    );
  } catch (err) {
    console.error('[api/checkout/verify] gateway verify error', {
      orderId: order.id,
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
