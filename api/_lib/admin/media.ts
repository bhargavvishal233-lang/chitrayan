import path from 'node:path';
import {
  ASSET_FILE_PATTERN,
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  jsonNoStore,
  readJsonBody,
  requireAdminUser,
  sanitizePlainText,
  writeAuditLog,
} from '../firebaseAdmin.js';
import {
  getStorageCapabilities,
  inspectBundledMediaFiles,
  writeRepoBundledAsset,
} from '../storageAdapter.js';

export async function GET(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }
  const admin = getFirebaseAdmin();
  const authRes = await requireAdminUser(request, admin, 'staff');
  if ('response' in authRes) return authRes.response;

  const { uid } = authRes.ctx;
  const limited = await enforceRateLimit(admin.db, `admin:media:${uid}`, 40, 60);
  if (limited) return limited;

  const [files, capabilities, metaSnap, booksSnap, siteSnap] = await Promise.all([
    inspectBundledMediaFiles(),
    getStorageCapabilities(),
    admin.db.collection('mediaAssets').get(),
    admin.db.collection('books').get(),
    admin.db.collection('siteContent').doc('global').get().catch(() => null),
  ]);

  const metaMap = new Map(metaSnap.docs.map((d) => [d.id, d.data() as Record<string, unknown>]));

  // Build referenced asset paths for unused-asset detection
  const referencedPaths = new Set<string>();
  const siteStr = siteSnap?.exists ? JSON.stringify(siteSnap.data()) : '';
  await Promise.all(
    booksSnap.docs.map(async (bDoc) => {
      const bData = bDoc.data();
      for (const f of ['coverImage', 'coverPortraitImage', 'heroImage', 'heroMobileImage', 'wishlistImage', 'shorelineImage']) {
        if (typeof bData[f] === 'string') referencedPaths.add(bData[f]);
      }
      if (Array.isArray(bData.gallery)) {
        for (const g of bData.gallery) {
          if (g && typeof g === 'object' && typeof (g as { src?: string }).src === 'string') {
            referencedPaths.add((g as { src: string }).src);
          }
        }
      }
      const [prevSnap, protSnap] = await Promise.all([
        admin.db.collection('books').doc(bDoc.id).collection('previewPages').get(),
        admin.db.collection('protectedBooks').doc(bDoc.id).collection('pages').get(),
      ]);
      for (const p of prevSnap.docs) {
        const pd = p.data();
        for (const f of ['imagePath', 'mobileImagePath', 'vignetteImagePath', 'secondaryImagePath']) {
          if (typeof pd[f] === 'string') referencedPaths.add(pd[f]);
        }
      }
      for (const p of protSnap.docs) {
        const pd = p.data();
        if (typeof pd.assetFileName === 'string') {
          referencedPaths.add(`server-assets/protected-books/${bDoc.id}/${pd.assetFileName}`);
        }
        if (typeof pd.vignetteImagePath === 'string') referencedPaths.add(pd.vignetteImagePath);
      }
    }),
  );

  // Detect SHA-256 duplicates across all disk files
  const shaCounts = new Map<string, number>();
  for (const f of files) {
    shaCounts.set(f.sha256, (shaCounts.get(f.sha256) ?? 0) + 1);
  }

  const enriched = files.map((f) => {
    const meta = metaMap.get(f.id);
    const used =
      referencedPaths.has(f.publicOrApiPath) ||
      siteStr.includes(f.publicOrApiPath) ||
      /^\/art\/(step-|collection-|empty-|state-|horizon-|scene-|library-|mobile-|motif-|wishlist-)/.test(
        f.publicOrApiPath,
      );
    return {
      ...f,
      altText: typeof meta?.altText === 'string' ? meta.altText : '',
      duplicateCount: shaCounts.get(f.sha256) ?? 1,
      isUnused: !used,
      updatedAt: typeof meta?.updatedAt === 'string' ? meta.updatedAt : null,
    };
  });

  return jsonNoStore(
    {
      ok: true,
      capabilities,
      assets: enriched,
      summary: {
        totalFiles: enriched.length,
        publicCount: enriched.filter((a) => a.tier === 'public').length,
        protectedCount: enriched.filter((a) => a.tier === 'protected').length,
        duplicateFilesCount: enriched.filter((a) => a.duplicateCount > 1).length,
        unusedCount: enriched.filter((a) => a.isUnused).length,
        totalBytes: enriched.reduce((s, a) => s + a.sizeBytes, 0),
      },
    },
    200,
  );
}

export async function POST(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }
  const admin = getFirebaseAdmin();
  const authRes = await requireAdminUser(request, admin, 'staff');
  if ('response' in authRes) return authRes.response;

  const { uid } = authRes.ctx;
  const limited = await enforceRateLimit(admin.db, `admin:media-write:${uid}`, 30, 60);
  if (limited) return limited;

  const bodyRes = await readJsonBody(request, 6_500_000);
  if ('response' in bodyRes) return bodyRes.response;
  const body = bodyRes.data;
  const nowIso = new Date().toISOString();

  if (body.action === 'update_metadata') {
    const assetId = sanitizePlainText(body.assetId, 160);
    const altText = sanitizePlainText(body.altText, 240);
    if (!assetId) {
      return jsonNoStore({ ok: false, code: 'INVALID_ASSET_ID', message: 'Asset ID required.' }, 400);
    }
    await admin.db.collection('mediaAssets').doc(assetId).set(
      { id: assetId, altText, updatedAt: nowIso, updatedBy: uid },
      { merge: true },
    );
    await writeAuditLog(admin.db, {
      actorUid: uid,
      action: 'admin.media.update_metadata',
      targetCollection: 'mediaAssets',
      targetId: assetId,
      details: { altText },
    });
    return jsonNoStore({ ok: true, assetId, altText }, 200);
  }

  // Local repo-backed upload / replacement
  const fileName = path.basename(String(body.fileName || '')).trim().toLowerCase();
  const tier = body.tier === 'protected' ? 'protected' : 'public';
  const folder = sanitizePlainText(body.folder, 80).toLowerCase() || 'samudra-ke-us-paar';
  const altText = sanitizePlainText(body.altText, 240);
  const rawB64 = typeof body.base64Data === 'string' ? body.base64Data.replace(/^data:[^;]+;base64,/, '') : '';

  if (!ASSET_FILE_PATTERN.test(fileName) || !rawB64) {
    return jsonNoStore(
      { ok: false, code: 'INVALID_MEDIA_PAYLOAD', message: 'Valid fileName and base64 file content required.' },
      400,
    );
  }

  const buffer = Buffer.from(rawB64, 'base64');
  const writeRes = await writeRepoBundledAsset({ tier, folder, fileName, buffer });
  if (!writeRes.ok) {
    return jsonNoStore({ ok: false, code: writeRes.code, message: writeRes.message }, 409);
  }

  await admin.db.collection('mediaAssets').doc(writeRes.file.id).set(
    {
      ...writeRes.file,
      altText,
      uploadedBy: uid,
      updatedAt: nowIso,
    },
    { merge: true },
  );

  await writeAuditLog(admin.db, {
    actorUid: uid,
    action: 'admin.media.upload',
    targetCollection: 'mediaAssets',
    targetId: writeRes.file.id,
    details: { tier, folder, fileName, sizeBytes: writeRes.file.sizeBytes, sha256: writeRes.file.sha256 },
  });

  return jsonNoStore({ ok: true, asset: { ...writeRes.file, altText } }, 201);
}
