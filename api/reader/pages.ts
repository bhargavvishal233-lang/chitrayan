import fs from 'node:fs/promises';
import path from 'node:path';
import { loadAccessPolicy, resolveReadAccessDecision } from '../_lib/accessControl.js';
import {
  enforceRateLimit,
  extractBearerToken,
  getClientIp,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  isStaffRole,
  jsonNoStore,
  readJsonBody,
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
  const policy = await loadAccessPolicy(db);
  const bearerToken = extractBearerToken(request);

  let uid: string | null = null;
  let role: 'reader' | 'content_editor' | 'admin' | 'owner' = 'reader';

  if (bearerToken) {
    const authRes = await requireAuthUser(request, admin);
    if ('response' in authRes) return authRes.response;
    uid = authRes.ctx.uid;
    role = authRes.ctx.role;
    const limited = await enforceRateLimit(db, `reader:u:${uid}`, 60, 60);
    if (limited) return limited;
  } else {
    const ip = getClientIp(request);
    const limited = await enforceRateLimit(db, `reader:ip:${ip}`, 30, 60);
    if (limited) return limited;
  }

  const bookSnap = await db.collection('books').doc(bookSlug).get();
  const book = bookSnap.data();

  if (!bookSnap.exists || !book || (book.published !== true && !(uid && isStaffRole(role)))) {
    return jsonNoStore({ ok: false, code: 'BOOK_NOT_FOUND', message: 'Book not found.' }, 404);
  }

  let hasPaidEntitlement = false;
  if (uid) {
    const entSnap = await db
      .collection('users')
      .doc(uid)
      .collection('entitlements')
      .doc(bookSlug)
      .get();
    const ent = entSnap.data();
    hasPaidEntitlement = Boolean(entSnap.exists && ent?.status === 'active' && !ent?.revokedAt);
  }

  const decision = resolveReadAccessDecision({
    bookData: book,
    policy,
    uid,
    role,
    hasPaidEntitlement,
  });

  if (!decision.allowed) {
    if (!uid && decision.code === 'REGISTRATION_REQUIRED') {
      return jsonNoStore(
        {
          ok: false,
          code: 'UNAUTHORIZED',
          message: decision.message || 'Sign in for free to continue reading all pages.',
        },
        401,
      );
    }
    if (!uid) {
      return jsonNoStore(
        { ok: false, code: 'UNAUTHORIZED', message: 'Please sign in to continue.' },
        401,
      );
    }
    return jsonNoStore(
      {
        ok: false,
        code: decision.code || 'ENTITLEMENT_REQUIRED',
        message:
          decision.message ||
          'A verified purchase for your account is required to read pages beyond the free preview.',
      },
      403,
    );
  }

  const signerUid = uid || 'guest';

  // Auto-add book to authenticated user's My Books (`library` subcollection — separate from paid entitlements!).
  if (uid && decision.isFreeAccess) {
    const nowIso = new Date().toISOString();
    const libRef = db.collection('users').doc(uid).collection('library').doc(bookSlug);
    const libSnap = await libRef.get().catch(() => null);
    if (!libSnap || !libSnap.exists) {
      await libRef
        .set({
          bookId: bookSlug,
          bookSlug,
          accessType: policy.freeLaunchMode ? 'free_launch' : 'free_book',
          addedAt: nowIso,
          lastOpenedAt: nowIso,
        })
        .catch(() => {});
    } else {
      const prevDate = String(libSnap.data()?.lastOpenedAt || '').slice(0, 10);
      if (prevDate !== nowIso.slice(0, 10)) {
        await libRef.set({ lastOpenedAt: nowIso }, { merge: true }).catch(() => {});
      }
    }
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
      uid: signerUid,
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
            uid: signerUid,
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
      accessReason: decision.reason,
      isFreeAccess: decision.isFreeAccess,
      isPaidEntitlement: decision.isPaidEntitlement,
      signedUrlExpiresInSeconds: SIGNED_URL_EXPIRY_SECONDS,
      pages: [...previewPages, ...protectedPages].sort((a, b) => a.pageNumber - b.pageNumber),
    },
    200,
  );
}

/**
 * Authenticated reader progress, bookmarks, and auto-add to My Books (`library`)
 * under server-verified access control (never touching paid `entitlements`).
 */
