import {
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  ID_PATTERN,
  isOwnerRole,
  isStaffRole,
  jsonNoStore,
  parseAppRole,
  readJsonBody,
  requirePermission,
  writeAuditLog,
} from '../firebaseAdmin.js';

export async function GET(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }
  const admin = getFirebaseAdmin();
  const authRes = await requirePermission(request, admin, 'users:read');
  if ('response' in authRes) return authRes.response;

  const { uid } = authRes.ctx;
  const limited = await enforceRateLimit(admin.db, `admin:users:read:${uid}`, 45, 60);
  if (limited) return limited;

  const reqUrl = new URL(request.url, 'http://localhost');
  const targetUid = (reqUrl.searchParams.get('uid') || '').trim();
  const { db, auth } = admin;

  if (targetUid) {
    if (!ID_PATTERN.test(targetUid)) {
      return jsonNoStore({ ok: false, code: 'INVALID_UID', message: 'Invalid user UID.' }, 400);
    }
    const [uSnap, entSnap, ordSnap, progSnap, markSnap, wishSnap, authRec] = await Promise.all([
      db.collection('users').doc(targetUid).get(),
      db.collection('users').doc(targetUid).collection('entitlements').get(),
      db.collection('orders').where('uid', '==', targetUid).orderBy('createdAt', 'desc').limit(50).get(),
      db.collection('users').doc(targetUid).collection('readingProgress').get(),
      db.collection('users').doc(targetUid).collection('bookmarks').get(),
      db.collection('users').doc(targetUid).collection('wishlist').get(),
      auth.getUser(targetUid).catch(() => null),
    ]);

    if (!uSnap.exists) {
      return jsonNoStore({ ok: false, code: 'USER_NOT_FOUND', message: 'User profile not found.' }, 404);
    }

    return jsonNoStore(
      {
        ok: true,
        user: {
          id: uSnap.id,
          ...uSnap.data(),
          lastSignInAt: authRec?.metadata?.lastSignInTime || uSnap.data()?.lastLoginAt || null,
          registeredAt: authRec?.metadata?.creationTime || uSnap.data()?.createdAt || null,
        },
        entitlements: entSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        orders: ordSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        readingProgress: progSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        bookmarksCount: markSnap.size,
        wishlistCount: wishSnap.size,
      },
      200,
    );
  }

  const qText = (reqUrl.searchParams.get('q') || '').trim().toLowerCase();
  const roleFilter = (reqUrl.searchParams.get('role') || 'all').trim().toLowerCase();
  const statusFilter = (reqUrl.searchParams.get('status') || 'all').trim().toLowerCase();
  const limitNum = Math.min(200, Math.max(10, Number(reqUrl.searchParams.get('limit') || 100)));

  const [usersSnap, ordersSnap, progSnap, entGroupSnap] = await Promise.all([
    db.collection('users').limit(limitNum).get(),
    db.collection('orders').orderBy('createdAt', 'desc').limit(250).get(),
    db.collectionGroup('readingProgress').get(),
    db.collectionGroup('entitlements').get(),
  ]);

  const paidBooksByUid = new Map<string, Set<string>>();
  for (const eDoc of entGroupSnap.docs) {
    const d = eDoc.data();
    const u = eDoc.ref?.parent?.parent?.id;
    if (!u || d.status !== 'active' || d.revokedAt) continue;
    const set = paidBooksByUid.get(u) ?? new Set<string>();
    set.add(String(d.bookSlug || d.bookId || eDoc.id));
    paidBooksByUid.set(u, set);
  }

  const orderCountByUid = new Map<string, number>();
  for (const oDoc of ordersSnap.docs) {
    const u = String(oDoc.data().uid || '');
    if (u) orderCountByUid.set(u, (orderCountByUid.get(u) ?? 0) + 1);
  }

  const progressSummaryByUid = new Map<string, number>();
  for (const pDoc of progSnap.docs) {
    const u = pDoc.ref?.parent?.parent?.id;
    if (u) progressSummaryByUid.set(u, (progressSummaryByUid.get(u) ?? 0) + 1);
  }

  const list = usersSnap.docs
    .map((d) => {
      const data = d.data() as Record<string, unknown>;
      const u = String(data.uid || d.id);
      return {
        id: d.id,
        uid: u,
        displayName: String(data.displayName || 'Reader'),
        email: String(data.email || ''),
        emailVerified: Boolean(data.emailVerified),
        role: parseAppRole(data.role),
        disabled: Boolean(data.disabled),
        createdAt: String(data.createdAt || ''),
        lastLoginAt: String(data.lastLoginAt || ''),
        purchasedBooksCount: paidBooksByUid.get(u)?.size ?? 0,
        purchasedBooks: Array.from(paidBooksByUid.get(u) ?? []),
        ordersCount: orderCountByUid.get(u) ?? 0,
        activeReadingCount: progressSummaryByUid.get(u) ?? 0,
      };
    })
    .filter((row) => {
      if (roleFilter !== 'all' && row.role !== roleFilter) return false;
      if (statusFilter === 'active' && row.disabled) return false;
      if (statusFilter === 'disabled' && !row.disabled) return false;
      if (statusFilter === 'verified' && !row.emailVerified) return false;
      if (statusFilter === 'unverified' && row.emailVerified) return false;
      if (qText) {
        const hay = `${row.uid} ${row.displayName} ${row.email} ${row.role}`.toLowerCase();
        if (!hay.includes(qText)) return false;
      }
      return true;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return jsonNoStore({ ok: true, users: list }, 200);
}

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

  const authRes = await requirePermission(request, admin, 'users:manage', {
    requireRecentAuth: true,
    maxAuthAgeSeconds: 900,
  });
  if ('response' in authRes) return authRes.response;

  const { uid: actorUid, role: actorRole } = authRes.ctx;
  const limited = await enforceRateLimit(admin.db, `admin:users:${actorUid}`, 30, 60);
  if (limited) return limited;

  const bodyRes = await readJsonBody(request, 8192);
  if ('response' in bodyRes) return bodyRes.response;
  const body = bodyRes.data;

  const targetUid = typeof body.targetUid === 'string' ? body.targetUid.trim() : '';
  if (!ID_PATTERN.test(targetUid)) {
    return jsonNoStore({ ok: false, code: 'INVALID_UID', message: 'Invalid target user ID.' }, 400);
  }

  const userRef = admin.db.collection('users').doc(targetUid);
  const snap = await userRef.get();
  if (!snap.exists || !snap.data()) {
    return jsonNoStore({ ok: false, code: 'USER_NOT_FOUND', message: 'User profile not found.' }, 404);
  }

  const currentRole = parseAppRole(snap.data()!.role);
  const currentDisabled = Boolean(snap.data()!.disabled);
  const updates: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  let shouldRevokeTokens = false;

  if (body.role !== undefined) {
    const requestedRole = parseAppRole(body.role);
    const touchesStaffRole = isStaffRole(requestedRole) || isStaffRole(currentRole);

    if (touchesStaffRole && !isOwnerRole(actorRole)) {
      await writeAuditLog(admin.db, {
        actorUid,
        actorRole,
        action: 'admin.user.role_change',
        targetCollection: 'users',
        targetId: targetUid,
        previousValues: { role: currentRole },
        updatedValues: { role: requestedRole },
        result: 'denied',
      });
      return jsonNoStore(
        {
          ok: false,
          code: 'OWNER_ROLE_REQUIRED',
          message: 'Only the Store Owner may assign, promote, or revoke administrator and editor roles.',
        },
        403,
      );
    }

    if (targetUid === actorUid && requestedRole !== actorRole) {
      return jsonNoStore(
        { ok: false, code: 'SELF_DEMOTION_FORBIDDEN', message: 'Administrators cannot alter their own role.' },
        409,
      );
    }

    updates.role = requestedRole;
    if (requestedRole !== currentRole) {
      shouldRevokeTokens = true;
    }
  }

  if (typeof body.disabled === 'boolean') {
    if (targetUid === actorUid && body.disabled) {
      return jsonNoStore(
        { ok: false, code: 'SELF_DISABLE_FORBIDDEN', message: 'Admins cannot disable their own account.' },
        409,
      );
    }
    if (currentRole === 'owner' && body.disabled && !isOwnerRole(actorRole)) {
      await writeAuditLog(admin.db, {
        actorUid,
        actorRole,
        action: 'admin.user.disable',
        targetCollection: 'users',
        targetId: targetUid,
        previousValues: { disabled: currentDisabled },
        updatedValues: { disabled: true },
        result: 'denied',
      });
      return jsonNoStore(
        { ok: false, code: 'OWNER_PROTECTED', message: 'Cannot disable a Store Owner account.' },
        403,
      );
    }
    updates.disabled = body.disabled;
    if (body.disabled) {
      shouldRevokeTokens = true;
    }
  }

  await userRef.update(updates);

  if (typeof body.disabled === 'boolean') {
    await admin.auth.updateUser(targetUid, { disabled: body.disabled }).catch((err) => {
      console.error('[api/admin/users] failed syncing auth disabled state', {
        error: err instanceof Error ? err.message : 'unknown',
      });
    });
  }

  if (shouldRevokeTokens) {
    await admin.auth.revokeRefreshTokens(targetUid).catch((err) => {
      console.error('[api/admin/users] revokeRefreshTokens notice', {
        error: err instanceof Error ? err.message : 'unknown',
      });
    });
  }

  await writeAuditLog(admin.db, {
    actorUid,
    actorRole,
    action: 'admin.user.update',
    targetCollection: 'users',
    targetId: targetUid,
    previousValues: { role: currentRole, disabled: currentDisabled },
    updatedValues: {
      ...(updates.role !== undefined ? { role: updates.role } : {}),
      ...(updates.disabled !== undefined ? { disabled: updates.disabled } : {}),
      sessionsRevoked: shouldRevokeTokens,
    },
    result: 'success',
    details: { sessionsRevoked: shouldRevokeTokens },
  });

  return jsonNoStore({ ok: true, targetUid, sessionsRevoked: shouldRevokeTokens, ...updates }, 200);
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

  if (action === 'revoke_sessions') {
    const authRes = await requirePermission(request, admin, 'sessions:revoke', {
      requireRecentAuth: true,
      maxAuthAgeSeconds: 900,
    });
    if ('response' in authRes) return authRes.response;
    const { uid: actorUid, role: actorRole } = authRes.ctx;
    const limited = await enforceRateLimit(admin.db, `admin:user-revoke:${actorUid}`, 20, 60);
    if (limited) return limited;

    const targetUid = typeof body.targetUid === 'string' ? body.targetUid.trim() : '';
    if (!ID_PATTERN.test(targetUid)) {
      return jsonNoStore({ ok: false, code: 'INVALID_UID', message: 'Invalid user ID.' }, 400);
    }

    const snap = await admin.db.collection('users').doc(targetUid).get();
    const targetRole = parseAppRole(snap.data()?.role);
    if (targetRole === 'owner' && !isOwnerRole(actorRole)) {
      return jsonNoStore(
        { ok: false, code: 'OWNER_PROTECTED', message: 'Only Store Owner can revoke Owner sessions.' },
        403,
      );
    }

    await admin.auth.revokeRefreshTokens(targetUid);
    await writeAuditLog(admin.db, {
      actorUid,
      actorRole,
      action: 'admin.user.revoke_sessions',
      targetCollection: 'users',
      targetId: targetUid,
      previousValues: { activeTokensValid: true },
      updatedValues: { tokensRevokedAfter: new Date().toISOString() },
      result: 'success',
    });

    return jsonNoStore({ ok: true, targetUid, message: 'All active refresh tokens revoked immediately.' }, 200);
  }

  const authRes = await requirePermission(request, admin, 'users:manage');
  if ('response' in authRes) return authRes.response;

  const { uid: actorUid, role: actorRole } = authRes.ctx;
  const limited = await enforceRateLimit(admin.db, `admin:user-reset:${actorUid}`, 15, 60);
  if (limited) return limited;

  if (action !== 'send_password_reset') {
    return jsonNoStore({ ok: false, code: 'UNKNOWN_USER_ACTION', message: 'Unsupported action.' }, 400);
  }

  const targetUid = typeof body.targetUid === 'string' ? body.targetUid.trim() : '';
  if (!ID_PATTERN.test(targetUid)) {
    return jsonNoStore({ ok: false, code: 'INVALID_UID', message: 'Invalid user ID.' }, 400);
  }

  const userRecord = await admin.auth.getUser(targetUid).catch(() => null);
  if (!userRecord || !userRecord.email) {
    return jsonNoStore(
      { ok: false, code: 'EMAIL_NOT_FOUND', message: 'Target user has no email address on file.' },
      404,
    );
  }

  const webApiKey = (process.env.VITE_FIREBASE_API_KEY || '').trim();
  let emailDispatched = false;
  if (webApiKey) {
    const oobRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(webApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestType: 'PASSWORD_RESET', email: userRecord.email }),
      },
    ).catch(() => null);
    emailDispatched = Boolean(oobRes?.ok);
  } else {
    await admin.auth.generatePasswordResetLink(userRecord.email).catch(() => null);
  }

  await writeAuditLog(admin.db, {
    actorUid,
    actorRole,
    action: 'admin.user.password_reset_triggered',
    targetCollection: 'users',
    targetId: targetUid,
    previousValues: null,
    updatedValues: { emailDispatched },
    result: 'success',
    details: { emailDispatched },
  });

  return jsonNoStore(
    {
      ok: true,
      targetUid,
      emailDispatched,
      message: emailDispatched
        ? 'Firebase password reset email dispatched securely.'
        : 'Firebase reset action verified on server (configure VITE_FIREBASE_API_KEY to dispatch inbox email automatically).',
    },
    200,
  );
}
