import {
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  ID_PATTERN,
  jsonNoStore,
  readJsonBody,
  requireAuthUser,
} from '../_lib/firebaseAdmin.js';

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
    console.error('[api/checkout/cancel] firebase init error', err);
    return jsonNoStore(
      { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Firebase backend is not configured.' },
      503,
    );
  }

  const authRes = await requireAuthUser(request, admin);
  if ('response' in authRes) return authRes.response;
  const { uid } = authRes.ctx;

  const limited = await enforceRateLimit(admin.db, `cancel:u:${uid}`, 20, 60);
  if (limited) return limited;

  const bodyRes = await readJsonBody(request, 4096);
  if ('response' in bodyRes) return bodyRes.response;
  const body = bodyRes.data;

  const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
  const rawReason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 140) : '';
  const reason = rawReason || 'Checkout dismissed by reader';

  if (!ID_PATTERN.test(orderId)) {
    return jsonNoStore(
      { ok: false, code: 'INVALID_ORDER_ID', message: 'Invalid order reference.' },
      400,
    );
  }

  const orderRef = admin.db.collection('orders').doc(orderId);
  const result = await admin.db.runTransaction(async (tx) => {
    const snap = await tx.get(orderRef);
    if (!snap.exists) {
      return { statusCode: 404, payload: { ok: false, code: 'ORDER_NOT_FOUND', message: 'Order not found.' } };
    }
    const order = snap.data()!;
    if (order.uid !== uid) {
      return {
        statusCode: 403,
        payload: { ok: false, code: 'FORBIDDEN', message: 'Order does not belong to your account.' },
      };
    }
    if (order.status !== 'pending') {
      return {
        statusCode: order.status === 'cancelled' ? 200 : 409,
        payload: {
          ok: order.status === 'cancelled',
          orderId,
          status: String(order.status),
          message: 'Only pending orders can be cancelled.',
        },
      };
    }
    tx.update(orderRef, {
      status: 'cancelled',
      failureReason: reason,
      updatedAt: new Date().toISOString(),
    });
    return {
      statusCode: 200,
      payload: { ok: true, orderId, status: 'cancelled' },
    };
  });

  return jsonNoStore(result.payload, result.statusCode);
}
