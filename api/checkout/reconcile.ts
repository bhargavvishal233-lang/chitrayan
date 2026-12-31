import {
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  ID_PATTERN,
  jsonNoStore,
  readJsonBody,
  requireAuthUser,
} from '../_lib/firebaseAdmin.js';
import { getRazorpayClient, isRazorpayConfigured } from '../_lib/razorpayClient.js';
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
    console.error('[api/checkout/reconcile] firebase init error', err);
    return jsonNoStore(
      { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Firebase backend is not configured.' },
      503,
    );
  }

  const authRes = await requireAuthUser(request, admin);
  if ('response' in authRes) return authRes.response;
  const { uid, role } = authRes.ctx;

  const limited = await enforceRateLimit(admin.db, `reconcile:u:${uid}`, 20, 60);
  if (limited) return limited;

  const bodyRes = await readJsonBody(request, 4096);
  if ('response' in bodyRes) return bodyRes.response;
  const orderId = typeof bodyRes.data.orderId === 'string' ? bodyRes.data.orderId.trim() : '';

  if (!ID_PATTERN.test(orderId)) {
    return jsonNoStore(
      { ok: false, code: 'INVALID_ORDER_ID', message: 'Invalid order reference.' },
      400,
    );
  }

  const orderSnap = await admin.db.collection('orders').doc(orderId).get();
  if (!orderSnap.exists) {
    return jsonNoStore({ ok: false, code: 'ORDER_NOT_FOUND', message: 'Order not found.' }, 404);
  }

  const order = orderSnap.data()!;
  if (order.uid !== uid && role !== 'admin') {
    return jsonNoStore(
      { ok: false, code: 'FORBIDDEN', message: 'Order does not belong to your account.' },
      403,
    );
  }

  if (order.status !== 'pending') {
    return jsonNoStore(
      {
        ok: true,
        orderId: orderSnap.id,
        status: String(order.status),
        entitlementActive: order.status === 'paid',
      },
      200,
    );
  }

  if (!order.providerOrderId || !isRazorpayConfigured()) {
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
    const paymentsResp = await razorpay.orders.fetchPayments(String(order.providerOrderId));
    const items = Array.isArray(paymentsResp?.items) ? paymentsResp.items : [];

    const captured = items.find(
      (p) =>
        p.status === 'captured' &&
        Number(p.amount) === Number(order.amountPaise) &&
        String(p.currency || '').toUpperCase() === String(order.currency),
    );

    if (captured) {
      const txRes = await recordVerifiedPaymentTransaction({
        db: admin.db,
        orderId: orderSnap.id,
        providerOrderId: String(order.providerOrderId),
        providerPaymentId: captured.id,
        amountPaise: Number(order.amountPaise),
        currency: String(order.currency),
        eventId: `reconcile_${captured.id}`,
        eventType: 'checkout.reconcile',
        rawPayload: { payment_id: captured.id, status: captured.status },
      });

      if (!txRes.ok) {
        return jsonNoStore(
          { ok: false, code: 'RECONCILE_FAILED', message: 'Unable to reconcile captured payment.' },
          500,
        );
      }

      return jsonNoStore(
        {
          ok: true,
          orderId: orderSnap.id,
          status: txRes.status || 'paid',
          entitlementActive: (txRes.status || 'paid') === 'paid',
        },
        200,
      );
    }

    const failedPayment = items.find((p) => p.status === 'failed');
    if (failedPayment && !items.some((p) => p.status === 'authorized' || p.status === 'created')) {
      await orderSnap.ref.update({
        status: 'failed',
        providerPaymentId: failedPayment.id,
        failureReason:
          failedPayment.error_description || failedPayment.error_reason || 'Payment failed at gateway',
        updatedAt: new Date().toISOString(),
      });

      return jsonNoStore(
        { ok: true, orderId: orderSnap.id, status: 'failed', entitlementActive: false },
        200,
      );
    }

    return jsonNoStore(
      { ok: true, orderId: orderSnap.id, status: 'pending', entitlementActive: false },
      200,
    );
  } catch (err) {
    console.error('[api/checkout/reconcile] gateway error', {
      orderId: orderSnap.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return jsonNoStore(
      { ok: false, code: 'RECONCILE_GATEWAY_ERROR', message: 'Unable to reach Razorpay right now.' },
      502,
    );
  }
}
