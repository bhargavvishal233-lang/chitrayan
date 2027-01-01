import crypto from 'node:crypto';
import {
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  jsonNoStore,
  readJsonBody,
  requireOwner,
  requirePermission,
  sanitizePlainText,
  writeAuditLog,
} from '../firebaseAdmin.js';
import {
  recordVerifiedPaymentTransaction,
  revokeOrderEntitlementTransaction,
} from '../paymentTransactions.js';
import { getRazorpayClient, isRazorpayConfigured } from '../razorpayClient.js';

export async function GET(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }
  const admin = getFirebaseAdmin();
  const authRes = await requirePermission(request, admin, 'orders:read');
  if ('response' in authRes) return authRes.response;

  const { uid } = authRes.ctx;
  const limited = await enforceRateLimit(admin.db, `admin:orders:read:${uid}`, 45, 60);
  if (limited) return limited;

  const reqUrl = new URL(request.url, 'http://localhost');
  const orderId = (reqUrl.searchParams.get('orderId') || '').trim();
  const statusFilter = (reqUrl.searchParams.get('status') || 'all').trim().toLowerCase();
  const qText = (reqUrl.searchParams.get('q') || '').trim().toLowerCase();

  if (orderId) {
    const [orderSnap, eventsSnap] = await Promise.all([
      admin.db.collection('orders').doc(orderId).get(),
      admin.db.collection('paymentEvents').where('orderId', '==', orderId).limit(50).get(),
    ]);
    if (!orderSnap.exists || !orderSnap.data()) {
      return jsonNoStore({ ok: false, code: 'ORDER_NOT_FOUND', message: 'Order not found.' }, 404);
    }
    const orderData = { id: orderSnap.id, ...orderSnap.data() } as Record<string, unknown>;
    const customerUid = String(orderData.uid || '');
    const customerSnap = customerUid ? await admin.db.collection('users').doc(customerUid).get() : null;
    return jsonNoStore(
      {
        ok: true,
        order: orderData,
        customer: customerSnap?.exists
          ? {
              uid: customerUid,
              displayName: customerSnap.data()?.displayName || 'Reader',
              email: customerSnap.data()?.email || '',
            }
          : null,
        events: eventsSnap.docs
          .map((d) => ({ id: d.id, ...d.data() }) as Record<string, unknown>)
          .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))),
      },
      200,
    );
  }

  const [ordersSnap, usersSnap] = await Promise.all([
    admin.db.collection('orders').orderBy('createdAt', 'desc').limit(250).get(),
    admin.db.collection('users').limit(250).get(),
  ]);

  const userMap = new Map(
    usersSnap.docs.map((d) => [
      d.id,
      {
        displayName: String(d.data().displayName || 'Reader'),
        email: String(d.data().email || ''),
      },
    ]),
  );

  const orders = ordersSnap.docs
    .map((d) => {
      const o = d.data() as Record<string, unknown>;
      const u = String(o.uid || '');
      const cust = userMap.get(u);
      return {
        id: d.id,
        ...o,
        customerName: cust?.displayName || 'Reader',
        customerEmail: cust?.email || '',
      };
    })
    .filter((o) => {
      const rec = o as Record<string, unknown>;
      if (statusFilter !== 'all' && String(rec.status || '') !== statusFilter) return false;
      if (qText) {
        const hay = `${rec.id} ${rec.uid} ${rec.bookTitle} ${rec.bookSlug} ${rec.providerOrderId || ''} ${rec.providerPaymentId || ''} ${rec.customerName} ${rec.customerEmail}`.toLowerCase();
        if (!hay.includes(qText)) return false;
      }
      return true;
    });

  return jsonNoStore({ ok: true, orders }, 200);
}

