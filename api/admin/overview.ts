import {
  enforceRateLimit,
  getSupabaseAdmin,
  hasSupabaseServerConfig,
  jsonNoStore,
  requireAuthUser,
} from '../_lib/supabaseAdmin.js';

export async function GET(request: Request): Promise<Response> {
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
    console.error('[api/admin/overview] supabase init error', err);
    return jsonNoStore(
      { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend is not configured yet.' },
      503,
    );
  }

  const auth = await requireAuthUser(request, admin);
  if ('response' in auth) return auth.response;

  const { user, role } = auth.ctx;
  if (role !== 'admin') {
    console.error('[api/admin/overview] non-admin access denied', { userId: user.id, role });
    return jsonNoStore(
      { ok: false, code: 'FORBIDDEN', message: 'Admin privileges required.' },
      403,
    );
  }

  const limited = await enforceRateLimit(admin, `admin:overview:${user.id}`, 30, 60);
  if (limited) return limited;

  const [booksCount, paidOrdersCount, activeEntitlementsCount, recentEvents] = await Promise.all([
    admin.from('books').select('id', { count: 'exact', head: true }),
    admin.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'paid'),
    admin.from('entitlements').select('id', { count: 'exact', head: true }).eq('status', 'active'),
    admin
      .from('payment_events')
      .select('id, event_type, status, amount_paise, currency, created_at')
      .order('created_at', { ascending: false })
      .limit(10),
  ]);

  return jsonNoStore(
    {
      ok: true,
      stats: {
        booksCount: booksCount.count ?? 0,
        paidOrdersCount: paidOrdersCount.count ?? 0,
        activeEntitlementsCount: activeEntitlementsCount.count ?? 0,
      },
      recentEvents: recentEvents.data ?? [],
    },
    200,
  );
}
