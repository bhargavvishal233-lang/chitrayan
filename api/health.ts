import { loadAccessPolicy, normalizeAccessPolicy } from './_lib/accessControl.js';
import { hasFirebaseServerConfig, getFirebaseServerConfig, getFirebaseAdmin, jsonNoStore } from './_lib/firebaseAdmin.js';
import {
  getRazorpayEnvConfig,
  isRazorpayConfigured,
  isRazorpayWebhookConfigured,
} from './_lib/razorpayClient.js';

export async function GET(_request: Request): Promise<Response> {
  try {
    const firebaseConfigured = hasFirebaseServerConfig();
    const fbCfg = getFirebaseServerConfig();
    const razorpayConfigured = isRazorpayConfigured();
    const webhookConfigured = isRazorpayWebhookConfigured();
    const rzpEnv = getRazorpayEnvConfig();
    const policy = firebaseConfigured
      ? await loadAccessPolicy(getFirebaseAdmin().db)
      : normalizeAccessPolicy(null);

    return jsonNoStore(
      {
        ok: true,
        service: 'chitrayan-api',
        provider: 'firebase',
        firebaseConfigured,
        emulatorMode: fbCfg.isEmulator,
        razorpayConfigured,
        webhookConfigured,
        razorpayMode: razorpayConfigured ? rzpEnv.mode : 'unconfigured',
        freeLaunchMode: policy.freeLaunchMode,
        freeLaunchSource: policy.freeLaunchSource,
        requireRegistrationForFullRead: policy.requireRegistrationForFullRead,
        freeAccessEndingNotice: policy.freeAccessEndingNotice,
        paymentsActive: !policy.freeLaunchMode && razorpayConfigured,
        timestampIso: new Date().toISOString(),
      },
      200,
    );
  } catch (err) {
    console.error('[api/health] unexpected error', err);
    return jsonNoStore({ ok: false, code: 'HEALTH_CHECK_ERROR' }, 500);
  }
}
