import {
  enforceRateLimit,
  getSupabaseAdmin,
  hasSupabaseServerConfig,
  jsonNoStore,
  readJsonBody,
  requireAuthUser,
  UUID_PATTERN,
} from '../_lib/supabaseAdmin.js';
import { getRazorpayClient, isRazorpayConfigured } from '../_lib/razorpayClient.js';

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
    console.error('[api/checkout/reconcile] supabase init error', err);
    return jsonNoStore(
      { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend is not configured yet.' },
      503,
    );
  }

  const auth = await requireAuthUser(request, admin);
  if ('response' in auth) return auth.response;
  const { user } = auth.ctx;

  const limited = await enforceRateLimit(admin, `reconcile:u:${user.id}`, 20, 60);
  if (limited) return limited;

  const bodyRes = await readJsonBody(request, 4096);
  if ('response' in bodyRes) return bodyRes.response;
  const orderId = typeof bodyRes.data.orderId === 'string' ? bodyRes.data.orderId.trim() : '';

  if (!UUID_PATTERN.test(orderId)) {
    return jsonNoStore(
      { ok: false, code: 'INVALID_ORDER_ID', message: 'Invalid order reference.' },
      400,
    );
  }

  const { data: order, error: orderErr } = await admin
    .from('orders')
    .select('id, user_id, book_id, amount_paise, currency, status, provider_order_id, provider_payment_id')
    .eq('id', orderId)
    .maybeSingle();

  if (orderErr) {
    console.error('[api/checkout/reconcile] order lookup failed', { orderId, message: orderErr.message });
    return jsonNoStore(
      { ok: false, code: 'ORDER_LOOKUP_FAILED', message: 'Unable to load order status.' },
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
    return jsonNoStore(
      { ok: false, code: 'FORBIDDEN', message: 'This order does not belong to your account.' },
      403,
    );
  }

  if (order.status !== 'pending') {
    return jsonNoStore(
      {
        ok: true,
        orderId: order.id,
        status: order.status,
        entitlementActive: order.status === 'paid',
      },
      200,
    );
  }

  if (!order.provider_order_id || !isRazorpayConfigured()) {
    return jsonNoStore(
      {
        ok: false,
        code: 'PAYMENT_NOT_CONFIGURED',
        message: 'Razorpay gateway is not configured yet to reconcile pending orders.',
      },
      503,
    );
  }

  try {
    const { client: razorpay } = getRazorpayClient();
    const paymentsResp = await razorpay.orders.fetchPayments(order.provider_order_id);
    const items = Array.isArray(paymentsResp?.items) ? paymentsResp.items : [];

    const captured = items.find(
      (p) =>
        p.status === 'captured' &&
        Number(p.amount) === order.amount_paise &&
        String(p.currency || '').toUpperCase() === order.currency,
    );

    if (captured) {
      const { data: rpcRes, error: rpcErr } = await admin.rpc('chitrayan_record_verified_payment', {
        p_order_id: order.id,
        p_provider_order_id: order.provider_order_id,
        p_provider_payment_id: captured.id,
        p_amount_paise: order.amount_paise,
        p_currency: order.currency,
        p_event_id: `reconcile:${captured.id}`,
        p_event_type: 'checkout.reconcile',
        p_raw_payload: { payment_id: captured.id, status: captured.status },
      });

      if (rpcErr || !rpcRes || rpcRes.ok !== true) {
        console.error('[api/checkout/reconcile] rpc failure', {
          orderId: order.id,
          rpcErr: rpcErr?.message,
          rpcRes,
        });
        return jsonNoStore(
          { ok: false, code: 'RECONCILE_FAILED', message: 'Unable to reconcile captured payment.' },
          500,
        );
      }

      return jsonNoStore(
        {
          ok: true,
          orderId: order.id,
          status: rpcRes.status || 'paid',
          entitlementActive: (rpcRes.status || 'paid') === 'paid',
        },
        200,
      );
    }

    const failedPayment = items.find((p) => p.status === 'failed');
    if (failedPayment && !items.some((p) => p.status === 'authorized' || p.status === 'created')) {
      await admin
        .from('orders')
        .update({
          status: 'failed',
          provider_payment_id: failedPayment.id,
          failure_reason:
            failedPayment.error_description || failedPayment.error_reason || 'Payment failed at gateway',
        })
        .eq('id', order.id)
        .eq('status', 'pending');

      return jsonNoStore(
        {
          ok: true,
          orderId: order.id,
          status: 'failed',
          entitlementActive: false,
        },
        200,
      );
    }

    return jsonNoStore(
      {
        ok: true,
        orderId: order.id,
        status: 'pending',
        entitlementActive: false,
      },
      200,
    );
  } catch (err) {
    console.error('[api/checkout/reconcile] gateway error', {
      orderId: order.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return jsonNoStore(
      { ok: false, code: 'RECONCILE_GATEWAY_ERROR', message: 'Unable to reach Razorpay right now.' },
      502,
    );
  }
}
