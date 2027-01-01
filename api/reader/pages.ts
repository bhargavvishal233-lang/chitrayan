import fs from 'node:fs/promises';
import path from 'node:path';
import {
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  isStaffRole,
  jsonNoStore,
  requireAuthUser,
  signProtectedAssetUrl,
  SLUG_PATTERN,
} from '../_lib/firebaseAdmin.js';

const SIGNED_URL_EXPIRY_SECONDS = 60;

async function serverAssetExists(bookSlug: string, fileName: string): Promise<boolean> {
  try {
    const baseDir = path.resolve(process.cwd(), 'server-assets', 'protected-books', bookSlug);
    const fullPath = path.resolve(baseDir, fileName);
    if (!fullPath.startsWith(baseDir + path.sep)) return false;
    await fs.access(fullPath);
    return true;
  } catch {
    return false;
  }
}

export async function GET(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore(
      { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Firebase backend is not configured yet.' },
      503,
    );
  }

  let admin;
  try {
    admin = getFirebaseAdmin();
  } catch (err) {
    console.error('[api/reader/pages] firebase init error', err);
    return jsonNoStore(
      { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Firebase backend is not configured yet.' },
      503,
    );
  }

  const authRes = await requireAuthUser(request, admin);
  if ('response' in authRes) return authRes.response;
  const { uid, role } = authRes.ctx;

  const limited = await enforceRateLimit(admin.db, `reader:u:${uid}`, 60, 60);
  if (limited) return limited;

  const reqUrl = new URL(request.url, 'http://localhost');
  const bookSlug = (reqUrl.searchParams.get('slug') || '').trim().toLowerCase();
  const mode = (reqUrl.searchParams.get('mode') || 'pages').trim().toLowerCase();

  if (!SLUG_PATTERN.test(bookSlug)) {
    return jsonNoStore(
      { ok: false, code: 'INVALID_BOOK_SLUG', message: 'Invalid book identifier.' },
      400,
    );
  }

  const { db } = admin;
  const bookSnap = await db.collection('books').doc(bookSlug).get();
  const book = bookSnap.data();

  if (!bookSnap.exists || !book || book.published !== true) {
    return jsonNoStore({ ok: false, code: 'BOOK_NOT_FOUND', message: 'Book not found.' }, 404);
  }

  // Server enforces active entitlement bound strictly to caller UID (or staff role).
  let hasAccess = isStaffRole(role);
  if (!hasAccess) {
    const entSnap = await db
      .collection('users')
      .doc(uid)
      .collection('entitlements')
      .doc(bookSlug)
      .get();
    const ent = entSnap.data();
    hasAccess = Boolean(entSnap.exists && ent?.status === 'active' && !ent?.revokedAt);
  }

  if (!hasAccess) {
    return jsonNoStore(
      {
        ok: false,
        code: 'ENTITLEMENT_REQUIRED',
        message: 'A verified purchase for your account is required to read pages beyond the free preview.',
      },
      403,
    );
  }

  const [protectedSnap, previewSnap, chaptersSnap] = await Promise.all([
    db.collection('protectedBooks').doc(bookSlug).collection('pages').orderBy('pageNumber', 'asc').get(),
    db.collection('books').doc(bookSlug).collection('previewPages').orderBy('pageNumber', 'asc').get(),
    db.collection('books').doc(bookSlug).collection('chapters').orderBy('order', 'asc').get(),
  ]);

  if (mode === 'download') {
    const firstWithPdf = protectedSnap.docs.find((d) => typeof d.data().pdfFileName === 'string');
    const pdfFileName = firstWithPdf?.data()?.pdfFileName as string | undefined;

    if (!pdfFileName || !(await serverAssetExists(bookSlug, pdfFileName))) {
      return jsonNoStore(
        {
          ok: false,
          code: 'PDF_NOT_UPLOADED',
          message:
            'Downloadable PDF edition is not stocked in protected server assets yet. Continue reading the complete illustrated edition online.',
        },
        404,
      );
    }

    const downloadUrl = signProtectedAssetUrl({
      bookSlug,
      fileName: pdfFileName,
      uid,
      mode: 'download',
      ttlSeconds: SIGNED_URL_EXPIRY_SECONDS,
    });

    if (!downloadUrl) {
      return jsonNoStore(
        {
          ok: false,
          code: 'SIGNING_UNAVAILABLE',
          message: 'Protected asset signing key is unavailable.',
        },
        503,
      );
    }

    return jsonNoStore(
      {
        ok: true,
        bookSlug,
        downloadUrl,
        expiresInSeconds: SIGNED_URL_EXPIRY_SECONDS,
      },
      200,
    );
  }

  const normalizeBlocks = (raw: unknown) =>
    Array.isArray(raw)
      ? raw
          .filter((b) => b && typeof b === 'object' && typeof (b as { text?: unknown }).text === 'string')
          .map((b) => {
            const obj = b as { text: string; speaker?: unknown };
            return typeof obj.speaker === 'string' && obj.speaker.trim()
              ? { text: obj.text, speaker: obj.speaker.trim() }
              : { text: obj.text };
          })
      : undefined;

  const previewPages = previewSnap.docs.map((d) => {
    const row = d.data();
    const blocks = normalizeBlocks(row.blocks);
    return {
      pageNumber: Number(row.pageNumber),
      chapterId: typeof row.chapterId === 'string' ? row.chapterId : undefined,
      chapterTitle: typeof row.chapterTitle === 'string' ? row.chapterTitle : undefined,
      sectionLabel: typeof row.sectionLabel === 'string' ? row.sectionLabel : undefined,
      hindiTitle: String(row.hindiTitle || ''),
      englishSubtitle: typeof row.englishSubtitle === 'string' ? row.englishSubtitle : undefined,
      blocks,
      hindiText: String(row.hindiText || ''),
      image: String(row.imagePath || ''),
      mobileImage: typeof row.mobileImagePath === 'string' ? row.mobileImagePath : undefined,
      vignetteImage: typeof row.vignetteImagePath === 'string' ? row.vignetteImagePath : undefined,
      alt: String(row.altText || ''),
      isProtected: false,
      assetAvailable: Boolean(row.imagePath),
    };
  });

  const protectedPages = await Promise.all(
    protectedSnap.docs.map(async (d) => {
      const row = d.data();
      const blocks = normalizeBlocks(row.blocks);
      const assetFile = typeof row.assetFileName === 'string' ? row.assetFileName : '';
      const hasFile = assetFile ? await serverAssetExists(bookSlug, assetFile) : false;
      const signedUrl = hasFile
        ? signProtectedAssetUrl({
            bookSlug,
            fileName: assetFile,
            uid,
            mode: 'inline',
            ttlSeconds: SIGNED_URL_EXPIRY_SECONDS,
          })
        : null;

      return {
        pageNumber: Number(row.pageNumber),
        chapterId: typeof row.chapterId === 'string' ? row.chapterId : undefined,
        chapterTitle: typeof row.chapterTitle === 'string' ? row.chapterTitle : undefined,
        sectionLabel: typeof row.sectionLabel === 'string' ? row.sectionLabel : undefined,
        hindiTitle: String(row.hindiTitle || ''),
        englishSubtitle: typeof row.englishSubtitle === 'string' ? row.englishSubtitle : undefined,
        blocks,
        hindiText: String(row.hindiText || ''),
        image: signedUrl || '',
        vignetteImage: typeof row.vignetteImagePath === 'string' ? row.vignetteImagePath : undefined,
        alt: String(row.altText || ''),
        isProtected: true,
        assetAvailable: Boolean(signedUrl),
      };
    }),
  );

  const chapters = chaptersSnap.docs.map((d) => d.data());

  return jsonNoStore(
    {
      ok: true,
      bookSlug,
      totalPages: Number(book.totalPages || previewPages.length + protectedPages.length),
      plannedExtendedPages: Number(book.plannedExtendedPages || book.totalPages || 27),
      credit: typeof book.credit === 'string' ? book.credit : undefined,
      chapters,
      signedUrlExpiresInSeconds: SIGNED_URL_EXPIRY_SECONDS,
      pages: [...previewPages, ...protectedPages].sort((a, b) => a.pageNumber - b.pageNumber),
    },
    200,
  );
}
