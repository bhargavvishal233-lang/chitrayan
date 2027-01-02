import {
  isBookCurrentlyFree,
  loadAccessPolicy,
  normalizeAccessPolicy,
  normalizeBookAccessMode,
} from '../accessControl.js';
import {
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  jsonNoStore,
  parseAppRole,
  readJsonBody,
  requireAdminUser,
  requireOwner,
  requirePermission,
  sanitizePlainText,
  SLUG_PATTERN,
  writeAuditLog,
} from '../firebaseAdmin.js';
import {
  getRazorpayEnvConfig,
  isRazorpayConfigured,
  isRazorpayWebhookConfigured,
} from '../razorpayClient.js';
import { getStorageCapabilities } from '../storageAdapter.js';

export async function handleAuditLogsGet(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }
  const admin = getFirebaseAdmin();
  const authRes = await requirePermission(request, admin, 'auditLogs:read');
  if ('response' in authRes) return authRes.response;

  const reqUrl = new URL(request.url, 'http://localhost');
  const qText = (reqUrl.searchParams.get('q') || '').trim().toLowerCase();
  const limitNum = Math.min(200, Math.max(20, Number(reqUrl.searchParams.get('limit') || 100)));

  const snap = await admin.db
    .collection('auditLogs')
    .orderBy('createdAt', 'desc')
    .limit(limitNum)
    .get();

  const logs = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((entry) => {
      if (!qText) return true;
      return JSON.stringify(entry).toLowerCase().includes(qText);
    });

  return jsonNoStore({ ok: true, auditLogs: logs }, 200);
}

export async function GET(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }
  const admin = getFirebaseAdmin();
  const authRes = await requireAdminUser(request, admin, 'staff');
  if ('response' in authRes) return authRes.response;

  const { role } = authRes.ctx;
  const [settingsSnap, ownersSnap, staffSnap, booksSnap, storageCaps] = await Promise.all([
    admin.db.collection('siteContent').doc('settings').get(),
    admin.db.collection('users').where('role', '==', 'owner').get(),
    admin.db.collection('users').where('role', 'in', ['owner', 'admin', 'content_editor']).get().catch(() => ({ docs: [] })),
    admin.db.collection('books').get().catch(() => ({ docs: [] })),
    getStorageCapabilities(),
  ]);

  const settingsData = settingsSnap.exists ? (settingsSnap.data() as Record<string, unknown>) : null;
  const policy = normalizeAccessPolicy(settingsData);
  const razorpayEnv = getRazorpayEnvConfig();
  const razorpayConfigured = isRazorpayConfigured();

  const books = booksSnap.docs.map((d) => {
    const b = d.data() as Record<string, unknown>;
    return {
      slug: String(b.slug || d.id),
      title: String(b.title || d.id),
      hindiTitle: typeof b.hindiTitle === 'string' ? b.hindiTitle : null,
      availability: b.availability === 'available' ? 'available' : 'coming_soon',
      published: b.published === true,
      accessMode: normalizeBookAccessMode(b.accessMode),
      effectivelyFree: isBookCurrentlyFree(b, policy),
      pricePaise: typeof b.pricePaise === 'number' ? b.pricePaise : null,
      samplePageCount: Number(b.samplePageCount ?? 0),
      totalPages: Number(b.totalPages || 0),
    };
  });

  return jsonNoStore(
    {
      ok: true,
      viewerRole: role,
      ownerCount: ownersSnap.size,
      ownerSetupPending: ownersSnap.empty,
      ownerSetupCommand: 'npm run bootstrap:owner -- --uid <YOUR_VERIFIED_FIREBASE_UID>',
      staffAccounts:
        role === 'owner' || role === 'admin'
          ? staffSnap.docs.map((d) => ({
              uid: d.id,
              displayName: d.data().displayName || 'Staff',
              email: d.data().email || '',
              role: parseAppRole(d.data().role),
              emailVerified: Boolean(d.data().emailVerified),
              disabled: Boolean(d.data().disabled),
            }))
          : [],
      settings: {
        storeName: policy.storeName,
        maintenanceMode: policy.maintenanceMode,
        allowNewRegistrations: policy.allowNewRegistrations,
        freeLaunchMode: policy.freeLaunchMode,
        freeLaunchSource: policy.freeLaunchSource,
        requireRegistrationForFullRead: policy.requireRegistrationForFullRead,
        freeAccessEndingNotice: policy.freeAccessEndingNotice,
        defaultCurrency: 'INR',
        requireEmailVerificationForAdmin: true,
      },
      books,
      razorpayStatus: {
        configured: razorpayConfigured,
        webhookConfigured: isRazorpayWebhookConfigured(),
        mode: razorpayEnv.mode,
        paymentsActive: !policy.freeLaunchMode && razorpayConfigured,
      },
      securityPosture: {
        tokenRevocationCheck: true,
        recentAuthMaxAgeSeconds: 900,
        adminIdleTimeoutMinutes: 15,
        mfaEnforcedByServer: process.env.REQUIRE_ADMIN_MFA === 'true',
        mfaNote:
          'Firebase TOTP MFA requires Firebase Authentication with Identity Platform opt-in in Firebase Console (free Spark quota up to 3,000 DAU / 50,000 MAU without SMS fees). Recent authentication (15m auth_time) and verified-email checks remain strictly enforced right now.',
      },
      storageCapabilities: storageCaps,
    },
    200,
  );
}

