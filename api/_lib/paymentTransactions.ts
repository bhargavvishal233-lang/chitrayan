import type { Firestore } from 'firebase-admin/firestore';
import { writeAuditLog } from './firebaseAdmin.js';

export interface VerifiedPaymentInput {
  db: Firestore;
  orderId?: string | null;
  providerOrderId?: string | null;
  providerPaymentId?: string | null;
  amountPaise: number;
  currency: string;
  eventId: string;
  eventType: string;
  rawPayload: Record<string, unknown>;
}

export async function recordVerifiedPaymentTransaction(
  input: VerifiedPaymentInput,
): Promise<{
  ok: boolean;
  reason?: string;
  orderId?: string;
  uid?: string;
  bookId?: string;
  status?: string;
  duplicateEvent?: boolean;
}> {
  const { db } = input;
  const nowIso = new Date().toISOString();

  return db.runTransaction(async (tx) => {
    const eventRef = db.collection('paymentEvents').doc(input.eventId);
    const eventSnap = await tx.get(eventRef);

    let orderSnap = input.orderId
      ? await tx.get(db.collection('orders').doc(input.orderId))
      : null;

    if ((!orderSnap || !orderSnap.exists) && input.providerOrderId) {
      const q = await tx.get(
        db
          .collection('orders')
          .where('providerOrderId', '==', input.providerOrderId)
          .limit(1),
      );
      if (!q.empty) {
        orderSnap = q.docs[0];
      }
    }

    if (!orderSnap || !orderSnap.exists) {
      return { ok: false, reason: 'order_not_found' };
    }

    const order = orderSnap.data()!;
    if (
      Number(order.amountPaise) !== Number(input.amountPaise) ||
      String(order.currency) !== String(input.currency)
    ) {
      return { ok: false, reason: 'amount_or_currency_mismatch' };
    }

    const duplicateEvent = eventSnap.exists;
    if (!duplicateEvent) {
      tx.set(eventRef, {
        id: input.eventId,
        orderId: orderSnap.id,
        provider: 'razorpay',
        eventId: input.eventId,
        eventType: input.eventType,
        providerOrderId: input.providerOrderId ?? order.providerOrderId ?? null,
        providerPaymentId: input.providerPaymentId ?? order.providerPaymentId ?? null,
        amountPaise: input.amountPaise,
        currency: input.currency,
        status: 'captured',
        rawPayload: input.rawPayload,
        processedAt: nowIso,
        createdAt: nowIso,
      });
    }

    if (
      (order.status === 'refunded' || order.status === 'disputed') &&
      input.eventType !== 'payment.dispute.won'
    ) {
      return {
        ok: true,
        orderId: orderSnap.id,
        uid: String(order.uid),
        bookId: String(order.bookId),
        status: String(order.status),
        duplicateEvent,
      };
    }

    tx.update(orderSnap.ref, {
      status: 'paid',
      providerPaymentId: order.providerPaymentId || input.providerPaymentId || null,
      paidAt: order.paidAt || nowIso,
      failureReason: null,
      updatedAt: nowIso,
    });

    const entitlementRef = db
      .collection('users')
      .doc(String(order.uid))
      .collection('entitlements')
      .doc(String(order.bookId));

    tx.set(entitlementRef, {
      bookId: String(order.bookId),
      bookSlug: String(order.bookSlug || order.bookId),
      orderId: orderSnap.id,
      status: 'active',
      grantedAt: nowIso,
      revokedAt: null,
      revokeReason: null,
    });

    return {
      ok: true,
      orderId: orderSnap.id,
      uid: String(order.uid),
      bookId: String(order.bookId),
      status: 'paid',
      duplicateEvent,
    };
  });
}

export async function revokeOrderEntitlementTransaction(params: {
  db: Firestore;
  providerOrderId?: string | null;
  providerPaymentId?: string | null;
  nextStatus: 'refunded' | 'disputed';
  reason: string;
  eventId: string;
  eventType: string;
  rawPayload: Record<string, unknown>;
}): Promise<{
  ok: boolean;
  reason?: string;
  orderId?: string;
  status?: string;
  duplicateEvent?: boolean;
}> {
  const { db } = params;
  const nowIso = new Date().toISOString();

  const res = await db.runTransaction(async (tx) => {
    const eventRef = db.collection('paymentEvents').doc(params.eventId);
    const eventSnap = await tx.get(eventRef);

    let orderSnap = null;
    if (params.providerPaymentId) {
      const qPay = await tx.get(
        db
          .collection('orders')
          .where('providerPaymentId', '==', params.providerPaymentId)
          .limit(1),
      );
      if (!qPay.empty) orderSnap = qPay.docs[0];
    }

    if ((!orderSnap || !orderSnap.exists) && params.providerOrderId) {
      const qOrd = await tx.get(
        db
          .collection('orders')
          .where('providerOrderId', '==', params.providerOrderId)
          .limit(1),
      );
      if (!qOrd.empty) orderSnap = qOrd.docs[0];
    }

    if (!orderSnap || !orderSnap.exists) {
      return { ok: false, reason: 'order_not_found' };
    }

    const order = orderSnap.data()!;
    const duplicateEvent = eventSnap.exists;
    if (!duplicateEvent) {
      tx.set(eventRef, {
        id: params.eventId,
        orderId: orderSnap.id,
        provider: 'razorpay',
        eventId: params.eventId,
        eventType: params.eventType,
        providerOrderId: params.providerOrderId ?? order.providerOrderId ?? null,
        providerPaymentId: params.providerPaymentId ?? order.providerPaymentId ?? null,
        amountPaise: order.amountPaise ?? null,
        currency: order.currency ?? 'INR',
        status: params.nextStatus,
        rawPayload: params.rawPayload,
        processedAt: nowIso,
        createdAt: nowIso,
      });
    }

    tx.update(orderSnap.ref, {
      status: params.nextStatus,
      refundedAt: params.nextStatus === 'refunded' ? order.refundedAt || nowIso : order.refundedAt ?? null,
      failureReason: params.reason,
      updatedAt: nowIso,
    });

    const entitlementRef = db
      .collection('users')
      .doc(String(order.uid))
      .collection('entitlements')
      .doc(String(order.bookId));
    const entSnap = await tx.get(entitlementRef);

    if (entSnap.exists && entSnap.data()?.orderId === orderSnap.id) {
      tx.update(entitlementRef, {
        status: 'revoked',
        revokedAt: nowIso,
        revokeReason: params.reason,
      });
    }

    return {
      ok: true,
      orderId: orderSnap.id,
      uid: String(order.uid),
      bookId: String(order.bookId),
      status: params.nextStatus,
      duplicateEvent,
    };
  });

  if (res.ok && !res.duplicateEvent && res.orderId) {
    await writeAuditLog(db, {
      actorUid: 'system:webhook',
      action: `entitlement.${params.nextStatus}`,
      targetCollection: 'orders',
      targetId: res.orderId,
      details: { eventType: params.eventType, reason: params.reason },
    });
  }

  return res;
}
