import crypto from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import {
  isBookCurrentlyFree,
  loadAccessPolicy,
  normalizeAccessPolicy,
} from './_lib/accessControl.js';
import { evaluateCouponForUser } from './_lib/couponsHelper.js';
import {
  enforceCorsAndCsrf,
  enforceRateLimit,
  getClientIp,
  getFirebaseAdmin,
  handleCorsPreflight,
  hasFirebaseServerConfig,
  jsonNoStore,
  readJsonBody,
  requireAuthUser,
  sanitizePlainText,
  SLUG_PATTERN,
} from './_lib/firebaseAdmin.js';
import { DEFAULT_SITE_CONTENT } from './_lib/siteContentDefaults.js';

const ALLOWED_EVENTS = new Set([
  'book_view',
  'preview_start',
  'preview_complete',
  'wishlist_add',
  'checkout_start',
  'purchase_success',
  'reading_progress',
  'book_complete',
  'guest_registration',
]);

function resolveAction(request: Request): string {
  const url = new URL(request.url, 'http://localhost');
  const explicit = (url.searchParams.get('action') || '').trim().toLowerCase();
  if (explicit) return explicit;
  const segments = url.pathname.split('/').filter(Boolean);
  return (segments[segments.length - 1] || '').toLowerCase();
}

export async function OPTIONS(request: Request): Promise<Response> {
  return handleCorsPreflight(request);
}

export async function GET(request: Request): Promise<Response> {
  const corsErr = enforceCorsAndCsrf(request);
  if (corsErr) return corsErr;
  const action = resolveAction(request);

  if (action === 'site-content') {
    if (!hasFirebaseServerConfig()) {
      const defPolicy = normalizeAccessPolicy(null);
      return jsonNoStore(
        {
          ok: true,
          content: {
            ...DEFAULT_SITE_CONTENT,
            freeLaunchMode: defPolicy.freeLaunchMode,
            requireRegistrationForFullRead: defPolicy.requireRegistrationForFullRead,
            freeAccessEndingNotice: defPolicy.freeAccessEndingNotice,
          },
          source: 'defaults',
        },
        200,
      );
    }
    try {
      const admin = getFirebaseAdmin();
      const [snap, policy] = await Promise.all([
        admin.db.collection('siteContent').doc('global').get(),
        loadAccessPolicy(admin.db),
      ]);
      const data = snap.exists ? (snap.data() as Record<string, unknown>) : {};
      return jsonNoStore(
        {
          ok: true,
          content: {
            ...DEFAULT_SITE_CONTENT,
            ...data,
            freeLaunchMode: policy.freeLaunchMode,
            requireRegistrationForFullRead: policy.requireRegistrationForFullRead,
            freeAccessEndingNotice: policy.freeAccessEndingNotice,
          },
          source: snap.exists ? 'firestore' : 'defaults',
        },
        200,
      );
    } catch {
      const defPolicy = normalizeAccessPolicy(null);
      return jsonNoStore(
        {
          ok: true,
          content: {
            ...DEFAULT_SITE_CONTENT,
            freeLaunchMode: defPolicy.freeLaunchMode,
            requireRegistrationForFullRead: defPolicy.requireRegistrationForFullRead,
            freeAccessEndingNotice: defPolicy.freeAccessEndingNotice,
          },
          source: 'defaults',
        },
        200,
      );
    }
  }

  if (action === 'reviews') {
    const reqUrl = new URL(request.url, 'http://localhost');
    const bookSlug = (reqUrl.searchParams.get('bookSlug') || '').trim().toLowerCase();
    if (!hasFirebaseServerConfig()) {
      return jsonNoStore({ ok: true, reviews: [], averageRating: null, totalReviews: 0 }, 200);
    }
    try {
      const admin = getFirebaseAdmin();
      const q = bookSlug && SLUG_PATTERN.test(bookSlug)
        ? admin.db.collection('reviews').where('bookSlug', '==', bookSlug).limit(100)
        : admin.db.collection('reviews').where('status', '==', 'approved').limit(100);
      const snap = await q.get();
      const reviews = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as Record<string, unknown>)
        .filter((r) => r.status === 'approved')
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        .slice(0, 50);
      const total = reviews.length;
      const sum = reviews.reduce((acc, r) => acc + Number((r as Record<string, unknown>).rating || 0), 0);
      return jsonNoStore(
        {
          ok: true,
          reviews,
          totalReviews: total,
          averageRating: total > 0 ? Number((sum / total).toFixed(1)) : null,
        },
        200,
      );
    } catch {
      return jsonNoStore({ ok: true, reviews: [], averageRating: null, totalReviews: 0 }, 200);
    }
  }

  return jsonNoStore({ ok: false, code: 'UNKNOWN_STORE_ACTION', message: 'Not found.' }, 404);
}