export async function POST(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }
  const admin = getFirebaseAdmin();
  const authRes = await requireOwner(request, admin, {
    requireRecentAuth: true,
    maxAuthAgeSeconds: 900,
  });
  if ('response' in authRes) return authRes.response;

  const { uid, role } = authRes.ctx;
  const limited = await enforceRateLimit(admin.db, `admin:settings:${uid}`, 20, 60);
  if (limited) return limited;

  const bodyRes = await readJsonBody(request, 8192);
  if ('response' in bodyRes) return bodyRes.response;
  const body = bodyRes.data;

  // Owner-only individual book monetization controls (Free/Paid mode, INR price, preview pages).
  if (body.action === 'update_book_monetization') {
    const slug = typeof body.bookSlug === 'string' ? body.bookSlug.trim().toLowerCase() : '';
    if (!SLUG_PATTERN.test(slug)) {
      return jsonNoStore({ ok: false, code: 'INVALID_BOOK_SLUG', message: 'Valid bookSlug required.' }, 400);
    }
    const bookRef = admin.db.collection('books').doc(slug);
    const bookSnap = await bookRef.get();
    if (!bookSnap.exists) {
      return jsonNoStore({ ok: false, code: 'BOOK_NOT_FOUND', message: 'Book not found.' }, 404);
    }
    const existing = bookSnap.data() as Record<string, unknown>;
    const totalPages = Math.max(1, Number(existing.totalPages || 27));
    const accessMode = normalizeBookAccessMode(body.accessMode);
    const nextSampleCount =
      body.samplePageCount !== undefined
        ? Number(body.samplePageCount)
        : Number(existing.samplePageCount ?? 3);
    if (!Number.isInteger(nextSampleCount) || nextSampleCount < 0 || nextSampleCount > totalPages) {
      return jsonNoStore(
        { ok: false, code: 'INVALID_SAMPLE_COUNT', message: `Preview pages must be an integer 0–${totalPages}.` },
        400,
      );
    }
    const rawPricePaise =
      body.pricePaise !== undefined
        ? body.pricePaise === null || body.pricePaise === ''
          ? null
          : Number(body.pricePaise)
        : typeof existing.pricePaise === 'number'
          ? existing.pricePaise
          : null;
    if (
      rawPricePaise !== null &&
      (!Number.isInteger(rawPricePaise) || rawPricePaise < 100 || rawPricePaise > 1000000)
    ) {
      return jsonNoStore(
        { ok: false, code: 'INVALID_PRICE', message: 'Price must be an integer between ₹1 (100 paise) and ₹10,000.' },
        400,
      );
    }

    const nowIso = new Date().toISOString();
    const updatedBookPatch = {
      accessMode,
      pricePaise: rawPricePaise,
      samplePageCount: nextSampleCount,
      updatedAt: nowIso,
      monetizationUpdatedBy: uid,
    };
    await bookRef.set(updatedBookPatch, { merge: true });

    await writeAuditLog(admin.db, {
      actorUid: uid,
      actorRole: role,
      action: 'admin.monetization.book_update',
      targetCollection: 'books',
      targetId: slug,
      previousValues: {
        accessMode: existing.accessMode ?? 'default',
        pricePaise: existing.pricePaise ?? null,
        samplePageCount: existing.samplePageCount ?? 0,
      },
      updatedValues: {
        accessMode,
        pricePaise: rawPricePaise,
        samplePageCount: nextSampleCount,
      },
      result: 'success',
      details: updatedBookPatch,
    });

    return jsonNoStore({ ok: true, bookSlug: slug, ...updatedBookPatch }, 200);
  }

  const existingSnap = await admin.db.collection('siteContent').doc('settings').get();
  const prevSettingsRaw = existingSnap.exists ? (existingSnap.data() as Record<string, unknown>) : null;
  const prevPolicy = normalizeAccessPolicy(prevSettingsRaw);

  const nextFreeLaunch =
    typeof body.freeLaunchMode === 'boolean' ? body.freeLaunchMode : prevPolicy.freeLaunchMode;
  const nextRequireReg =
    typeof body.requireRegistrationForFullRead === 'boolean'
      ? body.requireRegistrationForFullRead
      : prevPolicy.requireRegistrationForFullRead;
  const nextEndingNotice =
    body.freeAccessEndingNotice !== undefined
      ? typeof body.freeAccessEndingNotice === 'string' && body.freeAccessEndingNotice.trim()
        ? sanitizePlainText(body.freeAccessEndingNotice, 300)
        : null
      : prevPolicy.freeAccessEndingNotice;

  const nowIso = new Date().toISOString();
  const payload = {
    storeName:
      body.storeName !== undefined
        ? sanitizePlainText(body.storeName, 120) || 'Chitrayan · चित्रायन'
        : prevPolicy.storeName,
    maintenanceMode:
      typeof body.maintenanceMode === 'boolean' ? body.maintenanceMode : prevPolicy.maintenanceMode,
    allowNewRegistrations:
      typeof body.allowNewRegistrations === 'boolean'
        ? body.allowNewRegistrations
        : prevPolicy.allowNewRegistrations,
    freeLaunchMode: nextFreeLaunch,
    requireRegistrationForFullRead: nextRequireReg,
    freeAccessEndingNotice: nextEndingNotice,
    updatedAt: nowIso,
    updatedBy: uid,
  };

  await Promise.all([
    admin.db.collection('siteContent').doc('settings').set(payload, { merge: true }),
    admin.db.collection('siteContent').doc('global').set(
      {
        freeLaunchMode: nextFreeLaunch,
        requireRegistrationForFullRead: nextRequireReg,
        freeAccessEndingNotice: nextEndingNotice,
        updatedAt: nowIso,
      },
      { merge: true },
    ),
  ]);

  // Verify live policy state explicitly after write
  const effectivePolicy = await loadAccessPolicy(admin.db);

  await writeAuditLog(admin.db, {
    actorUid: uid,
    actorRole: role,
    action: 'admin.settings.update',
    targetCollection: 'siteContent',
    targetId: 'settings',
    previousValues: {
      storeName: prevPolicy.storeName,
      maintenanceMode: prevPolicy.maintenanceMode,
      allowNewRegistrations: prevPolicy.allowNewRegistrations,
      freeLaunchMode: prevPolicy.freeLaunchMode,
      requireRegistrationForFullRead: prevPolicy.requireRegistrationForFullRead,
      freeAccessEndingNotice: prevPolicy.freeAccessEndingNotice,
    },
    updatedValues: payload,
    result: 'success',
    details: payload,
  });

  return jsonNoStore({ ok: true, settings: { ...payload, freeLaunchSource: effectivePolicy.freeLaunchSource } }, 200);
}
