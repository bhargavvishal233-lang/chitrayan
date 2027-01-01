import {
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  isOwnerRole,
  jsonNoStore,
  parseAppRole,
  readJsonBody,
  requireAdminUser,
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
  const authRes = await requireAdminUser(request, admin, 'admin');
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
  const authRes = await requireAdminUser(request, admin, 'admin');
  if ('response' in authRes) return authRes.response;

  const { uid, role } = authRes.ctx;
  if (!isOwnerRole(role)) {
    return jsonNoStore(
      {
        ok: false,
        code: 'OWNER_ROLE_REQUIRED',
        message: 'Only the Store Owner may update core store and security settings.',
      },
      403,
    );
  }

  const limited = await enforceRateLimit(admin.db, `admin:settings:${uid}`, 20, 60);
  if (limited) return limited;

  const bodyRes = await readJsonBody(request, 8192);
  if ('response' in bodyRes) return bodyRes.response;
  const body = bodyRes.data;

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
    action: 'admin.settings.update',
    targetCollection: 'siteContent',
    targetId: 'settings',
    details: payload,
  });

  return jsonNoStore({ ok: true, settings: payload }, 200);
}
