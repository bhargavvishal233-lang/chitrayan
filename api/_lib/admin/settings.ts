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
  const [settingsSnap, ownersSnap, staffSnap, storageCaps] = await Promise.all([
    admin.db.collection('siteContent').doc('settings').get(),
    admin.db.collection('users').where('role', '==', 'owner').get(),
    admin.db.collection('users').where('role', 'in', ['owner', 'admin', 'content_editor']).get().catch(() => ({ docs: [] })),
    getStorageCapabilities(),
  ]);

  const settingsData = settingsSnap.exists ? settingsSnap.data() : {};
  const razorpayEnv = getRazorpayEnvConfig();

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
        storeName: String(settingsData?.storeName || 'Chitrayan · चित्रायन'),
        maintenanceMode: Boolean(settingsData?.maintenanceMode),
        allowNewRegistrations: settingsData?.allowNewRegistrations !== false,
        defaultCurrency: 'INR',
        requireEmailVerificationForAdmin: true,
      },
      razorpayStatus: {
        configured: isRazorpayConfigured(),
        webhookConfigured: isRazorpayWebhookConfigured(),
        mode: razorpayEnv.mode,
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

  const existingSnap = await admin.db.collection('siteContent').doc('settings').get();
  const prevSettings = existingSnap.exists ? existingSnap.data() : {};

  const payload = {
    storeName: sanitizePlainText(body.storeName, 120) || 'Chitrayan · चित्रायन',
    maintenanceMode: Boolean(body.maintenanceMode),
    allowNewRegistrations: body.allowNewRegistrations !== false,
    updatedAt: new Date().toISOString(),
    updatedBy: uid,
  };

  await admin.db.collection('siteContent').doc('settings').set(payload, { merge: true });
  await writeAuditLog(admin.db, {
    actorUid: uid,
    actorRole: role,
    action: 'admin.settings.update',
    targetCollection: 'siteContent',
    targetId: 'settings',
    previousValues: {
      storeName: prevSettings?.storeName ?? 'Chitrayan · चित्रायन',
      maintenanceMode: Boolean(prevSettings?.maintenanceMode),
      allowNewRegistrations: prevSettings?.allowNewRegistrations !== false,
    },
    updatedValues: payload,
    result: 'success',
    details: payload,
  });

  return jsonNoStore({ ok: true, settings: payload }, 200);
}
