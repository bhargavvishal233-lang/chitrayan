import crypto from 'node:crypto';
import {
  SAMUDRA_CHAPTERS_SEED,
  SAMUDRA_PREVIEW_PAGES_SEED,
  SAMUDRA_PROTECTED_PAGES_SEED,
} from '../catalogueSeed.js';
import {
  applySamudra27Migration,
  previewSamudra27Migration,
  rollbackSamudra27Migration,
  type StoryTextBlock,
} from '../samudra27Edition.js';
import {
  ASSET_FILE_PATTERN,
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  jsonNoStore,
  readJsonBody,
  requireAdminUser,
  sanitizePlainText,
  sanitizeSafeUrl,
  signProtectedAssetUrl,
  SLUG_PATTERN,
  writeAuditLog,
} from '../firebaseAdmin.js';
import { inspectBundledMediaFiles } from '../storageAdapter.js';

export interface StoryPageDraftItem {
  pageId: string;
  pageNumber: number;
  tier: 'preview' | 'protected';
  chapterId: string | null;
  chapterTitle: string;
  sectionLabel: string | null;
  hindiTitle: string;
  englishSubtitle: string | null;
  blocks: StoryTextBlock[];
  hindiText: string;
  englishText: string | null;
  characterName: string | null;
  characterDialogue: string | null;
  imagePath: string | null;
  previewUrl?: string | null;
  secondaryImagePath: string | null;
  assetFileName: string | null;
  pdfFileName: string | null;
  vignetteImagePath: string | null;
  altText: string;
  decorativeElement: 'none' | 'botanical' | 'swash' | 'tape' | 'waves';
  layout: 'classic-spread' | 'image-top' | 'dialogue-focus' | 'epilogue';
  typography: 'serif-balanced' | 'large-devanagari' | 'compact';
  audioAssetPath: string | null;
}

export interface ChapterItem {
  chapterId: string;
  order: number;
  title: string;
  hindiTitle: string;
  startPage: number;
  endPage: number;
}

function sanitizeStoryPage(raw: Record<string, unknown>, fallbackNum: number, samplePageCount: number): StoryPageDraftItem {
  const pageNum = Math.max(1, Math.min(200, Math.round(Number(raw.pageNumber || fallbackNum))));
  const pageId = `page-${String(pageNum).padStart(2, '0')}`;
  const tier: 'preview' | 'protected' =
    raw.tier === 'preview' || (raw.tier !== 'protected' && pageNum <= samplePageCount)
      ? 'preview'
      : 'protected';

  const deco = raw.decorativeElement;
  const decorativeElement: StoryPageDraftItem['decorativeElement'] =
    deco === 'botanical' || deco === 'swash' || deco === 'tape' || deco === 'waves' ? deco : 'none';

  const lay = raw.layout;
  const layout: StoryPageDraftItem['layout'] =
    lay === 'image-top' || lay === 'dialogue-focus' || lay === 'epilogue' ? lay : 'classic-spread';

  const typo = raw.typography;
  const typography: StoryPageDraftItem['typography'] =
    typo === 'large-devanagari' || typo === 'compact' ? typo : 'serif-balanced';

  const rawAsset = typeof raw.assetFileName === 'string' ? raw.assetFileName.trim() : '';
  const assetFileName = rawAsset && ASSET_FILE_PATTERN.test(rawAsset) ? rawAsset : tier === 'protected' ? `${pageId}.webp` : null;

  const blocks: StoryTextBlock[] = Array.isArray(raw.blocks)
    ? raw.blocks
        .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
        .map((b) => {
          const text = sanitizePlainText(b.text, 2000);
          const speaker = sanitizePlainText(b.speaker, 80);
          return speaker ? { text, speaker } : { text };
        })
        .filter((b) => b.text.length > 0)
        .slice(0, 30)
    : [];

  return {
    pageId,
    pageNumber: pageNum,
    tier,
    chapterId: sanitizePlainText(raw.chapterId, 64) || null,
    chapterTitle: sanitizePlainText(raw.chapterTitle, 120),
    sectionLabel: sanitizePlainText(raw.sectionLabel ?? raw.chapter, 80) || null,
    hindiTitle: sanitizePlainText(raw.hindiTitle, 160),
    englishSubtitle: sanitizePlainText(raw.englishSubtitle, 160) || null,
    blocks,
    hindiText: sanitizePlainText(raw.hindiText, 4000),
    englishText: sanitizePlainText(raw.englishText, 4000) || null,
    characterName: sanitizePlainText(raw.characterName, 80) || null,
    characterDialogue: sanitizePlainText(raw.characterDialogue, 1000) || null,
    imagePath: sanitizeSafeUrl(raw.imagePath),
    secondaryImagePath: sanitizeSafeUrl(raw.secondaryImagePath),
    assetFileName,
    pdfFileName: sanitizePlainText(raw.pdfFileName, 120) || null,
    vignetteImagePath: sanitizeSafeUrl(raw.vignetteImagePath),
    altText: sanitizePlainText(raw.altText, 240) || sanitizePlainText(raw.hindiTitle, 160),
    decorativeElement,
    layout,
    typography,
    audioAssetPath: sanitizeSafeUrl(raw.audioAssetPath),
  };
}

