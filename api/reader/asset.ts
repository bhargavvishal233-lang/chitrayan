import fs from 'node:fs/promises';
import path from 'node:path';
import { loadAccessPolicy, resolveReadAccessDecision } from '../_lib/accessControl.js';
import {
  ASSET_FILE_PATTERN,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  ID_PATTERN,
  jsonNoStore,
  parseAppRole,
  SLUG_PATTERN,
  verifyProtectedAssetSignature,
} from '../_lib/firebaseAdmin.js';

function getContentTypeForExt(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  if (ext === '.webp') return 'image/webp';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.pdf') return 'application/pdf';
  return 'application/octet-stream';
}

export async function GET(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend offline.' }, 503);
  }

  const reqUrl = new URL(request.url, 'http://localhost');
  const bookSlug = (reqUrl.searchParams.get('book') || '').trim().toLowerCase();
  const assetName = (reqUrl.searchParams.get('asset') || '').trim();
  const uid = (reqUrl.searchParams.get('uid') || '').trim();
  const mode = (reqUrl.searchParams.get('mode') || 'inline').trim();
  const exp = Number(reqUrl.searchParams.get('exp') || '0');
  const sig = (reqUrl.searchParams.get('sig') || '').trim();

  if (
    !SLUG_PATTERN.test(bookSlug) ||
    !ASSET_FILE_PATTERN.test(assetName) ||
    !ID_PATTERN.test(uid) ||
    (mode !== 'inline' && mode !== 'download')
  ) {
    return jsonNoStore({ ok: false, code: 'INVALID_ASSET_PARAMS', message: 'Invalid asset parameters.' }, 400);
  }

  if (
    !verifyProtectedAssetSignature({
      bookSlug,
      fileName: assetName,
      uid,
      mode,
      exp,
      sig,
    })
  ) {
    return jsonNoStore(
      { ok: false, code: 'INVALID_OR_EXPIRED_URL', message: 'Signed asset URL expired or invalid.' },
      403,
    );
  }

  let admin;
  try {
    admin = getFirebaseAdmin();
  } catch (err) {
    console.error('[api/reader/asset] firebase init error', err);
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend offline.' }, 503);
  }

  // Re-verify live entitlement or Free Launch Mode authorization on asset fetch.
  const isGuest = uid === 'guest';
  const [policy, bookSnap, userSnap, entSnap] = await Promise.all([
    loadAccessPolicy(admin.db),
    admin.db.collection('books').doc(bookSlug).get(),
    isGuest ? Promise.resolve(null) : admin.db.collection('users').doc(uid).get(),
    isGuest ? Promise.resolve(null) : admin.db.collection('users').doc(uid).collection('entitlements').doc(bookSlug).get(),
  ]);

  const userData = userSnap?.data();
  if (userData?.disabled === true) {
    return jsonNoStore({ ok: false, code: 'ACCOUNT_DISABLED', message: 'Account disabled.' }, 403);
  }

  const role = isGuest ? 'reader' : parseAppRole(userData?.role);
  const entData = entSnap?.data();
  const hasPaidEntitlement = Boolean(entSnap?.exists && entData?.status === 'active' && !entData?.revokedAt);

  const decision = resolveReadAccessDecision({
    bookData: bookSnap.exists ? (bookSnap.data() as Record<string, unknown>) : null,
    policy,
    uid: isGuest ? null : uid,
    role,
    hasPaidEntitlement,
  });

  if (!decision.allowed) {
    return jsonNoStore({ ok: false, code: decision.code || 'ENTITLEMENT_REQUIRED', message: 'Purchase required.' }, 403);
  }

  const rootDir = path.resolve(process.cwd(), 'server-assets', 'protected-books', bookSlug);
  const fullPath = path.resolve(rootDir, assetName);
  if (!fullPath.startsWith(rootDir + path.sep)) {
    return jsonNoStore({ ok: false, code: 'INVALID_PATH', message: 'Access denied.' }, 403);
  }

  try {
    const fileBytes = await fs.readFile(fullPath);
    const headers: Record<string, string> = {
      'Content-Type': getContentTypeForExt(assetName),
      'Cache-Control': 'private, no-store, no-cache, must-revalidate',
      Pragma: 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    };
    if (mode === 'download') {
      headers['Content-Disposition'] = `attachment; filename="${bookSlug}-${assetName}"`;
    }
    return new Response(new Uint8Array(fileBytes), { status: 200, headers });
  } catch (err) {
    console.error('[api/reader/asset] failed reading protected server file', {
      bookSlug,
      assetName,
      error: err instanceof Error ? err.message : String(err),
    });
    return jsonNoStore({ ok: false, code: 'ASSET_NOT_FOUND', message: 'Protected asset not found.' }, 404);
  }
}
