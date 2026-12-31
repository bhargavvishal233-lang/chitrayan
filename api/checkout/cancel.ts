import {
  enforceRateLimit,
  getSupabaseAdmin,
  hasSupabaseServerConfig,
  jsonNoStore,
  readJsonBody,
  requireAuthUser,
  UUID_PATTERN,
} from '../_lib/supabaseAdmin.js';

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
    console.error('[api/checkout/cancel] supabase init error', err);
    return jsonNoStore(
      { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend is not configured yet.' },
      503,
    );
  }

  const auth = await requireAuthUser(request, admin);
  if ('response' in auth) return auth.response;
  const { user } = auth.ctx;

  const limited = await enforceRateLimit(admin, `cancel:u:${user.id}`, 20, 60);
  if (limited) return limited;

  const bodyRes = await readJsonBody(request, 4096);
  if ('response' in bodyRes) return bodyRes.response;
  const body = bodyRes.data;

  const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
  const rawReason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 140) : '';
  const reason = rawReason || 'Checkout dismissed by reader';

  if (!UUID_PATTERN.test(orderId)) {
    return jsonNoStore(
      { ok: false, code: 'INVALID_ORDER_ID', message: 'Invalid order reference.' },
      400,
    );
  }

  const { data: order, error: orderErr } = await admin
    .from('orders')
    .select('id, user_id, status')
    .eq('id', orderId)
    .maybeSingle();

  if (orderErr) {
    console.error('[api/checkout/cancel] order lookup error', { orderId, message: orderErr.message });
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
    return jsonNoStore(
      { ok: false, code: 'FORBIDDEN', message: 'This order does not belong to your account.' },
      403,
    );
  }

  if (order.status !== 'pending') {
    return jsonNoStore(
      {
        ok: order.status === 'cancelled',
        orderId: order.id,
        status: order.status,
        message: 'Only pending orders can be cancelled.',
      },
      order.status === 'cancelled' ? 200 : 409,
    );
  }

  const { error: updErr } = await admin
    .from('orders')
    .update({ status: 'cancelled', failure_reason: reason })
    .eq('id', order.id)
    .eq('status', 'pending');

  if (updErr) {
    console.error('[api/checkout/cancel] update failed', { orderId, message: updErr.message });
    return jsonNoStore(
      { ok: false, code: 'CANCEL_FAILED', message: 'Unable to cancel order.' },
      500,
    );
  }

  return jsonNoStore(
    {
      ok: true,
      orderId: order.id,
      status: 'cancelled',
    },
    200,
  );
}