export async function GET(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }
  const admin = getFirebaseAdmin();
  const authRes = await requireAdminUser(request, admin, 'staff');
  if ('response' in authRes) return authRes.response;

  const reqUrl = new URL(request.url, 'http://localhost');
  const bookSlug = (reqUrl.searchParams.get('bookSlug') || 'samudra-ke-us-paar').trim().toLowerCase();
  if (!SLUG_PATTERN.test(bookSlug)) {
    return jsonNoStore({ ok: false, code: 'INVALID_BOOK_SLUG', message: 'Valid bookSlug required.' }, 400);
  }

  const { db } = admin;
  const { uid } = authRes.ctx;
  const [bookSnap, draftSnap, draftPagesSnap, chaptersSnap, prevSnap, protSnap, snapList, diskFiles] = await Promise.all([
    db.collection('books').doc(bookSlug).get(),
    db.collection('bookDrafts').doc(bookSlug).get(),
    db.collection('bookDrafts').doc(bookSlug).collection('storyPages').orderBy('pageNumber', 'asc').get(),
    db.collection('books').doc(bookSlug).collection('chapters').orderBy('order', 'asc').get(),
    db.collection('books').doc(bookSlug).collection('previewPages').orderBy('pageNumber', 'asc').get(),
    db.collection('protectedBooks').doc(bookSlug).collection('pages').orderBy('pageNumber', 'asc').get(),
    db.collection('bookVersions').doc(bookSlug).collection('snapshots').orderBy('createdAt', 'desc').limit(15).get().catch(() => null),
    inspectBundledMediaFiles().catch(() => []),
  ]);

  const protectedOnDisk = new Set(
    diskFiles.filter((f) => f.tier === 'protected' && f.folder === bookSlug).map((f) => f.fileName),
  );

  const samplePageCount = Number(bookSnap.data()?.samplePageCount ?? 3);
  const publishedPages: StoryPageDraftItem[] = [
    ...prevSnap.docs.map((d) => sanitizeStoryPage({ ...d.data(), tier: 'preview' }, Number(d.data().pageNumber || 1), samplePageCount)),
    ...protSnap.docs.map((d) => sanitizeStoryPage({ ...d.data(), tier: 'protected' }, Number(d.data().pageNumber || 4), samplePageCount)),
  ].sort((a, b) => a.pageNumber - b.pageNumber);

  const fallbackSeeded: StoryPageDraftItem[] =
    publishedPages.length > 0 || bookSlug !== 'samudra-ke-us-paar'
      ? publishedPages
      : [
          ...SAMUDRA_PREVIEW_PAGES_SEED.map((p) => sanitizeStoryPage({ ...p, tier: 'preview' }, p.pageNumber, 3)),
          ...SAMUDRA_PROTECTED_PAGES_SEED.map((p) => sanitizeStoryPage({ ...p, tier: 'protected' }, p.pageNumber, 3)),
        ];

  const basePages =
    !draftPagesSnap.empty
      ? draftPagesSnap.docs.map((d) => sanitizeStoryPage(d.data() as Record<string, unknown>, 1, samplePageCount))
      : fallbackSeeded;

  const pages = basePages.map((p) => {
    const signedPreview =
      p.tier === 'protected' && p.assetFileName && protectedOnDisk.has(p.assetFileName)
        ? signProtectedAssetUrl({ bookSlug, fileName: p.assetFileName, uid, mode: 'inline', ttlSeconds: 300 })
        : null;
    return {
      ...p,
      previewUrl: signedPreview || p.imagePath || null,
    };
  });

  const chapters =
    !chaptersSnap.empty
      ? (chaptersSnap.docs.map((d) => d.data()) as ChapterItem[])
      : bookSlug === 'samudra-ke-us-paar'
        ? SAMUDRA_CHAPTERS_SEED
        : [];

  const snapshots = snapList
    ? snapList.docs.map((d) => {
        const s = d.data();
        return {
          snapshotId: d.id,
          createdAt: String(s.createdAt || ''),
          actorUid: String(s.actorUid || ''),
          reason: String(s.reason || 'publish'),
          pageCount: Number(s.pageCount || 0),
        };
      })
    : [];

  return jsonNoStore(
    {
      ok: true,
      bookSlug,
      book: bookSnap.exists ? { id: bookSnap.id, ...bookSnap.data() } : null,
      hasSavedDraft: draftSnap.exists && !draftPagesSnap.empty,
      draftMeta: draftSnap.exists ? draftSnap.data() : null,
      pages,
      chapters,
      snapshots,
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
  const limited = await enforceRateLimit(admin.db, `admin:story:${uid}`, 60, 60);
  if (limited) return limited;

  const bodyRes = await readJsonBody(request, 262144);
  if ('response' in bodyRes) return bodyRes.response;
  const body = bodyRes.data;

  const action = typeof body.action === 'string' ? body.action.trim() : 'save_draft';
  const bookSlug = typeof body.bookSlug === 'string' ? body.bookSlug.trim().toLowerCase() : '';
  if (!SLUG_PATTERN.test(bookSlug)) {
    return jsonNoStore({ ok: false, code: 'INVALID_BOOK_SLUG', message: 'Valid bookSlug required.' }, 400);
  }

  const { db } = admin;
  const bookRef = db.collection('books').doc(bookSlug);
  const bookSnap = await bookRef.get();
  if (!bookSnap.exists && action !== 'import_json') {
    return jsonNoStore({ ok: false, code: 'BOOK_NOT_FOUND', message: 'Book record does not exist.' }, 404);
  }
  const samplePageCount = Number(bookSnap.data()?.samplePageCount ?? 3);
  const nowIso = new Date().toISOString();

  if (action === 'preview_extended_samudra' || action === 'apply_extended_samudra' || action === 'rollback_extended_samudra') {
    if (bookSlug !== 'samudra-ke-us-paar') {
      return jsonNoStore({ ok: false, code: 'INVALID_TARGET', message: 'Extended migrator applies to samudra-ke-us-paar.' }, 400);
    }
    if (action === 'preview_extended_samudra') {
      const plan = await previewSamudra27Migration(db);
      return jsonNoStore({ ok: true, preview: plan }, 200);
    }
    if (action === 'rollback_extended_samudra') {
      const rb = await rollbackSamudra27Migration(db, uid);
      return jsonNoStore({ ok: true, rolledBack: true, restoredUsers: rb.restoredUsers }, 200);
    }

    const res = await applySamudra27Migration(db, uid);
    return jsonNoStore(
      {
        ok: true,
        appliedToDraft: true,
        pages: res.pages,
        chapters: res.chapters,
        migratedProgressCount: res.migratedProgressCount,
        migratedBookmarksCount: res.migratedBookmarksCount,
      },
      200,
    );
  }

  if (action === 'restore_snapshot') {
    const snapshotId = typeof body.snapshotId === 'string' ? body.snapshotId.trim() : '';
    if (!snapshotId) {
      return jsonNoStore({ ok: false, code: 'MISSING_SNAPSHOT_ID', message: 'snapshotId required.' }, 400);
    }
    const snapDoc = await db.collection('bookVersions').doc(bookSlug).collection('snapshots').doc(snapshotId).get();
    if (!snapDoc.exists) {
      return jsonNoStore({ ok: false, code: 'SNAPSHOT_NOT_FOUND', message: 'Version snapshot not found.' }, 404);
    }
    const snapData = snapDoc.data()!;
    const snapPages = Array.isArray(snapData.pages) ? snapData.pages : [];
    const snapChapters = Array.isArray(snapData.chapters) ? snapData.chapters : [];

    const existingDraftSnap = await db.collection('bookDrafts').doc(bookSlug).collection('storyPages').get();
    const batch = db.batch();
    for (const d of existingDraftSnap.docs) batch.delete(d.ref);
    batch.set(
      db.collection('bookDrafts').doc(bookSlug),
      { bookSlug, pageCount: snapPages.length, restoredFrom: snapshotId, updatedAt: nowIso, updatedBy: uid },
      { merge: true },
    );
    for (const rawP of snapPages) {
      const sanitized = sanitizeStoryPage(rawP as Record<string, unknown>, 1, samplePageCount);
      batch.set(db.collection('bookDrafts').doc(bookSlug).collection('storyPages').doc(sanitized.pageId), {
        ...sanitized,
        updatedAt: nowIso,
      });
    }
    await batch.commit();
    await writeAuditLog(db, {
      actorUid: uid,
      action: 'admin.story.restore_snapshot',
      targetCollection: `bookVersions/${bookSlug}/snapshots`,
      targetId: snapshotId,
      details: { pageCount: snapPages.length },
    });
    return jsonNoStore({ ok: true, restored: true, pages: snapPages, chapters: snapChapters }, 200);
  }

  // Validate pages array for save_draft, publish_draft, or import_json
  const rawPages = Array.isArray(body.pages) ? body.pages : [];
  if (rawPages.length === 0 || rawPages.length > 200) {
    return jsonNoStore(
      { ok: false, code: 'INVALID_STORY_PAGES', message: 'Provide between 1 and 200 valid story pages.' },
      400,
    );
  }

  const normalizedPages: StoryPageDraftItem[] = rawPages.map((p, idx) =>
    sanitizeStoryPage(
      p && typeof p === 'object' ? (p as Record<string, unknown>) : {},
      idx + 1,
      Number(body.samplePageCount ?? samplePageCount),
    ),
  );
  // Ensure consecutive unique page numbering 1..N when saving/reordering
  const reindexedPages = normalizedPages.map((p, idx) => {
    const num = action === 'import_json' ? p.pageNumber : idx + 1;
    const pid = `page-${String(num).padStart(2, '0')}`;
    const effSample = Number(body.samplePageCount ?? samplePageCount);
    const tier: 'preview' | 'protected' = num <= effSample ? 'preview' : 'protected';
    return {
      ...p,
      pageNumber: num,
      pageId: pid,
      tier,
      assetFileName: tier === 'protected' ? p.assetFileName || `${pid}.webp` : null,
      imagePath: tier === 'preview' ? p.imagePath || '/art/library-shoreline-hanuman.webp' : p.imagePath,
    };
  });

  const chaptersRaw = Array.isArray(body.chapters) ? body.chapters : [];
  const chapters: ChapterItem[] = chaptersRaw
    .map((c, idx) => {
      const obj = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
      return {
        chapterId: sanitizePlainText(obj.chapterId, 64) || `ch-${idx + 1}`,
        order: idx + 1,
        title: sanitizePlainText(obj.title, 120) || `Chapter ${idx + 1}`,
        hindiTitle: sanitizePlainText(obj.hindiTitle, 120),
        startPage: Math.max(1, Number(obj.startPage || 1)),
        endPage: Math.max(1, Number(obj.endPage || 1)),
      };
    })
    .slice(0, 60);

  if (action === 'save_draft' || action === 'import_json') {
    const existingDraftSnap = await db.collection('bookDrafts').doc(bookSlug).collection('storyPages').get();
    const nextIds = new Set(reindexedPages.map((p) => p.pageId));
    const batch = db.batch();
    for (const d of existingDraftSnap.docs) {
      if (!nextIds.has(d.id)) batch.delete(d.ref);
    }
    batch.set(
      db.collection('bookDrafts').doc(bookSlug),
      {
        bookSlug,
        pageCount: reindexedPages.length,
        updatedAt: nowIso,
        updatedBy: uid,
      },
      { merge: true },
    );
    for (const p of reindexedPages) {
      batch.set(db.collection('bookDrafts').doc(bookSlug).collection('storyPages').doc(p.pageId), {
        ...p,
        updatedAt: nowIso,
      });
    }
    for (const ch of chapters) {
      batch.set(db.collection('books').doc(bookSlug).collection('chapters').doc(ch.chapterId), {
        ...ch,
        updatedAt: nowIso,
      });
    }
    await batch.commit();

    await writeAuditLog(db, {
      actorUid: uid,
      action: action === 'import_json' ? 'admin.story.import_json' : 'admin.story.save_draft',
      targetCollection: `bookDrafts/${bookSlug}/storyPages`,
      targetId: bookSlug,
      details: { pageCount: reindexedPages.length, chaptersCount: chapters.length },
    });

    return jsonNoStore({ ok: true, pages: reindexedPages, chapters }, 200);
  }

  if (action === 'publish_draft') {
    const [oldPrev, oldProt, oldChaps] = await Promise.all([
      db.collection('books').doc(bookSlug).collection('previewPages').orderBy('pageNumber', 'asc').get(),
      db.collection('protectedBooks').doc(bookSlug).collection('pages').orderBy('pageNumber', 'asc').get(),
      db.collection('books').doc(bookSlug).collection('chapters').orderBy('order', 'asc').get(),
    ]);

    const snapshotId = `snap-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const prevAllPages = [
      ...oldPrev.docs.map((d) => ({ ...d.data(), tier: 'preview' })),
      ...oldProt.docs.map((d) => ({ ...d.data(), tier: 'protected' })),
    ];
    if (prevAllPages.length > 0) {
      await db
        .collection('bookVersions')
        .doc(bookSlug)
        .collection('snapshots')
        .doc(snapshotId)
        .set({
          snapshotId,
          bookSlug,
          reason: 'pre-publish-backup',
          actorUid: uid,
          pageCount: prevAllPages.length,
          pages: prevAllPages,
          chapters: oldChaps.docs.map((d) => d.data()),
          createdAt: nowIso,
        });
    }

    const previewList = reindexedPages.filter((p) => p.tier === 'preview');
    const protectedList = reindexedPages.filter((p) => p.tier === 'protected');
    const prevIds = new Set(previewList.map((p) => p.pageId));
    const protIds = new Set(protectedList.map((p) => p.pageId));
    const nextChIds = new Set(chapters.map((c) => c.chapterId));

    const batch = db.batch();
    for (const d of oldPrev.docs) {
      if (!prevIds.has(d.id)) batch.delete(d.ref);
    }
    for (const d of oldProt.docs) {
      if (!protIds.has(d.id)) batch.delete(d.ref);
    }
    for (const d of oldChaps.docs) {
      if (!nextChIds.has(d.id)) batch.delete(d.ref);
    }
    for (const ch of chapters) {
      batch.set(db.collection('books').doc(bookSlug).collection('chapters').doc(ch.chapterId), {
        ...ch,
        updatedAt: nowIso,
      });
    }

    for (const p of previewList) {
      batch.set(db.collection('books').doc(bookSlug).collection('previewPages').doc(p.pageId), {
        pageId: p.pageId,
        pageNumber: p.pageNumber,
        chapterId: p.chapterId,
        chapterTitle: p.chapterTitle || null,
        sectionLabel: p.sectionLabel,
        hindiTitle: p.hindiTitle,
        englishSubtitle: p.englishSubtitle,
        blocks: p.blocks,
        hindiText: p.hindiText,
        englishText: p.englishText,
        characterName: p.characterName,
        characterDialogue: p.characterDialogue,
        imagePath: p.imagePath || '/art/library-shoreline-hanuman.webp',
        secondaryImagePath: p.secondaryImagePath,
        mobileImagePath: p.imagePath || null,
        vignetteImagePath: p.vignetteImagePath,
        altText: p.altText,
        decorativeElement: p.decorativeElement,
        layout: p.layout,
        typography: p.typography,
        audioAssetPath: p.audioAssetPath,
        updatedAt: nowIso,
      });
    }

    for (const p of protectedList) {
      batch.set(db.collection('protectedBooks').doc(bookSlug).collection('pages').doc(p.pageId), {
        pageId: p.pageId,
        pageNumber: p.pageNumber,
        chapterId: p.chapterId,
        chapterTitle: p.chapterTitle || null,
        sectionLabel: p.sectionLabel,
        hindiTitle: p.hindiTitle,
        englishSubtitle: p.englishSubtitle,
        blocks: p.blocks,
        hindiText: p.hindiText,
        englishText: p.englishText,
        characterName: p.characterName,
        characterDialogue: p.characterDialogue,
        assetFileName: p.assetFileName || `${p.pageId}.webp`,
        secondaryImagePath: p.secondaryImagePath,
        pdfFileName: p.pdfFileName || `${bookSlug}.pdf`,
        vignetteImagePath: p.vignetteImagePath,
        altText: p.altText,
        decorativeElement: p.decorativeElement,
        layout: p.layout,
        typography: p.typography,
        audioAssetPath: p.audioAssetPath,
        updatedAt: nowIso,
      });
    }

    batch.set(
      bookRef,
      {
        totalPages: reindexedPages.length,
        samplePageCount: previewList.length,
        chaptersCount: chapters.length || undefined,
        updatedAt: nowIso,
      },
      { merge: true },
    );
    await batch.commit();

    await writeAuditLog(db, {
      actorUid: uid,
      action: 'admin.story.publish',
      targetCollection: `books/${bookSlug}`,
      targetId: bookSlug,
      details: { previewCount: previewList.length, protectedCount: protectedList.length },
    });

    return jsonNoStore(
      { ok: true, published: true, previewCount: previewList.length, protectedCount: protectedList.length },
      200,
    );
  }

  return jsonNoStore({ ok: false, code: 'UNKNOWN_STORY_ACTION', message: 'Invalid story builder action.' }, 400);
}
