import {
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  ID_PATTERN,
  jsonNoStore,
  readJsonBody,
  requireAdminUser,
  writeAuditLog,
} from '../_lib/firebaseAdmin.js';

export async function PATCH(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }

  let admin;
  try {
    admin = getFirebaseAdmin();
  } catch (err) {
    console.error('[api/admin/users] firebase init error', err);
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }

  const authRes = await requireAdminUser(request, admin);
  if ('response' in authRes) return authRes.response;

  const { uid: actorUid } = authRes.ctx;
  const limited = await enforceRateLimit(admin.db, `admin:users:${actorUid}`, 30, 60);
  if (limited) return limited;

  const bodyRes = await readJsonBody(request, 8192);
  if ('response' in bodyRes) return bodyRes.response;
  const body = bodyRes.data;

  const targetUid = typeof body.targetUid === 'string' ? body.targetUid.trim() : '';
  if (!ID_PATTERN.test(targetUid)) {
    return jsonNoStore({ ok: false, code: 'INVALID_UID', message: 'Invalid target user ID.' }, 400);
  }

  const updates: Record<string, unknown> = { updatedAt: new Date().toISOString() };

  if (body.role === 'reader' || body.role === 'admin') {
    if (targetUid === actorUid && body.role !== 'admin') {
      return jsonNoStore(
        { ok: false, code: 'SELF_DEMOTION_FORBIDDEN', message: 'Admins cannot remove their own admin role.' },
        409,
      );
    }
    updates.role = body.role;
  }

  if (typeof body.disabled === 'boolean') {
    if (targetUid === actorUid && body.disabled) {
      return jsonNoStore(
        { ok: false, code: 'SELF_DISABLE_FORBIDDEN', message: 'Admins cannot disable their own account.' },
        409,
      );
    }
    updates.disabled = body.disabled;
  }

  const userRef = admin.db.collection('users').doc(targetUid);
  const snap = await userRef.get();
  if (!snap.exists) {
    return jsonNoStore({ ok: false, code: 'USER_NOT_FOUND', message: 'User profile not found.' }, 404);
  }

  await userRef.update(updates);

  if (typeof body.disabled === 'boolean') {
    await admin.auth.updateUser(targetUid, { disabled: body.disabled }).catch((err) => {
      console.error('[api/admin/users] failed syncing auth disabled state', err);
    });
  }

  await writeAuditLog(admin.db, {
    actorUid,
    action: 'admin.user.update',
    targetCollection: 'users',
    targetId: targetUid,
    details: updates,
  });

  return jsonNoStore({ ok: true, targetUid, ...updates }, 200);
}
