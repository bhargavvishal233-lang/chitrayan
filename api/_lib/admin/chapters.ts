import {
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  jsonNoStore,
  readJsonBody,
  requireAdminUser,
  SLUG_PATTERN,
  writeAuditLog,
} from '../firebaseAdmin.js';

export async function POST(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }

  let admin;
  try {
    admin = getFirebaseAdmin();
  } catch (err) {
    console.error('[api/admin/chapters] firebase init error', err);
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }

  const authRes = await requireAdminUser(request, admin, 'staff');
  if ('response' in authRes) return authRes.response;

  const { uid } = authRes.ctx;
  const limited = await enforceRateLimit(admin.db, `admin:chapters:${uid}`, 50, 60);
  if (limited) return limited;

  const bodyRes = await readJsonBody(request, 32768);
  if ('response' in bodyRes) return bodyRes.response;
  const body = bodyRes.data;

  const bookSlug = typeof body.bookSlug === 'string' ? body.bookSlug.trim().toLowerCase() : '';
  const tier = body.tier === 'preview' ? 'preview' : 'protected';
  const pageNumber = Number(body.pageNumber);
  const hindiTitle = typeof body.hindiTitle === 'string' ? body.hindiTitle.trim() : '';
  const englishSubtitle = typeof body.englishSubtitle === 'string' ? body.englishSubtitle.trim() || null : null;
  const hindiText = typeof body.hindiText === 'string' ? body.hindiText.trim() : '';
  const altText = typeof body.altText === 'string' ? body.altText.trim() : hindiTitle;

  if (!SLUG_PATTERN.test(bookSlug) || !Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > 200) {
    return jsonNoStore(
      { ok: false, code: 'INVALID_CHAPTER_PARAMS', message: 'Valid bookSlug and pageNumber (1..200) required.' },
      400,
    );
  }

  if (!hindiTitle || !hindiText) {
    return jsonNoStore(
      { ok: false, code: 'MISSING_CHAPTER_CONTENT', message: 'hindiTitle and hindiText are required.' },
      400,
    );
  }

  const pageId = `page-${String(pageNumber).padStart(2, '0')}`;
  const nowIso = new Date().toISOString();

  if (tier === 'preview') {
    const imagePath = typeof body.imagePath === 'string' ? body.imagePath.trim() : '/art/library-shoreline-hanuman.webp';
    const docPayload = {
      pageId,
      pageNumber,
      hindiTitle,
      englishSubtitle,
      hindiText,
      imagePath,
      mobileImagePath: typeof body.mobileImagePath === 'string' ? body.mobileImagePath.trim() || null : null,
      vignetteImagePath: typeof body.vignetteImagePath === 'string' ? body.vignetteImagePath.trim() || null : null,
      altText,
      updatedAt: nowIso,
    };
    await admin.db
      .collection('books')
      .doc(bookSlug)
      .collection('previewPages')
      .doc(pageId)
      .set(docPayload, { merge: true });

    await writeAuditLog(admin.db, {
      actorUid: uid,
      action: 'admin.preview_page.upsert',
      targetCollection: `books/${bookSlug}/previewPages`,
      targetId: pageId,
      details: { pageNumber, hindiTitle },
    });

    return jsonNoStore({ ok: true, tier: 'preview', chapter: docPayload }, 200);
  }

  const assetFileName =
    typeof body.assetFileName === 'string' && body.assetFileName.trim()
      ? body.assetFileName.trim()
      : `${pageId}.webp`;

  const protectedPayload = {
    pageId,
    pageNumber,
    hindiTitle,
    englishSubtitle,
    hindiText,
    assetFileName,
    pdfFileName: typeof body.pdfFileName === 'string' ? body.pdfFileName.trim() || null : null,
    vignetteImagePath: typeof body.vignetteImagePath === 'string' ? body.vignetteImagePath.trim() || null : null,
    altText,
    updatedAt: nowIso,
  };

  await admin.db
    .collection('protectedBooks')
    .doc(bookSlug)
    .collection('pages')
    .doc(pageId)
    .set(protectedPayload, { merge: true });

  // Extend totalPages metadata on books/{bookSlug} automatically if pageNumber exceeds current totalPages.
  const bookRef = admin.db.collection('books').doc(bookSlug);
  const bookSnap = await bookRef.get();
  if (bookSnap.exists && Number(bookSnap.data()?.totalPages || 0) < pageNumber) {
    await bookRef.update({ totalPages: pageNumber, updatedAt: nowIso });
  }

  await writeAuditLog(admin.db, {
    actorUid: uid,
    action: 'admin.protected_page.upsert',
    targetCollection: `protectedBooks/${bookSlug}/pages`,
    targetId: pageId,
    details: { pageNumber, hindiTitle, assetFileName },
  });

  return jsonNoStore({ ok: true, tier: 'protected', chapter: protectedPayload }, 200);
}
