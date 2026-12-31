import {
  BOOKS_SEED,
  SAMUDRA_PREVIEW_PAGES_SEED,
  SAMUDRA_PROTECTED_PAGES_SEED,
} from '../_lib/catalogueSeed.js';
import {
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  jsonNoStore,
  readJsonBody,
  requireAdminUser,
  SLUG_PATTERN,
  writeAuditLog,
} from '../_lib/firebaseAdmin.js';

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

  const authRes = await requireAdminUser(request, admin);
  if ('response' in authRes) return authRes.response;

  const { uid } = authRes.ctx;
  const limited = await enforceRateLimit(admin.db, `admin:books:${uid}`, 30, 60);
  if (limited) return limited;

  const bodyRes = await readJsonBody(request, 32768);
  if ('response' in bodyRes) return bodyRes.response;
  const body = bodyRes.data;

  if (body.action === 'seed_catalogue') {
    const nowIso = new Date().toISOString();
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

  const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const collection = typeof body.collection === 'string' ? body.collection.trim() : '';
  const availability = body.availability === 'available' ? 'available' : 'coming_soon';
  const totalPages = Number(body.totalPages);
  const plannedExtendedPages = Number(body.plannedExtendedPages ?? totalPages);
  const samplePageCount = Number(body.samplePageCount ?? 0);
  const pricePaise =
    body.pricePaise === null || body.pricePaise === undefined || body.pricePaise === ''
      ? null
      : Number(body.pricePaise);

  if (!SLUG_PATTERN.test(slug) || title.length < 2 || title.length > 140) {
    return jsonNoStore(
      { ok: false, code: 'INVALID_BOOK_FIELDS', message: 'Valid slug and title required.' },
      400,
    );
  }

  if (collection !== 'Ramayana' && collection !== 'Mahabharata' && collection !== 'Krishna') {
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
      {
        ok: false,
        code: 'INVALID_PRICE',
        message: 'Available books must have a positive integer pricePaise.',
      },
      400,
    );
  }

  const bookRef = admin.db.collection('books').doc(slug);
  const existing = (await bookRef.get()).data() ?? {};
  const nowIso = new Date().toISOString();

  const updated = {
    id: slug,
    slug,
    sku: typeof body.sku === 'string' && body.sku.trim() ? body.sku.trim() : existing.sku || `CHIT-${slug.slice(0, 6).toUpperCase()}`,
    title,
    hindiTitle: typeof body.hindiTitle === 'string' ? body.hindiTitle.trim() || null : existing.hindiTitle ?? null,
    collection,
    language: 'Hindi',
    totalPages,
    plannedExtendedPages: Number.isInteger(plannedExtendedPages) && plannedExtendedPages >= totalPages ? plannedExtendedPages : totalPages,
    samplePageCount,
    format: 'Illustrated PDF',
    checkoutFormatLabel:
      typeof body.checkoutFormatLabel === 'string' && body.checkoutFormatLabel.trim()
        ? body.checkoutFormatLabel.trim()
        : existing.checkoutFormatLabel || 'Hindi · Digital PDF',
    pricePaise,
    currency: 'INR',
    availability,
    synopsis: typeof body.synopsis === 'string' ? body.synopsis.trim() : existing.synopsis || '',
    aboutParagraphs: Array.isArray(body.aboutParagraphs)
      ? body.aboutParagraphs.filter((p): p is string => typeof p === 'string').slice(0, 8)
      : existing.aboutParagraphs || [],
    coverImage: typeof body.coverImage === 'string' && body.coverImage.trim() ? body.coverImage.trim() : existing.coverImage || '/art/cover-samudra-portrait.webp',
    coverPortraitImage: typeof body.coverPortraitImage === 'string' && body.coverPortraitImage.trim() ? body.coverPortraitImage.trim() : existing.coverPortraitImage || '/art/cover-samudra-portrait.webp',
    heroImage: typeof body.heroImage === 'string' ? body.heroImage.trim() || null : existing.heroImage ?? null,
    heroMobileImage: typeof body.heroMobileImage === 'string' ? body.heroMobileImage.trim() || null : existing.heroMobileImage ?? null,
    wishlistImage: typeof body.wishlistImage === 'string' && body.wishlistImage.trim() ? body.wishlistImage.trim() : existing.wishlistImage || '/art/wishlist-samudra.webp',
    shorelineImage: typeof body.shorelineImage === 'string' ? body.shorelineImage.trim() || null : existing.shorelineImage ?? null,
    gallery: Array.isArray(existing.gallery) ? existing.gallery : [],
    searchKeywords: Array.isArray(body.searchKeywords)
      ? body.searchKeywords.filter((k): k is string => typeof k === 'string')
      : existing.searchKeywords || [title.toLowerCase(), slug],
    published: body.published === false ? false : true,
    updatedAt: nowIso,
  };

  await bookRef.set(updated, { merge: true });

  await writeAuditLog(admin.db, {
    actorUid: uid,
    action: 'admin.book.upsert',
    targetCollection: 'books',
    targetId: slug,
    details: { title, pricePaise, availability, totalPages, samplePageCount },
  });

  return jsonNoStore({ ok: true, book: updated }, 200);
}
