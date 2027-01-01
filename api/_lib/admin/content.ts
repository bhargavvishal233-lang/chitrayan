import crypto from 'node:crypto';
import {
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  jsonNoStore,
  readJsonBody,
  requireAdminUser,
  sanitizePlainText,
  sanitizeSafeUrl,
  SLUG_PATTERN,
  writeAuditLog,
} from '../firebaseAdmin.js';
import {
  type CollectionDisplayConfig,
  DEFAULT_SITE_CONTENT,
  type SiteContentConfig,
} from '../siteContentDefaults.js';

function sanitizeSiteContent(raw: Record<string, unknown>, base: SiteContentConfig): SiteContentConfig {
  const featuredSlug =
    typeof raw.featuredBookSlug === 'string' && SLUG_PATTERN.test(raw.featuredBookSlug.trim().toLowerCase())
      ? raw.featuredBookSlug.trim().toLowerCase()
      : base.featuredBookSlug;

  const collections: CollectionDisplayConfig[] = Array.isArray(raw.collections)
    ? raw.collections
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .map((c) => {
          const id: CollectionDisplayConfig['id'] =
            c.id === 'Mahabharata' ? 'Mahabharata' : c.id === 'Krishna' ? 'Krishna' : 'Ramayana';
          return {
            id,
            title: sanitizePlainText(c.title, 60) || id,
            description: sanitizePlainText(c.description, 200),
            image: sanitizeSafeUrl(c.image) || `/art/collection-${id.toLowerCase()}.webp`,
          };
        })
        .slice(0, 3)
    : base.collections;

  const recommendedBookSlugs = Array.isArray(raw.recommendedBookSlugs)
    ? raw.recommendedBookSlugs
        .map((s) => String(s).trim().toLowerCase())
        .filter((s) => SLUG_PATTERN.test(s))
        .slice(0, 12)
    : base.recommendedBookSlugs;

  const featuredIllustrations = Array.isArray(raw.featuredIllustrations)
    ? raw.featuredIllustrations
        .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
        .map((x, idx) => ({
          id: sanitizePlainText(x.id, 40) || `ill-${idx + 1}`,
          title: sanitizePlainText(x.title, 80) || 'Artwork',
          image: sanitizeSafeUrl(x.image) || '/art/scene-lanka.webp',
          caption: sanitizePlainText(x.caption, 200),
        }))
        .slice(0, 8)
    : base.featuredIllustrations;

  const faqs = Array.isArray(raw.faqs)
    ? raw.faqs
        .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'))
        .map((f, idx) => ({
          id: sanitizePlainText(f.id, 40) || `faq-${idx + 1}`,
          question: sanitizePlainText(f.question, 180),
          answer: sanitizePlainText(f.answer, 1200),
        }))
        .filter((f) => f.question && f.answer)
        .slice(0, 20)
    : base.faqs;

  const rawSocial = (raw.socialLinks && typeof raw.socialLinks === 'object' ? raw.socialLinks : {}) as Record<
    string,
    unknown
  >;

  return {
    featuredBookSlug: featuredSlug,
    heroEyebrowOverride:
      raw.heroEyebrowOverride !== undefined
        ? sanitizePlainText(raw.heroEyebrowOverride, 100) || null
        : base.heroEyebrowOverride,
    heroSubtitleOverride:
      raw.heroSubtitleOverride !== undefined
        ? sanitizePlainText(raw.heroSubtitleOverride, 160) || null
        : base.heroSubtitleOverride,
    announcementEnabled:
      raw.announcementEnabled !== undefined ? Boolean(raw.announcementEnabled) : base.announcementEnabled,
    announcementText:
      raw.announcementText !== undefined
        ? sanitizePlainText(raw.announcementText, 240)
        : base.announcementText,
    announcementLink:
      raw.announcementLink !== undefined
        ? sanitizeSafeUrl(raw.announcementLink, false) ||
          (typeof raw.announcementLink === 'string' && raw.announcementLink.startsWith('/')
            ? raw.announcementLink.slice(0, 160)
            : null)
        : base.announcementLink,
    collections: collections.length > 0 ? collections : base.collections,
    recommendedBookSlugs,
    featuredIllustrations,
    faqs,
    supportEmail: sanitizePlainText(raw.supportEmail, 160) || base.supportEmail,
    aboutHeading: sanitizePlainText(raw.aboutHeading, 200) || base.aboutHeading,
    aboutBody: sanitizePlainText(raw.aboutBody, 2000) || base.aboutBody,
    socialLinks: {
      instagram: sanitizeSafeUrl(rawSocial.instagram, false) || '',
      youtube: sanitizeSafeUrl(rawSocial.youtube, false) || '',
      x: sanitizeSafeUrl(rawSocial.x, false) || '',
    },
  };
}

