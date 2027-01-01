import {
  COUPON_CODE_PATTERN,
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  jsonNoStore,
  readJsonBody,
  requirePermission,
  SLUG_PATTERN,
  writeAuditLog,
} from '../firebaseAdmin.js';

export async function GET(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }
  const admin = getFirebaseAdmin();
  const authRes = await requirePermission(request, admin, 'coupons:manage');
  if ('response' in authRes) return authRes.response;

  const [couponsSnap, redemptionsSnap] = await Promise.all([
    admin.db.collection('coupons').get(),
    admin.db.collection('couponRedemptions').limit(200).get(),
  ]);

  const coupons = couponsSnap.docs
    .map((d) => ({ code: d.id, ...d.data() }))
    .sort((a, b) => String((b as Record<string, unknown>).updatedAt || '').localeCompare(String((a as Record<string, unknown>).updatedAt || '')));

  return jsonNoStore(
    {
      ok: true,
      coupons,
      recentRedemptions: redemptionsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    },
    200,
  );
}

export async function POST(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }
  const admin = getFirebaseAdmin();
  const authRes = await requirePermission(request, admin, 'coupons:manage');
  if ('response' in authRes) return authRes.response;

  const { uid, role } = authRes.ctx;
  const limited = await enforceRateLimit(admin.db, `admin:coupons:${uid}`, 30, 60);
  if (limited) return limited;

  const bodyRes = await readJsonBody(request, 8192);
  if ('response' in bodyRes) return bodyRes.response;
  const body = bodyRes.data;

  const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
  const type = body.type === 'fixed' ? 'fixed' : 'percentage';
  const value = Number(body.value);
  const minOrderPaise = Math.max(0, Math.round(Number(body.minOrderPaise || 0)));
  const maxDiscountPaise =
    body.maxDiscountPaise !== null && body.maxDiscountPaise !== undefined && body.maxDiscountPaise !== ''
      ? Math.max(0, Math.round(Number(body.maxDiscountPaise)))
      : null;
  const totalUsageLimit =
    body.totalUsageLimit !== null && body.totalUsageLimit !== undefined && body.totalUsageLimit !== ''
      ? Math.max(1, Math.round(Number(body.totalUsageLimit)))
      : null;
  const perUserUsageLimit =
    body.perUserUsageLimit !== null && body.perUserUsageLimit !== undefined && body.perUserUsageLimit !== ''
      ? Math.max(1, Math.round(Number(body.perUserUsageLimit)))
      : null;
  const applicableBooks = Array.isArray(body.applicableBooks)
    ? body.applicableBooks.map((s) => String(s).trim().toLowerCase()).filter((s) => SLUG_PATTERN.test(s))
    : [];
  const startsAt = typeof body.startsAt === 'string' && body.startsAt.trim() ? body.startsAt.trim() : null;
  const expiresAt = typeof body.expiresAt === 'string' && body.expiresAt.trim() ? body.expiresAt.trim() : null;

  if (!COUPON_CODE_PATTERN.test(code)) {
    return jsonNoStore(
      { ok: false, code: 'INVALID_COUPON_CODE', message: 'Code must be 3–32 uppercase alphanumeric/hyphen/underscore chars.' },
      400,
    );
  }
  if (!Number.isFinite(value) || value <= 0 || (type === 'percentage' && value > 95)) {
    return jsonNoStore(
      { ok: false, code: 'INVALID_COUPON_VALUE', message: 'Percentage must be 1–95; fixed discount must be > 0 paise.' },
      400,
    );
  }
  if (startsAt && expiresAt && Date.parse(expiresAt) <= Date.parse(startsAt)) {
    return jsonNoStore({ ok: false, code: 'INVALID_DATES', message: 'Expiry date must be after start date.' }, 400);
  }

  const ref = admin.db.collection('coupons').doc(code);
  const existing = (await ref.get()).data();
  const nowIso = new Date().toISOString();

  const payload = {
    code,
    type,
    value: Math.round(value),
    minOrderPaise,
    maxDiscountPaise,
    startsAt,
    expiresAt,
    totalUsageLimit,
    perUserUsageLimit,
    usedCount: Number(existing?.usedCount || 0),
    applicableBooks,
    active: body.active !== false,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
    updatedBy: uid,
  };

  await ref.set(payload, { merge: true });
  await writeAuditLog(admin.db, {
    actorUid: uid,
    actorRole: role,
    action: 'admin.coupon.upsert',
    targetCollection: 'coupons',
    targetId: code,
    previousValues: existing ? { type: existing.type, value: existing.value, active: existing.active } : null,
    updatedValues: { type: payload.type, value: payload.value, active: payload.active },
    result: 'success',
    details: { type: payload.type, value: payload.value, active: payload.active },
  });

  return jsonNoStore({ ok: true, coupon: payload }, 200);
}

export async function PATCH(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }
  const admin = getFirebaseAdmin();
  const authRes = await requirePermission(request, admin, 'coupons:manage');
  if ('response' in authRes) return authRes.response;

  const bodyRes = await readJsonBody(request, 2048);
  if ('response' in bodyRes) return bodyRes.response;
  const code = typeof bodyRes.data.code === 'string' ? bodyRes.data.code.trim().toUpperCase() : '';
  if (!COUPON_CODE_PATTERN.test(code)) {
    return jsonNoStore({ ok: false, code: 'INVALID_COUPON_CODE', message: 'Invalid coupon code.' }, 400);
  }

  const ref = admin.db.collection('coupons').doc(code);
  const snap = await ref.get();
  if (!snap.exists) {
    return jsonNoStore({ ok: false, code: 'COUPON_NOT_FOUND', message: 'Coupon not found.' }, 404);
  }

  const active = Boolean(bodyRes.data.active);
  const nowIso = new Date().toISOString();
  await ref.update({ active, updatedAt: nowIso });
  await writeAuditLog(admin.db, {
    actorUid: authRes.ctx.uid,
    actorRole: authRes.ctx.role,
    action: 'admin.coupon.toggle',
    targetCollection: 'coupons',
    targetId: code,
    previousValues: { active: Boolean(snap.data()?.active) },
    updatedValues: { active },
    result: 'success',
    details: { active },
  });

  return jsonNoStore({ ok: true, code, active }, 200);
}

export async function DELETE(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }
  const admin = getFirebaseAdmin();
  const authRes = await requirePermission(request, admin, 'coupons:manage', {
    requireRecentAuth: true,
    maxAuthAgeSeconds: 900,
  });
  if ('response' in authRes) return authRes.response;

  const reqUrl = new URL(request.url, 'http://localhost');
  const code = (reqUrl.searchParams.get('code') || '').trim().toUpperCase();
  if (!COUPON_CODE_PATTERN.test(code)) {
    return jsonNoStore({ ok: false, code: 'INVALID_COUPON_CODE', message: 'Invalid coupon code.' }, 400);
  }

  const prev = (await admin.db.collection('coupons').doc(code).get()).data() ?? null;
  await admin.db.collection('coupons').doc(code).delete();
  await writeAuditLog(admin.db, {
    actorUid: authRes.ctx.uid,
    actorRole: authRes.ctx.role,
    action: 'admin.coupon.delete',
    targetCollection: 'coupons',
    targetId: code,
    previousValues: prev ? { type: prev.type, value: prev.value, active: prev.active } : null,
    updatedValues: null,
    result: 'success',
    details: {},
  });

  return jsonNoStore({ ok: true, deletedCode: code }, 200);
}
