import {
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  jsonNoStore,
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

  let role = ctx.role;
  await admin.db.runTransaction(async (tx) => {
    const snap = await tx.get(userRef);
    const existing = snap.data();
    role = existing?.role === 'admin' ? 'admin' : 'reader';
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

  return jsonNoStore(
    {
      ok: true,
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
