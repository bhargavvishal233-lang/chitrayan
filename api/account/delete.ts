import {
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  jsonNoStore,
  requireAuthUser,
  writeAuditLog,
} from '../_lib/firebaseAdmin.js';

const MAX_REAUTH_AGE_SECONDS = 900;

export async function POST(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore(
      { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Firebase backend not configured.' },
      503,
    );
  }

  let admin;
  try {
    admin = getFirebaseAdmin();
  } catch (err) {
    console.error('[api/account/delete] firebase init error', err);
    return jsonNoStore(
      { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Firebase backend not configured.' },
      503,
    );
  }

  const authRes = await requireAuthUser(request, admin);
  if ('response' in authRes) return authRes.response;

  const { ctx } = authRes;
  const limited = await enforceRateLimit(admin.db, `acct-del:${ctx.uid}`, 5, 300);
  if (limited) return limited;

  const nowSec = Math.floor(Date.now() / 1000);
  if (!ctx.token.auth_time || nowSec - ctx.token.auth_time > MAX_REAUTH_AGE_SECONDS) {
    return jsonNoStore(
      {
        ok: false,
        code: 'RECENT_AUTH_REQUIRED',
        message: 'For your security, sign out and sign in again before deleting your account.',
      },
      401,
    );
  }

  const { db, auth } = admin;
  const userRef = db.collection('users').doc(ctx.uid);

  const subcollections = ['wishlist', 'readingProgress', 'bookmarks', 'entitlements'];
  for (const sub of subcollections) {
    const snap = await userRef.collection(sub).get();
    if (!snap.empty) {
      const batch = db.batch();
      for (const docSnap of snap.docs) {
        batch.delete(docSnap.ref);
      }
      await batch.commit();
    }
  }

  // Retain financial ledger integrity while anonymizing user reference on past orders.
  const orderSnap = await db.collection('orders').where('uid', '==', ctx.uid).get();
  if (!orderSnap.empty) {
    const batch = db.batch();
    const nowIso = new Date().toISOString();
    for (const docSnap of orderSnap.docs) {
      batch.update(docSnap.ref, {
        uid: `deleted:${ctx.uid.slice(0, 8)}`,
        accountDeletedAt: nowIso,
        updatedAt: nowIso,
      });
    }
    await batch.commit();
  }

  await userRef.delete();

  await writeAuditLog(db, {
    actorUid: ctx.uid,
    action: 'account.deleted',
    targetCollection: 'users',
    targetId: ctx.uid,
    details: { subcollectionsCleared: subcollections },
  });

  try {
    await auth.deleteUser(ctx.uid);
  } catch (err) {
    console.error('[api/account/delete] failed deleting auth user record', {
      uid: ctx.uid,
      error: err instanceof Error ? err.message : String(err),
    });
    return jsonNoStore(
      {
        ok: false,
        code: 'AUTH_DELETE_FAILED',
        message: 'Profile data cleared, but auth user deletion failed cleanly. Contact support.',
      },
      500,
    );
  }

  return jsonNoStore({ ok: true, deletedUid: ctx.uid }, 200);
}