export async function POST(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }
  const bodyRes = await readJsonBody(request, 4096);
  if ('response' in bodyRes) return bodyRes.response;
  const body = bodyRes.data;

  const action = typeof body.action === 'string' ? body.action.trim() : '';

  const admin = getFirebaseAdmin();
  const authRes =
    action === 'refund'
      ? await requireOwner(request, admin, { requireRecentAuth: true, maxAuthAgeSeconds: 900 })
      : await requirePermission(request, admin, 'orders:reconcile');
  if ('response' in authRes) return authRes.response;

  const { uid: actorUid, role: actorRole } = authRes.ctx;
  const limited = await enforceRateLimit(admin.db, `admin:orders:act:${actorUid}`, 25, 60);
  if (limited) return limited;

  const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
  if (!orderId) {
    return jsonNoStore({ ok: false, code: 'INVALID_ORDER_ID', message: 'Order ID required.' }, 400);
  }

  const orderRef = admin.db.collection('orders').doc(orderId);
  const orderSnap = await orderRef.get();
  if (!orderSnap.exists || !orderSnap.data()) {
    return jsonNoStore({ ok: false, code: 'ORDER_NOT_FOUND', message: 'Order not found.' }, 404);
  }

  if (!isRazorpayConfigured()) {
    return jsonNoStore(
      {
        ok: false,
        code: 'PAYMENT_NOT_CONFIGURED',
        message:
          'Razorpay credentials are not configured yet. Live reconciliation and gateway refunds remain disabled to prevent arbitrary status overrides.',
      },
      503,
    );
  }

  const order = orderSnap.data()!;
  const { client: razorpay } = getRazorpayClient();

  if (action === 'reconcile') {
    const providerOrderId = typeof order.providerOrderId === 'string' ? order.providerOrderId : '';
    if (!providerOrderId) {
      return jsonNoStore({ ok: false, code: 'NO_GATEWAY_ORDER', message: 'Order has no Razorpay reference.' }, 409);
    }

    const rzpPayments = await razorpay.orders.fetchPayments(providerOrderId);
    const items = rzpPayments.items || [];
    const captured = items.find((p) => p.status === 'captured');

    if (captured) {
      await recordVerifiedPaymentTransaction({
        db: admin.db,
        orderId,
        providerOrderId,
        providerPaymentId: captured.id,
        amountPaise: Number(order.amountPaise || 0),
        currency: String(order.currency || 'INR'),
        eventId: `admin-reconcile-${captured.id}`,
        eventType: 'payment.captured',
        rawPayload: { method: captured.method ?? null, actorUid },
      });
      await writeAuditLog(admin.db, {
        actorUid,
        actorRole,
        action: 'admin.order.reconcile_captured',
        targetCollection: 'orders',
        targetId: orderId,
        previousValues: { status: String(order.status || 'pending') },
        updatedValues: { status: 'paid', providerPaymentId: captured.id },
        result: 'success',
        details: { providerPaymentId: captured.id },
      });
      return jsonNoStore({ ok: true, orderId, status: 'paid' }, 200);
    }

    const failed = items.find((p) => p.status === 'failed');
    if (failed) {
      await orderRef.update({
        status: 'failed',
        failureReason: failed.error_description || 'Gateway failed',
        updatedAt: new Date().toISOString(),
      });
      return jsonNoStore({ ok: true, orderId, status: 'failed' }, 200);
    }

    return jsonNoStore({ ok: true, orderId, status: String(order.status || 'pending') }, 200);
  }

  if (action === 'refund') {
    if (order.status !== 'paid' || typeof order.providerPaymentId !== 'string') {
      return jsonNoStore(
        { ok: false, code: 'REFUND_NOT_ELIGIBLE', message: 'Only captured paid orders can be refunded.' },
        409,
      );
    }

    const reason = sanitizePlainText(body.reason, 200) || 'Admin verified refund';
    const refundClient = razorpay.payments as unknown as {
      refund: (id: string, opts: Record<string, unknown>) => Promise<{ id?: string }>;
    };
    const refund = await refundClient.refund(order.providerPaymentId, {
      amount: Number(order.amountPaise || 0),
      notes: { orderId, refundedByUid: actorUid, reason },
    });

    await revokeOrderEntitlementTransaction({
      db: admin.db,
      providerOrderId: typeof order.providerOrderId === 'string' ? order.providerOrderId : null,
      providerPaymentId: order.providerPaymentId,
      nextStatus: 'refunded',
      reason,
      eventId: refund.id || `admin-refund-${crypto.randomUUID()}`,
      eventType: 'refund.processed',
      rawPayload: { refundId: refund.id ?? null, actorUid, reason },
    });

    await writeAuditLog(admin.db, {
      actorUid,
      actorRole,
      action: 'admin.order.refund',
      targetCollection: 'orders',
      targetId: orderId,
      previousValues: { status: String(order.status || 'paid'), amountPaise: Number(order.amountPaise || 0) },
      updatedValues: { status: 'refunded', refundId: refund.id ?? null },
      result: 'success',
      details: { refundId: refund.id ?? null, reason },
    });

    return jsonNoStore({ ok: true, orderId, status: 'refunded', refundId: refund.id }, 200);
  }

  return jsonNoStore({ ok: false, code: 'UNKNOWN_ORDER_ACTION', message: 'Unsupported order action.' }, 400);
}
