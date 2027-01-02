import crypto from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import {
  BOOKS_SEED,
  SAMUDRA_PREVIEW_PAGES_SEED,
  SAMUDRA_PROTECTED_PAGES_SEED,
} from '../catalogueSeed.js';
import {
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  jsonNoStore,
  readJsonBody,
  requireAdminUser,
  requirePermission,
  sanitizePlainText,
  sanitizeSafeUrl,
  SLUG_PATTERN,
  writeAuditLog,
} from '../firebaseAdmin.js';

const VALID_COLLECTIONS = new Set(['Ramayana', 'Mahabharata', 'Krishna']);

async function snapshotBookVersion(
  db: Firestore,
  slug: string,
  bookData: Record<string, unknown>,
  actorUid: string,
  reason: string,
): Promise<string> {
  const versionId = `v-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  await db
    .collection('books')
    .doc(slug)
    .collection('versions')
    .doc(versionId)
    .set({
      versionId,
      slug,
      reason,
      actorUid,
      snapshot: bookData,
      createdAt: new Date().toISOString(),
    });
  return versionId;
}

export async function GET(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }
  const admin = getFirebaseAdmin();
  const authRes = await requireAdminUser(request, admin, 'staff');
  if ('response' in authRes) return authRes.response;

  const reqUrl = new URL(request.url, 'http://localhost');
  const slug = (reqUrl.searchParams.get('slug') || '').trim().toLowerCase();

  if (slug && SLUG_PATTERN.test(slug)) {
    const [bookSnap, versionsSnap, orderSnap] = await Promise.all([
      admin.db.collection('books').doc(slug).get(),
      admin.db
        .collection('books')
        .doc(slug)
        .collection('versions')
        .orderBy('createdAt', 'desc')
        .limit(20)
        .get(),
      admin.db.collection('orders').where('bookId', '==', slug).limit(1).get(),
    ]);
    return jsonNoStore(
      {
        ok: true,
        book: bookSnap.exists ? { id: bookSnap.id, ...bookSnap.data() } : null,
        versions: versionsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        hasExistingPurchasesOrOrders: !orderSnap.empty,
      },
      200,
    );
  }

  const snap = await admin.db.collection('books').get();
  return jsonNoStore(
    { ok: true, books: snap.docs.map((d) => ({ id: d.id, ...d.data() })) },
    200,
  );
}

export async function POST(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }

  let admin;
  try {
    admin = getFirebaseAdmin();
  } catch (err) {
    console.error('[api/admin/books] firebase init error', err);
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }

  const authRes = await requireAdminUser(request, admin, 'staff');
  if ('response' in authRes) return authRes.response;

  const { uid } = authRes.ctx;
  const limited = await enforceRateLimit(admin.db, `admin:books:${uid}`, 40, 60);
  if (limited) return limited;

  const bodyRes = await readJsonBody(request, 49152);
  if ('response' in bodyRes) return bodyRes.response;
  const body = bodyRes.data;
  const nowIso = new Date().toISOString();

  if (body.action === 'seed_catalogue') {
    const batch = admin.db.batch();
    for (const book of BOOKS_SEED) {
      batch.set(admin.db.collection('books').doc(book.id), { ...book, updatedAt: nowIso }, { merge: true });
    }
    for (const p of SAMUDRA_PREVIEW_PAGES_SEED) {
      batch.set(
        admin.db.collection('books').doc('samudra-ke-us-paar').collection('previewPages').doc(p.pageId),
        { ...p, updatedAt: nowIso },
        { merge: true },
      );
    }
    for (const prot of SAMUDRA_PROTECTED_PAGES_SEED) {
      batch.set(
        admin.db.collection('protectedBooks').doc('samudra-ke-us-paar').collection('pages').doc(prot.pageId),
        { ...prot, updatedAt: nowIso },
        { merge: true },
      );
    }
    await batch.commit();
    await writeAuditLog(admin.db, {
      actorUid: uid,
      action: 'admin.catalogue.seed',
      targetCollection: 'books',
      targetId: '*',
      details: { booksCount: BOOKS_SEED.length },
    });
    return jsonNoStore({ ok: true, seeded: true, booksCount: BOOKS_SEED.length }, 200);
  }

  if (body.action === 'bulk_category') {
    const slugs = Array.isArray(body.slugs)
      ? body.slugs.map((s) => String(s).trim().toLowerCase()).filter((s) => SLUG_PATTERN.test(s))
      : [];
    const targetCollection = sanitizePlainText(body.collection, 40);
    const category = sanitizePlainText(body.category, 80);
    if (slugs.length === 0 || (targetCollection && !VALID_COLLECTIONS.has(targetCollection))) {
      return jsonNoStore(
        { ok: false, code: 'INVALID_BULK_PARAMS', message: 'Valid slugs and collection required.' },
        400,
      );
    }
    const batch = admin.db.batch();
    for (const s of slugs.slice(0, 50)) {
      const patch: Record<string, unknown> = { updatedAt: nowIso };
      if (targetCollection) patch.collection = targetCollection;
      if (category) patch.category = category;
      batch.set(admin.db.collection('books').doc(s), patch, { merge: true });
    }
    await batch.commit();
    await writeAuditLog(admin.db, {
      actorUid: uid,
      action: 'admin.book.bulk_category',
      targetCollection: 'books',
      targetId: slugs.join(','),
      details: { collection: targetCollection, category },
    });
    return jsonNoStore({ ok: true, updatedCount: slugs.length }, 200);
  }

  if (body.action === 'duplicate_draft') {
    const sourceSlug = typeof body.sourceSlug === 'string' ? body.sourceSlug.trim().toLowerCase() : '';
    const newSlug = typeof body.newSlug === 'string' ? body.newSlug.trim().toLowerCase() : '';
    if (!SLUG_PATTERN.test(sourceSlug) || !SLUG_PATTERN.test(newSlug) || sourceSlug === newSlug) {
      return jsonNoStore(
        { ok: false, code: 'INVALID_SLUGS', message: 'Valid distinct sourceSlug and newSlug required.' },
        400,
      );
    }
    const [srcSnap, dstSnap] = await Promise.all([
      admin.db.collection('books').doc(sourceSlug).get(),
      admin.db.collection('books').doc(newSlug).get(),
    ]);
    if (!srcSnap.exists || !srcSnap.data()) {
      return jsonNoStore({ ok: false, code: 'BOOK_NOT_FOUND', message: 'Source book not found.' }, 404);
    }
    if (dstSnap.exists) {
      return jsonNoStore({ ok: false, code: 'BOOK_EXISTS', message: 'Destination slug already exists.' }, 409);
    }
    const cloned = {
      ...srcSnap.data(),
      id: newSlug,
      slug: newSlug,
      sku: `CHIT-${newSlug.slice(0, 6).toUpperCase()}`,
      title: `${String(srcSnap.data()!.title || newSlug)} (Draft Copy)`,
      status: 'draft',
      published: false,
      featured: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await admin.db.collection('books').doc(newSlug).set(cloned);
    await snapshotBookVersion(admin.db, newSlug, cloned, uid, 'duplicate_draft');
    await writeAuditLog(admin.db, {
      actorUid: uid,
      action: 'admin.book.duplicate',
      targetCollection: 'books',
      targetId: newSlug,
      details: { sourceSlug },
    });
    return jsonNoStore({ ok: true, book: cloned }, 201);
  }

  if (body.action === 'restore_version') {
    const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
    const versionId = typeof body.versionId === 'string' ? body.versionId.trim() : '';
    if (!SLUG_PATTERN.test(slug) || !versionId) {
      return jsonNoStore({ ok: false, code: 'INVALID_PARAMS', message: 'Valid slug and versionId required.' }, 400);
    }
    const verSnap = await admin.db.collection('books').doc(slug).collection('versions').doc(versionId).get();
    if (!verSnap.exists || !verSnap.data()?.snapshot) {
      return jsonNoStore({ ok: false, code: 'VERSION_NOT_FOUND', message: 'Snapshot not found.' }, 404);
    }
    const restored = { ...(verSnap.data()!.snapshot as Record<string, unknown>), updatedAt: nowIso };
    await admin.db.collection('books').doc(slug).set(restored, { merge: true });
    await writeAuditLog(admin.db, {
      actorUid: uid,
      action: 'admin.book.restore_version',
      targetCollection: 'books',
      targetId: slug,
      details: { versionId },
    });
    return jsonNoStore({ ok: true, book: restored }, 200);
  }

  if (body.action === 'set_status') {
    const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
    const status = body.status === 'published' ? 'published' : body.status === 'archived' ? 'archived' : 'draft';
    if (!SLUG_PATTERN.test(slug)) {
      return jsonNoStore({ ok: false, code: 'INVALID_SLUG', message: 'Valid book slug required.' }, 400);
    }
    const bookRef = admin.db.collection('books').doc(slug);
    const snap = await bookRef.get();
    if (!snap.exists) {
      return jsonNoStore({ ok: false, code: 'BOOK_NOT_FOUND', message: 'Book not found.' }, 404);
    }
    const patch = {
      status,
      published: status === 'published',
      publishedAt: status === 'published' ? snap.data()?.publishedAt || nowIso : snap.data()?.publishedAt ?? null,
      updatedAt: nowIso,
    };
    await bookRef.set(patch, { merge: true });
    const latest = { ...(snap.data() as Record<string, unknown>), ...patch };
    await snapshotBookVersion(admin.db, slug, latest, uid, `status:${status}`);
    await writeAuditLog(admin.db, {
      actorUid: uid,
      action: `admin.book.${status}`,
      targetCollection: 'books',
      targetId: slug,
      details: { status },
    });
    return jsonNoStore({ ok: true, book: latest }, 200);
  }

  // Standard Create / Upsert with full Phase 4 metadata schema
  const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
  const title = sanitizePlainText(body.title, 140);
  const collection = typeof body.collection === 'string' ? body.collection.trim() : '';
  const availability = body.availability === 'available' ? 'available' : 'coming_soon';
  const totalPages = Number(body.totalPages);
  const plannedExtendedPages = Number(body.plannedExtendedPages ?? totalPages);
  const samplePageCount = Number(body.samplePageCount ?? 0);
  const pricePaise =
    body.pricePaise === null || body.pricePaise === undefined || body.pricePaise === ''
      ? null
      : Number(body.pricePaise);
  const originalPricePaise =
    body.originalPricePaise === null || body.originalPricePaise === undefined || body.originalPricePaise === ''
      ? null
      : Number(body.originalPricePaise);

  if (!SLUG_PATTERN.test(slug) || title.length < 2) {
    return jsonNoStore(
      { ok: false, code: 'INVALID_BOOK_FIELDS', message: 'Valid slug and title required.' },
      400,
    );
  }

  if (!VALID_COLLECTIONS.has(collection)) {
    return jsonNoStore(
      { ok: false, code: 'INVALID_COLLECTION', message: 'Collection must be Ramayana, Mahabharata, or Krishna.' },
      400,
    );
  }

  if (
    !Number.isInteger(totalPages) ||
    totalPages < 1 ||
    totalPages > 200 ||
    !Number.isInteger(samplePageCount) ||
    samplePageCount < 0 ||
    samplePageCount > totalPages
  ) {
    return jsonNoStore(
      { ok: false, code: 'INVALID_PAGE_COUNTS', message: 'Check totalPages and samplePageCount bounds.' },
      400,
    );
  }

  if (availability === 'available' && (pricePaise === null || !Number.isInteger(pricePaise) || pricePaise <= 0)) {
    return jsonNoStore(
      { ok: false, code: 'INVALID_PRICE', message: 'Available books must have a positive integer pricePaise.' },
      400,
    );
  }

  const bookRef = admin.db.collection('books').doc(slug);
  const existing = (await bookRef.get()).data() ?? {};
  const nextAccessMode =
    body.accessMode === 'free' || body.accessMode === 'paid' || body.accessMode === 'default'
      ? body.accessMode
      : existing.accessMode ?? 'default';

  if (
    body.accessMode !== undefined &&
    nextAccessMode !== (existing.accessMode ?? 'default') &&
    authRes.ctx.role !== 'owner'
  ) {
    return jsonNoStore(
      { ok: false, code: 'OWNER_ROLE_REQUIRED', message: 'Only the Owner can change Free/Paid access mode.' },
      403,
    );
  }

  const nextStatus =
    body.status === 'archived'
      ? 'archived'
      : body.status === 'draft' || body.published === false
        ? 'draft'
        : 'published';

  const discountPercent =
    originalPricePaise && pricePaise && originalPricePaise > pricePaise
      ? Math.round(((originalPricePaise - pricePaise) / originalPricePaise) * 100)
      : 0;

  const updated = {
    id: slug,
    slug,
    sku:
      sanitizePlainText(body.sku, 40) ||
      existing.sku ||
      `CHIT-${slug.slice(0, 6).toUpperCase()}`,
    title,
    hindiTitle:
      typeof body.hindiTitle === 'string'
        ? sanitizePlainText(body.hindiTitle, 140) || null
        : existing.hindiTitle ?? null,
    author: sanitizePlainText(body.author, 100) || existing.author || 'Chitrayan Studio',
    category: sanitizePlainText(body.category, 80) || existing.category || collection,
    collection,
    language: 'Hindi',
    ageSuitability: sanitizePlainText(body.ageSuitability, 40) || existing.ageSuitability || 'All ages (6+)',
    tags: Array.isArray(body.tags)
      ? body.tags.map((t) => sanitizePlainText(t, 40)).filter(Boolean).slice(0, 15)
      : existing.tags || [],
    readingDuration:
      sanitizePlainText(body.readingDuration, 40) || existing.readingDuration || '12–15 min read',
    totalPages,
    plannedExtendedPages:
      Number.isInteger(plannedExtendedPages) && plannedExtendedPages >= totalPages
        ? plannedExtendedPages
        : totalPages,
    samplePageCount,
    format: 'Illustrated PDF',
    checkoutFormatLabel:
      sanitizePlainText(body.checkoutFormatLabel, 80) ||
      existing.checkoutFormatLabel ||
      'Hindi · Digital PDF',
    pricePaise,
    accessMode: nextAccessMode,
    originalPricePaise:
      originalPricePaise && Number.isInteger(originalPricePaise) && originalPricePaise > 0
        ? originalPricePaise
        : null,
    discountPercent,
    currency: 'INR',
    availability,
    featured: typeof body.featured === 'boolean' ? body.featured : Boolean(existing.featured),
    synopsis:
      typeof body.synopsis === 'string' ? sanitizePlainText(body.synopsis, 500) : existing.synopsis || '',
    aboutParagraphs: Array.isArray(body.aboutParagraphs)
      ? body.aboutParagraphs.map((p) => sanitizePlainText(p, 1000)).filter(Boolean).slice(0, 8)
      : existing.aboutParagraphs || [],
    coverImage: sanitizeSafeUrl(body.coverImage) || existing.coverImage || '/art/cover-samudra-portrait.webp',
    coverPortraitImage:
      sanitizeSafeUrl(body.coverPortraitImage) ||
      existing.coverPortraitImage ||
      '/art/cover-samudra-portrait.webp',
    heroImage:
      body.heroImage !== undefined ? sanitizeSafeUrl(body.heroImage) : existing.heroImage ?? null,
    heroMobileImage:
      body.heroMobileImage !== undefined
        ? sanitizeSafeUrl(body.heroMobileImage)
        : existing.heroMobileImage ?? null,
    wishlistImage:
      sanitizeSafeUrl(body.wishlistImage) || existing.wishlistImage || '/art/wishlist-samudra.webp',
    shorelineImage:
      body.shorelineImage !== undefined
        ? sanitizeSafeUrl(body.shorelineImage)
        : existing.shorelineImage ?? null,
    seoTitle: sanitizePlainText(body.seoTitle, 140) || existing.seoTitle || `${title} — Chitrayan`,
    seoDescription:
      sanitizePlainText(body.seoDescription, 280) || existing.seoDescription || sanitizePlainText(body.synopsis, 280),
    gallery: Array.isArray(existing.gallery) ? existing.gallery : [],
    searchKeywords: Array.isArray(body.searchKeywords)
      ? body.searchKeywords.map((k) => sanitizePlainText(k, 60)).filter(Boolean)
      : existing.searchKeywords || [title.toLowerCase(), slug],
    status: nextStatus,
    published: nextStatus === 'published',
    publishedAt:
      nextStatus === 'published'
        ? existing.publishedAt || nowIso
        : existing.publishedAt ?? null,
    createdAt: existing.createdAt || nowIso,
    updatedAt: nowIso,
  };

  await bookRef.set(updated, { merge: true });
  await snapshotBookVersion(admin.db, slug, updated, uid, 'book_upsert');

  await writeAuditLog(admin.db, {
    actorUid: uid,
    actorRole: authRes.ctx.role,
    action: 'admin.book.upsert',
    targetCollection: 'books',
    targetId: slug,
    previousValues: existing && existing.title ? { title: existing.title, pricePaise: existing.pricePaise, status: existing.status } : null,
    updatedValues: { title, pricePaise, availability, totalPages, samplePageCount, status: nextStatus },
    result: 'success',
    details: { title, pricePaise, availability, totalPages, samplePageCount, status: nextStatus },
  });

  return jsonNoStore({ ok: true, book: updated }, 200);
}

export async function PATCH(request: Request): Promise<Response> {
  return POST(request);
}

export async function DELETE(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }
  const admin = getFirebaseAdmin();
  const authRes = await requirePermission(request, admin, 'books:write', {
    requireRecentAuth: true,
    maxAuthAgeSeconds: 900,
  });
  if ('response' in authRes) return authRes.response;

  const { uid, role } = authRes.ctx;
  const reqUrl = new URL(request.url, 'http://localhost');
  const slug = (reqUrl.searchParams.get('slug') || '').trim().toLowerCase();
  if (!SLUG_PATTERN.test(slug)) {
    return jsonNoStore({ ok: false, code: 'INVALID_SLUG', message: 'Invalid book slug.' }, 400);
  }

  // Strictly prevent permanent deletion of books with any existing orders or entitlements.
  const [ordersById, ordersBySlug, entGroupSnap] = await Promise.all([
    admin.db.collection('orders').where('bookId', '==', slug).limit(1).get(),
    admin.db.collection('orders').where('bookSlug', '==', slug).limit(1).get(),
    admin.db.collectionGroup('entitlements').get(),
  ]);
  const hasEntitlement = entGroupSnap.docs.some((d) => {
    const data = d.data();
    return d.id === slug || data.bookId === slug || data.bookSlug === slug;
  });

  if (!ordersById.empty || !ordersBySlug.empty || hasEntitlement) {
    await writeAuditLog(admin.db, {
      actorUid: uid,
      actorRole: role,
      action: 'admin.book.delete',
      targetCollection: 'books',
      targetId: slug,
      result: 'denied',
      details: { reason: 'BOOK_HAS_PURCHASES' },
    });
    return jsonNoStore(
      {
        ok: false,
        code: 'BOOK_HAS_PURCHASES',
        message:
          'Cannot permanently delete a book with existing purchases or order history. Archive or unpublish it instead to preserve customer library access.',
      },
      409,
    );
  }

  const bookRef = admin.db.collection('books').doc(slug);
  const snap = await bookRef.get();
  if (!snap.exists) {
    return jsonNoStore({ ok: false, code: 'BOOK_NOT_FOUND', message: 'Book not found.' }, 404);
  }

  const prev = snap.data() ?? {};
  await bookRef.delete();
  await writeAuditLog(admin.db, {
    actorUid: uid,
    actorRole: role,
    action: 'admin.book.delete',
    targetCollection: 'books',
    targetId: slug,
    previousValues: { title: prev.title, status: prev.status, pricePaise: prev.pricePaise },
    updatedValues: null,
    result: 'success',
    details: {},
  });

  return jsonNoStore({ ok: true, deletedSlug: slug }, 200);
}