export async function POST(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore(
      { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Firebase backend is not configured yet.' },
      503,
    );
  }
  const admin = getFirebaseAdmin();
  const authRes = await requireAuthUser(request, admin);
  if ('response' in authRes) return authRes.response;
  const { uid, role } = authRes.ctx;

  const limited = await enforceRateLimit(admin.db, `reader-write:u:${uid}`, 90, 60);
  if (limited) return limited;

  const bodyRes = await readJsonBody(request, 4096);
  if ('response' in bodyRes) return bodyRes.response;
  const body = bodyRes.data;

  const bookSlug = typeof body.bookSlug === 'string' ? body.bookSlug.trim().toLowerCase() : '';
  const action = typeof body.action === 'string' ? body.action.trim().toLowerCase() : 'progress';
  if (!SLUG_PATTERN.test(bookSlug)) {
    return jsonNoStore({ ok: false, code: 'INVALID_BOOK_SLUG', message: 'Invalid book identifier.' }, 400);
  }

  const { db } = admin;
  const [policy, bookSnap, entSnap] = await Promise.all([
    loadAccessPolicy(db),
    db.collection('books').doc(bookSlug).get(),
    db.collection('users').doc(uid).collection('entitlements').doc(bookSlug).get(),
  ]);
  const book = bookSnap.data();
  const ent = entSnap.data();
  const hasPaidEntitlement = Boolean(entSnap.exists && ent?.status === 'active' && !ent?.revokedAt);

  const decision = resolveReadAccessDecision({
    bookData: book,
    policy,
    uid,
    role,
    hasPaidEntitlement,
  });

  if (!decision.allowed) {
    return jsonNoStore(
      {
        ok: false,
        code: decision.code || 'ENTITLEMENT_REQUIRED',
        message: decision.message || 'Access denied for this story.',
      },
      403,
    );
  }

  const totalPages = Math.max(1, Number(book?.totalPages || 27));
  const nowIso = new Date().toISOString();
  const todayKey = nowIso.slice(0, 10);

  if (action === 'library-add') {
    const libRef = db.collection('users').doc(uid).collection('library').doc(bookSlug);
    await libRef.set(
      {
        bookId: bookSlug,
        bookSlug,
        accessType: hasPaidEntitlement ? 'paid' : policy.freeLaunchMode ? 'free_launch' : 'free_book',
        addedAt: nowIso,
        lastOpenedAt: nowIso,
      },
      { merge: true },
    );
    return jsonNoStore({ ok: true, bookSlug, addedToLibrary: true }, 200);
  }

  if (action === 'bookmark') {
    const pageNumber = Number(body.pageNumber);
    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > totalPages) {
      return jsonNoStore({ ok: false, code: 'INVALID_PAGE', message: 'Valid pageNumber required.' }, 400);
    }
    const bookmarkId = `${bookSlug}_${pageNumber}`;
    const bmRef = db.collection('users').doc(uid).collection('bookmarks').doc(bookmarkId);
    const bmSnap = await bmRef.get();
    if (bmSnap.exists) {
      await bmRef.delete();
      return jsonNoStore({ ok: true, bookmarked: false, pageNumber }, 200);
    }
    await bmRef.set({
      bookId: bookSlug,
      bookSlug,
      pageNumber,
      createdAt: nowIso,
    });
    return jsonNoStore({ ok: true, bookmarked: true, pageNumber }, 200);
  }

  // action === 'progress'
  const pageNum = Number(body.pageNumber);
  if (!Number.isInteger(pageNum) || pageNum < 1 || pageNum > totalPages) {
    return jsonNoStore({ ok: false, code: 'INVALID_PAGE', message: 'Valid pageNumber required.' }, 400);
  }
  const addSecondsRaw = Number(body.addReadingSeconds || 0);
  const addSeconds =
    Number.isFinite(addSecondsRaw) && addSecondsRaw > 0
      ? Math.min(600, Math.floor(addSecondsRaw))
      : 0;

  const progRef = db.collection('users').doc(uid).collection('readingProgress').doc(bookSlug);
  await db.runTransaction(async (tx) => {
    const progSnap = await tx.get(progRef);
    const prev = progSnap.exists ? progSnap.data() : undefined;
    const prevMax = Number(prev?.maxPageReached || prev?.lastPage || 1);
    const nextMax = Math.max(prevMax, pageNum);
    const prevSeconds = Number(prev?.readingSeconds || 0);
    const nextSeconds = Math.min(864000, prevSeconds + addSeconds);
    const prevDate = typeof prev?.lastReadDate === 'string' ? prev.lastReadDate : '';
    const prevSessions = Number(prev?.sessionsCount || 0);
    const nextSessions = prevDate === todayKey && prevSessions > 0 ? prevSessions : prevSessions + 1;

    tx.set(
      progRef,
      {
        bookId: bookSlug,
        bookSlug,
        lastPage: pageNum,
        totalPages,
        maxPageReached: nextMax,
        readingSeconds: nextSeconds,
        sessionsCount: nextSessions,
        lastReadDate: todayKey,
        completedAt: pageNum >= totalPages ? (prev?.completedAt ?? nowIso) : (prev?.completedAt ?? null),
        updatedAt: nowIso,
      },
      { merge: true },
    );

    if (decision.isFreeAccess && !prev) {
      const libRef = db.collection('users').doc(uid).collection('library').doc(bookSlug);
      tx.set(
        libRef,
        {
          bookId: bookSlug,
          bookSlug,
          accessType: policy.freeLaunchMode ? 'free_launch' : 'free_book',
          addedAt: nowIso,
          lastOpenedAt: nowIso,
        },
        { merge: true },
      );
    }
  });

  return jsonNoStore({ ok: true, bookSlug, lastPage: pageNum, totalPages }, 200);
}
