import {
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  jsonNoStore,
  readJsonBody,
  requireAdminUser,
  sanitizePlainText,
  writeAuditLog,
} from '../firebaseAdmin.js';

export async function GET(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }
  const admin = getFirebaseAdmin();
  const authRes = await requireAdminUser(request, admin, 'staff');
  if ('response' in authRes) return authRes.response;

  const snap = await admin.db.collection('reviews').orderBy('createdAt', 'desc').limit(150).get();
  return jsonNoStore(
    { ok: true, reviews: snap.docs.map((d) => ({ id: d.id, ...d.data() })) },
    200,
  );
}

export async function PATCH(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }
  const admin = getFirebaseAdmin();
  const authRes = await requireAdminUser(request, admin, 'staff');
  if ('response' in authRes) return authRes.response;

  const { uid } = authRes.ctx;
  const limited = await enforceRateLimit(admin.db, `admin:reviews:${uid}`, 40, 60);
  if (limited) return limited;

  const bodyRes = await readJsonBody(request, 4096);
  if ('response' in bodyRes) return bodyRes.response;
  const body = bodyRes.data;

  const reviewId = sanitizePlainText(body.reviewId, 200);
  const status =
    body.status === 'approved' ? 'approved' : body.status === 'hidden' ? 'hidden' : 'pending';
  const adminReply =
    typeof body.adminReply === 'string' ? sanitizePlainText(body.adminReply, 600) || null : undefined;

  if (!reviewId) {
    return jsonNoStore({ ok: false, code: 'INVALID_REVIEW_ID', message: 'reviewId required.' }, 400);
  }

  const ref = admin.db.collection('reviews').doc(reviewId);
  const snap = await ref.get();
  if (!snap.exists) {
    return jsonNoStore({ ok: false, code: 'REVIEW_NOT_FOUND', message: 'Review not found.' }, 404);
  }

  const updates: Record<string, unknown> = { status, updatedAt: new Date().toISOString() };
  if (adminReply !== undefined) updates.adminReply = adminReply;

  await ref.update(updates);
  await writeAuditLog(admin.db, {
    actorUid: uid,
    action: 'admin.review.moderate',
    targetCollection: 'reviews',
    targetId: reviewId,
    details: { status, hasReply: Boolean(adminReply) },
  });

  return jsonNoStore({ ok: true, reviewId, ...updates }, 200);
}

export async function DELETE(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }
  const admin = getFirebaseAdmin();
  const authRes = await requireAdminUser(request, admin, 'admin');
  if ('response' in authRes) return authRes.response;

  const reqUrl = new URL(request.url, 'http://localhost');
  const reviewId = sanitizePlainText(reqUrl.searchParams.get('reviewId'), 200);
  if (!reviewId) {
    return jsonNoStore({ ok: false, code: 'INVALID_REVIEW_ID', message: 'reviewId required.' }, 400);
  }

  await admin.db.collection('reviews').doc(reviewId).delete();
  await writeAuditLog(admin.db, {
    actorUid: authRes.ctx.uid,
    action: 'admin.review.delete',
    targetCollection: 'reviews',
    targetId: reviewId,
    details: {},
  });

  return jsonNoStore({ ok: true, deletedReviewId: reviewId }, 200);
}
