import {
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  jsonNoStore,
  parseAppRole,
  requireAuthUser,
} from '../_lib/firebaseAdmin.js';

export async function POST(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore(
      { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Firebase Admin is not configured yet.' },
      503,
    );
  }

  let admin;
  try {
    admin = getFirebaseAdmin();
  } catch (err) {
    console.error('[api/auth/session] firebase init error', err);
    return jsonNoStore(
      { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Firebase Admin is not configured yet.' },
      503,
    );
  }

  const authRes = await requireAuthUser(request, admin);
  if ('response' in authRes) return authRes.response;

  const { ctx } = authRes;
  const limited = await enforceRateLimit(admin.db, `session:${ctx.uid}`, 40, 60);
  if (limited) return limited;

  const userRef = admin.db.collection('users').doc(ctx.uid);
  const nowIso = new Date().toISOString();
  const todayKey = nowIso.slice(0, 10);

  let role = ctx.role;
  let isNewUser = false;
  await admin.db.runTransaction(async (tx) => {
    const snap = await tx.get(userRef);
    const existing = snap.data();
    role = parseAppRole(existing?.role);
    isNewUser = !snap.exists;

    const prevDay = typeof existing?.lastActiveDay === 'string' ? existing.lastActiveDay : '';
    const prevDaysCount = Number(existing?.activeDaysCount || (snap.exists ? 1 : 0));
    const activeDaysCount =
      !snap.exists ? 1 : prevDay === todayKey ? prevDaysCount : prevDaysCount + 1;

    const baseProfile = {
      uid: ctx.uid,
      email: ctx.email ?? '',
      displayName: ctx.displayName,
      photoURL:
        typeof ctx.token.picture === 'string'
          ? ctx.token.picture
          : existing?.photoURL ?? null,
      emailVerified: ctx.emailVerified,
      role,
      disabled: Boolean(existing?.disabled),
      lastActiveDay: todayKey,
      activeDaysCount,
      lastLoginAt: nowIso,
      updatedAt: nowIso,
    };
    if (!snap.exists) {
      tx.set(userRef, {
        ...baseProfile,
        createdAt: nowIso,
      });
    } else {
      tx.update(userRef, baseProfile);
    }
  });

  const libSnap = await userRef.collection('library').get().catch(() => null);
  const librarySlugs = libSnap
    ? libSnap.docs.map((d) => String(d.data()?.bookSlug || d.id))
    : [];

  return jsonNoStore(
    {
      ok: true,
      isNewUser,
      librarySlugs,
      user: {
        uid: ctx.uid,
        email: ctx.email,
        emailVerified: ctx.emailVerified,
        displayName: ctx.displayName,
        role,
      },
    },
    200,
  );
}