export async function POST(request: Request): Promise<Response> {
  const corsErr = enforceCorsAndCsrf(request);
  if (corsErr) return corsErr;
  const action = resolveAction(request);

  if (!hasFirebaseServerConfig()) {
    if (action === 'analytics') {
      return jsonNoStore({ ok: true, recorded: false }, 202);
    }
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend offline.' }, 503);
  }

  const admin = getFirebaseAdmin();

  if (action === 'analytics') {
    const ip = getClientIp(request);
    const limited = await enforceRateLimit(admin.db, `analytics:ip:${ip}`, 90, 60);
    if (limited) return limited;

    const bodyRes = await readJsonBody(request, 2048);
    if ('response' in bodyRes) return bodyRes.response;
    const body = bodyRes.data;

    const eventType = typeof body.eventType === 'string' ? body.eventType.trim() : '';
    const bookSlug = typeof body.bookSlug === 'string' ? body.bookSlug.trim().toLowerCase() : 'global';
    const sessionKey = sanitizePlainText(body.sessionKey, 64) || 'anon';
    if (!ALLOWED_EVENTS.has(eventType)) {
      return jsonNoStore({ ok: false, code: 'INVALID_EVENT', message: 'Unsupported analytics event.' }, 400);
    }
    if (bookSlug !== 'global' && !SLUG_PATTERN.test(bookSlug)) {
      return jsonNoStore({ ok: false, code: 'INVALID_BOOK_SLUG', message: 'Invalid book slug.' }, 400);
    }

    const now = new Date();
    const dayKey = now.toISOString().slice(0, 10);
    const anonHash = crypto
      .createHash('sha256')
      .update(`${ip}:${sessionKey}`)
      .digest('hex')
      .slice(0, 16);

    const dailyRef = admin.db.collection('analyticsDaily').doc(dayKey);
    const eventRef = admin.db.collection('analyticsEvents').doc(crypto.randomUUID());

    await admin.db.runTransaction(async (tx) => {
      const dailySnap = await tx.get(dailyRef);
      const existing = dailySnap.exists ? (dailySnap.data() as Record<string, unknown>) : {};
      const counts = (existing.counts as Record<string, number>) ?? {};
      const byBook = (existing.byBook as Record<string, Record<string, number>>) ?? {};
      const bookCounts = byBook[bookSlug] ?? {};
      const seenHashes = (existing.seenHashes as Record<string, number>) ?? {};

      // Deduplicate identical (anonHash, eventType, bookSlug) per day to preserve Spark writes.
      const dedupeKey = `${eventType}:${bookSlug}:${anonHash}`;
      const isDedupeEvent =
        eventType === 'book_view' ||
        eventType === 'preview_start' ||
        eventType === 'preview_complete' ||
        eventType === 'guest_registration' ||
        eventType === 'reading_progress';

      if (isDedupeEvent && seenHashes[dedupeKey]) {
        return;
      }

      counts[eventType] = Number(counts[eventType] || 0) + 1;
      bookCounts[eventType] = Number(bookCounts[eventType] || 0) + 1;
      byBook[bookSlug] = bookCounts;

      if (isDedupeEvent && Object.keys(seenHashes).length < 4000) {
        seenHashes[dedupeKey] = 1;
      }

      tx.set(
        dailyRef,
        {
          dayKey,
          counts,
          byBook,
          seenHashes,
          updatedAt: now.toISOString(),
        },
        { merge: true },
      );

      // Avoid writing redundant event documents for granular reading_progress on Spark plan.
      if (eventType !== 'reading_progress') {
        tx.set(eventRef, {
          eventType,
          bookSlug,
          anonHash,
          createdAt: now.toISOString(),
        });
      }
    });

    return jsonNoStore({ ok: true, recorded: true }, 201);
  }

  if (action === 'library-add') {
    const authRes = await requireAuthUser(request, admin);
    if ('response' in authRes) return authRes.response;
    const { uid } = authRes.ctx;

    const limited = await enforceRateLimit(admin.db, `lib-add:u:${uid}`, 30, 60);
    if (limited) return limited;

    const bodyRes = await readJsonBody(request, 2048);
    if ('response' in bodyRes) return bodyRes.response;
    const bookSlug = typeof bodyRes.data.bookSlug === 'string' ? bodyRes.data.bookSlug.trim().toLowerCase() : '';
    if (!SLUG_PATTERN.test(bookSlug)) {
      return jsonNoStore({ ok: false, code: 'INVALID_BOOK_SLUG', message: 'Valid bookSlug required.' }, 400);
    }

    const [policy, bookSnap, entSnap] = await Promise.all([
      loadAccessPolicy(admin.db),
      admin.db.collection('books').doc(bookSlug).get(),
      admin.db.collection('users').doc(uid).collection('entitlements').doc(bookSlug).get(),
    ]);
    const book = bookSnap.data();
    const ent = entSnap.data();
    const hasPaidEntitlement = Boolean(entSnap.exists && ent?.status === 'active' && !ent?.revokedAt);

    if (!bookSnap.exists || !book || book.published !== true || book.availability !== 'available') {
      return jsonNoStore({ ok: false, code: 'BOOK_UNAVAILABLE', message: 'Story is not available yet.' }, 404);
    }

    if (!hasPaidEntitlement && !isBookCurrentlyFree(book, policy)) {
      return jsonNoStore(
        { ok: false, code: 'ENTITLEMENT_REQUIRED', message: 'Purchase required to add this paid book.' },
        403,
      );
    }

    const nowIso = new Date().toISOString();
    await admin.db
      .collection('users')
      .doc(uid)
      .collection('library')
      .doc(bookSlug)
      .set(
        {
          bookId: bookSlug,
          bookSlug,
          accessType: hasPaidEntitlement ? 'paid' : policy.freeLaunchMode ? 'free_launch' : 'free_book',
          addedAt: nowIso,
          lastOpenedAt: nowIso,
        },
        { merge: true },
      );

    return jsonNoStore({ ok: true, bookSlug, added: true }, 200);
  }

  if (action === 'reviews') {
    const authRes = await requireAuthUser(request, admin);
    if ('response' in authRes) return authRes.response;
    const { uid, displayName } = authRes.ctx;

    const limited = await enforceRateLimit(admin.db, `review:u:${uid}`, 10, 300);
    if (limited) return limited;

    const bodyRes = await readJsonBody(request, 4096);
    if ('response' in bodyRes) return bodyRes.response;
    const body = bodyRes.data;

    const bookSlug = typeof body.bookSlug === 'string' ? body.bookSlug.trim().toLowerCase() : '';
    const rating = Number(body.rating);
    const comment = sanitizePlainText(body.comment, 800);

    if (!SLUG_PATTERN.test(bookSlug) || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      return jsonNoStore(
        { ok: false, code: 'INVALID_REVIEW', message: 'Valid bookSlug and integer rating (1–5) required.' },
        400,
      );
    }
    if (comment.length < 4) {
      return jsonNoStore(
        { ok: false, code: 'COMMENT_TOO_SHORT', message: 'Review comment must be at least 4 characters.' },
        400,
      );
    }

    const bookSnap = await admin.db.collection('books').doc(bookSlug).get();
    if (!bookSnap.exists) {
      return jsonNoStore({ ok: false, code: 'BOOK_NOT_FOUND', message: 'Book not found.' }, 404);
    }

    const reviewId = `${bookSlug}__${uid}`;
    const nowIso = new Date().toISOString();
    const payload = {
      id: reviewId,
      bookSlug,
      uid,
      authorName: sanitizePlainText(displayName, 80) || 'Reader',
      rating,
      comment,
      status: 'pending',
      adminReply: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await admin.db.collection('reviews').doc(reviewId).set(payload, { merge: true });
    return jsonNoStore({ ok: true, review: payload }, 201);
  }

  if (action === 'coupon-preview') {
    const authRes = await requireAuthUser(request, admin);
    if ('response' in authRes) return authRes.response;
    const { uid } = authRes.ctx;

    const limited = await enforceRateLimit(admin.db, `coupon-prev:u:${uid}`, 20, 60);
    if (limited) return limited;

    const bodyRes = await readJsonBody(request, 2048);
    if ('response' in bodyRes) return bodyRes.response;
    const body = bodyRes.data;

    const bookSlug = typeof body.bookSlug === 'string' ? body.bookSlug.trim().toLowerCase() : '';
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    if (!SLUG_PATTERN.test(bookSlug)) {
      return jsonNoStore({ ok: false, code: 'INVALID_BOOK_SLUG', message: 'Invalid book slug.' }, 400);
    }

    const [policy, bookSnap] = await Promise.all([
      loadAccessPolicy(admin.db),
      admin.db.collection('books').doc(bookSlug).get(),
    ]);
    if (policy.freeLaunchMode) {
      return jsonNoStore(
        { ok: false, code: 'FREE_LAUNCH_MODE_ACTIVE', message: 'Discount coupons are paused while all books are free.' },
        409,
      );
    }
    const book = bookSnap.data();
    if (!bookSnap.exists || !book || book.availability !== 'available' || !book.pricePaise) {
      return jsonNoStore({ ok: false, code: 'BOOK_NOT_FOR_SALE', message: 'Book not available for checkout.' }, 404);
    }

    const result = await evaluateCouponForUser({
      db: admin.db,
      rawCode: code,
      uid,
      bookSlug,
      pricePaise: Number(book.pricePaise),
    });

    if (!result.valid) {
      return jsonNoStore(
        { ok: false, code: 'INVALID_COUPON', message: result.reason || 'Coupon invalid.', evaluation: result },
        400,
      );
    }

    return jsonNoStore({ ok: true, evaluation: result, incrementedCheck: FieldValue ? true : true }, 200);
  }

  return jsonNoStore({ ok: false, code: 'UNKNOWN_STORE_ACTION', message: 'Not found.' }, 404);
}