export async function GET(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }
  const admin = getFirebaseAdmin();
  const authRes = await requireAdminUser(request, admin, 'staff');
  if ('response' in authRes) return authRes.response;

  const [globalSnap, draftSnap, historySnap] = await Promise.all([
    admin.db.collection('siteContent').doc('global').get(),
    admin.db.collection('siteContent').doc('draft').get(),
    admin.db
      .collection('siteContentHistory')
      .orderBy('createdAt', 'desc')
      .limit(15)
      .get()
      .catch(() => ({ docs: [] })),
  ]);

  const published: SiteContentConfig = globalSnap.exists
    ? { ...DEFAULT_SITE_CONTENT, ...(globalSnap.data() as Record<string, unknown>) }
    : DEFAULT_SITE_CONTENT;
  const draft: SiteContentConfig = draftSnap.exists
    ? { ...published, ...(draftSnap.data() as Record<string, unknown>) }
    : published;

  return jsonNoStore(
    {
      ok: true,
      published,
      draft,
      hasUnpublishedDraft: draftSnap.exists,
      history: historySnap.docs.map((d) => ({ id: d.id, ...d.data() })),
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
  const limited = await enforceRateLimit(admin.db, `admin:content:${uid}`, 30, 60);
  if (limited) return limited;

  const bodyRes = await readJsonBody(request, 65536);
  if ('response' in bodyRes) return bodyRes.response;
  const body = bodyRes.data;
  const action = typeof body.action === 'string' ? body.action.trim() : 'save_draft';
  const nowIso = new Date().toISOString();

  if (action === 'rollback') {
    const snapId = sanitizePlainText(body.snapshotId, 120);
    if (!snapId) {
      return jsonNoStore({ ok: false, code: 'INVALID_SNAPSHOT', message: 'snapshotId required.' }, 400);
    }
    const histSnap = await admin.db.collection('siteContentHistory').doc(snapId).get();
    if (!histSnap.exists || !histSnap.data()?.content) {
      return jsonNoStore({ ok: false, code: 'SNAPSHOT_NOT_FOUND', message: 'Content snapshot not found.' }, 404);
    }
    const restored = sanitizeSiteContent(histSnap.data()!.content as Record<string, unknown>, DEFAULT_SITE_CONTENT);
    await Promise.all([
      admin.db.collection('siteContent').doc('global').set({ ...restored, updatedAt: nowIso, updatedBy: uid }),
      admin.db.collection('siteContent').doc('draft').set({ ...restored, updatedAt: nowIso, updatedBy: uid }),
    ]);
    await writeAuditLog(admin.db, {
      actorUid: uid,
      action: 'admin.content.rollback',
      targetCollection: 'siteContent',
      targetId: 'global',
      details: { snapshotId: snapId },
    });
    return jsonNoStore({ ok: true, published: restored, draft: restored }, 200);
  }

  const [existingGlobalSnap, existingDraftSnap] = await Promise.all([
    admin.db.collection('siteContent').doc('global').get(),
    admin.db.collection('siteContent').doc('draft').get(),
  ]);
  const base: SiteContentConfig = {
    ...DEFAULT_SITE_CONTENT,
    ...(existingGlobalSnap.exists ? (existingGlobalSnap.data() as Record<string, unknown>) : {}),
    ...(existingDraftSnap.exists ? (existingDraftSnap.data() as Record<string, unknown>) : {}),
  };
  const contentInput = (body.content && typeof body.content === 'object' ? body.content : {}) as Record<
    string,
    unknown
  >;
  const sanitized = {
    ...sanitizeSiteContent(contentInput, base),
    updatedAt: nowIso,
    updatedBy: uid,
  };

  if (action === 'publish') {
    const snapId = `cms-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    await Promise.all([
      admin.db.collection('siteContent').doc('global').set(sanitized),
      admin.db.collection('siteContent').doc('draft').set(sanitized),
      admin.db.collection('siteContentHistory').doc(snapId).set({
        id: snapId,
        actorUid: uid,
        content: sanitized,
        createdAt: nowIso,
      }),
    ]);
    await writeAuditLog(admin.db, {
      actorUid: uid,
      action: 'admin.content.publish',
      targetCollection: 'siteContent',
      targetId: 'global',
      details: { snapId, featuredBookSlug: sanitized.featuredBookSlug },
    });
    return jsonNoStore({ ok: true, published: sanitized, draft: sanitized }, 200);
  }

  await admin.db.collection('siteContent').doc('draft').set(sanitized);
  await writeAuditLog(admin.db, {
    actorUid: uid,
    action: 'admin.content.save_draft',
    targetCollection: 'siteContent',
    targetId: 'draft',
    details: { featuredBookSlug: sanitized.featuredBookSlug },
  });

  return jsonNoStore({ ok: true, draft: sanitized }, 200);
}
