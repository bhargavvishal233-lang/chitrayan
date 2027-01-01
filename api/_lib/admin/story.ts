import { SAMUDRA_PREVIEW_PAGES_SEED, SAMUDRA_PROTECTED_PAGES_SEED } from '../catalogueSeed.js';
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
  hindiTitle: string;
  englishSubtitle: string | null;
  hindiText: string;
  englishText: string | null;
  characterName: string | null;
  characterDialogue: string | null;
  imagePath: string | null;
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

  return {
    pageId,
    pageNumber: pageNum,
    tier,
    chapterId: sanitizePlainText(raw.chapterId, 64) || null,
    chapterTitle: sanitizePlainText(raw.chapterTitle, 120),
    hindiTitle: sanitizePlainText(raw.hindiTitle, 160),
    englishSubtitle: sanitizePlainText(raw.englishSubtitle, 160) || null,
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

function buildExtendedSamudraPreview(existingPages: StoryPageDraftItem[], diskAssets: Set<string>) {
  // Strictly preserve existing pages 1..8 unchanged; add/align 9..26 Lanka placeholders & 27 Ram Setu epilogue.
  const preservedFirst8 = existingPages
    .filter((p) => p.pageNumber >= 1 && p.pageNumber <= 8)
    .sort((a, b) => a.pageNumber - b.pageNumber);

  const lankaChapters = Array.from({ length: 18 }, (_, i) => {
    const pageNumber = 9 + i;
    const pageId = `page-${String(pageNumber).padStart(2, '0')}`;
    const existing = existingPages.find((p) => p.pageNumber === pageNumber);
    const assetName = `${pageId}.webp`;
    return {
      pageNumber,
      pageId,
      tier: 'protected' as const,
      chapterTitle: existing?.chapterTitle || `Lanka Chapter — Page ${pageNumber}`,
      hindiTitle: existing?.hindiTitle || `लंका अध्याय · पृष्ठ ${pageNumber}`,
      englishSubtitle: existing?.englishSubtitle || `Crossing & Lanka Sequence (${pageNumber})`,
      hindiText: existing?.hindiText || '',
      assetFileName: existing?.assetFileName || assetName,
      assetPresentOnDisk: diskAssets.has(existing?.assetFileName || assetName),
      source: existing?.hindiText ? 'existing_preserved' : 'awaiting_manuscript_asset',
    };
  });

  const existing10AsEpilogue = existingPages.find((p) => p.pageNumber === 10);
  const existing27 = existingPages.find((p) => p.pageNumber === 27);
  const ramSetuSource = existing27 || existing10AsEpilogue;
  const epilogueAsset = existing27?.assetFileName || 'page-27.webp';

  return {
    bookSlug: 'samudra-ke-us-paar',
    pricePaise: 4900,
    totalPages: 27,
    samplePageCount: 3,
    protectedRange: '4-27',
    preservedPagesCount: preservedFirst8.length,
    lankaSequencePagesCount: lankaChapters.length,
    missingAssetsCount: lankaChapters.filter((p) => !p.assetPresentOnDisk).length + (diskAssets.has(epilogueAsset) ? 0 : 1),
    planSummary: [
      `Pages 1–3 remain Free Preview (${preservedFirst8.filter((p) => p.pageNumber <= 3).length} present).`,
      `Pages 4–8 remain unchanged protected Jamvant spreads (${preservedFirst8.filter((p) => p.pageNumber >= 4).length} present).`,
      'Pages 9–26 hold the extended Lanka story arc (preserving supplied edits & linking page-09..page-26.webp without inventing missing images).',
      'Page 27 becomes the Ram Setu epilogue (carrying epilogue narration cleanly while preserving user entitlements, bookmarks, and reading history).',
    ],
    preservedFirst8,
    lankaPages: lankaChapters,
    epiloguePage27: {
      pageNumber: 27,
      pageId: 'page-27',
      tier: 'protected' as const,
      chapterTitle: 'Ram Setu Epilogue',
      hindiTitle: ramSetuSource?.hindiTitle || 'सागर के उस पार सेतु',
      englishSubtitle: ramSetuSource?.englishSubtitle || 'The bridge across the sea',
      hindiText: ramSetuSource?.hindiText || '',
      assetFileName: epilogueAsset,
      assetPresentOnDisk: diskAssets.has(epilogueAsset),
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

  const reqUrl = new URL(request.url, 'http://localhost');
  const bookSlug = (reqUrl.searchParams.get('bookSlug') || 'samudra-ke-us-paar').trim().toLowerCase();
  if (!SLUG_PATTERN.test(bookSlug)) {
    return jsonNoStore({ ok: false, code: 'INVALID_BOOK_SLUG', message: 'Valid bookSlug required.' }, 400);
  }

  const { db } = admin;
  const [bookSnap, draftSnap, draftPagesSnap, chaptersSnap, prevSnap, protSnap] = await Promise.all([
    db.collection('books').doc(bookSlug).get(),
    db.collection('bookDrafts').doc(bookSlug).get(),
    db.collection('bookDrafts').doc(bookSlug).collection('storyPages').orderBy('pageNumber', 'asc').get(),
    db.collection('books').doc(bookSlug).collection('chapters').orderBy('order', 'asc').get(),
    db.collection('books').doc(bookSlug).collection('previewPages').orderBy('pageNumber', 'asc').get(),
    db.collection('protectedBooks').doc(bookSlug).collection('pages').orderBy('pageNumber', 'asc').get(),
  ]);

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

  const pages =
    !draftPagesSnap.empty
      ? draftPagesSnap.docs.map((d) => sanitizeStoryPage(d.data() as Record<string, unknown>, 1, samplePageCount))
      : fallbackSeeded;

  const chapters = chaptersSnap.docs.map((d) => d.data() as ChapterItem);

  return jsonNoStore(
    {
      ok: true,
      bookSlug,
      book: bookSnap.exists ? { id: bookSnap.id, ...bookSnap.data() } : null,
      hasSavedDraft: draftSnap.exists && !draftPagesSnap.empty,
      draftMeta: draftSnap.exists ? draftSnap.data() : null,
      pages,
      chapters,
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

  if (action === 'preview_extended_samudra' || action === 'apply_extended_samudra') {
    if (bookSlug !== 'samudra-ke-us-paar') {
      return jsonNoStore({ ok: false, code: 'INVALID_TARGET', message: 'Extended migrator applies to samudra-ke-us-paar.' }, 400);
    }
    const [prevSnap, protSnap, draftPagesSnap, mediaFiles] = await Promise.all([
      db.collection('books').doc(bookSlug).collection('previewPages').orderBy('pageNumber', 'asc').get(),
      db.collection('protectedBooks').doc(bookSlug).collection('pages').orderBy('pageNumber', 'asc').get(),
      db.collection('bookDrafts').doc(bookSlug).collection('storyPages').orderBy('pageNumber', 'asc').get(),
      inspectBundledMediaFiles(),
    ]);

    const existingPages = (
      !draftPagesSnap.empty
        ? draftPagesSnap.docs.map((d) => sanitizeStoryPage(d.data() as Record<string, unknown>, 1, 3))
        : [
            ...prevSnap.docs.map((d) => sanitizeStoryPage({ ...d.data(), tier: 'preview' }, 1, 3)),
            ...protSnap.docs.map((d) => sanitizeStoryPage({ ...d.data(), tier: 'protected' }, 4, 3)),
          ]
    ).sort((a, b) => a.pageNumber - b.pageNumber);

    const diskProtectedSet = new Set(
      mediaFiles.filter((f) => f.tier === 'protected' && f.folder === 'samudra-ke-us-paar').map((f) => f.fileName),
    );
    const plan = buildExtendedSamudraPreview(existingPages, diskProtectedSet);

    if (action === 'preview_extended_samudra') {
      return jsonNoStore({ ok: true, preview: plan }, 200);
    }

    // Apply safely into bookDrafts + chapters + book plannedExtendedPages metadata (never erasing existing pages 1..8 or purchases/bookmarks!)
    const stagedPages: StoryPageDraftItem[] = [
      ...plan.preservedFirst8.map((p) => sanitizeStoryPage(p as unknown as Record<string, unknown>, p.pageNumber, 3)),
      ...plan.lankaPages.map((lp) =>
        sanitizeStoryPage(
          {
            pageNumber: lp.pageNumber,
            tier: 'protected',
            chapterId: 'lanka-arc',
            chapterTitle: lp.chapterTitle,
            hindiTitle: lp.hindiTitle,
            englishSubtitle: lp.englishSubtitle,
            hindiText: lp.hindiText,
            assetFileName: lp.assetFileName,
            pdfFileName: 'samudra-ke-us-paar.pdf',
            altText: lp.chapterTitle,
          },
          lp.pageNumber,
          3,
        ),
      ),
      sanitizeStoryPage(
        {
          pageNumber: 27,
          tier: 'protected',
          chapterId: 'ram-setu-epilogue',
          chapterTitle: plan.epiloguePage27.chapterTitle,
          hindiTitle: plan.epiloguePage27.hindiTitle,
          englishSubtitle: plan.epiloguePage27.englishSubtitle,
          hindiText: plan.epiloguePage27.hindiText,
          assetFileName: plan.epiloguePage27.assetFileName,
          pdfFileName: 'samudra-ke-us-paar.pdf',
          layout: 'epilogue',
          altText: plan.epiloguePage27.englishSubtitle || 'Ram Setu Epilogue',
        },
        27,
        3,
      ),
    ];

    const batch = db.batch();
    batch.set(
      db.collection('bookDrafts').doc(bookSlug),
      {
        bookSlug,
        migrationApplied: 'extended-27-edition',
        pricePaise: 4900,
        totalPages: 27,
        samplePageCount: 3,
        updatedAt: nowIso,
        updatedBy: uid,
      },
      { merge: true },
    );
    for (const sp of stagedPages) {
      batch.set(db.collection('bookDrafts').doc(bookSlug).collection('storyPages').doc(sp.pageId), {
        ...sp,
        updatedAt: nowIso,
      });
    }
    batch.set(
      bookRef,
      { plannedExtendedPages: 27, pricePaise: 4900, samplePageCount: 3, updatedAt: nowIso },
      { merge: true },
    );
    await batch.commit();

    await writeAuditLog(db, {
      actorUid: uid,
      action: 'admin.story.apply_extended_27_draft',
      targetCollection: `bookDrafts/${bookSlug}/storyPages`,
      targetId: bookSlug,
      details: { stagedCount: stagedPages.length, preservedFirst8: plan.preservedPagesCount },
    });

    return jsonNoStore({ ok: true, appliedToDraft: true, pages: stagedPages, plan }, 200);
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
    const [oldPrev, oldProt] = await Promise.all([
      db.collection('books').doc(bookSlug).collection('previewPages').get(),
      db.collection('protectedBooks').doc(bookSlug).collection('pages').get(),
    ]);

    const previewList = reindexedPages.filter((p) => p.tier === 'preview');
    const protectedList = reindexedPages.filter((p) => p.tier === 'protected');
    const prevIds = new Set(previewList.map((p) => p.pageId));
    const protIds = new Set(protectedList.map((p) => p.pageId));

    const batch = db.batch();
    for (const d of oldPrev.docs) {
      if (!prevIds.has(d.id)) batch.delete(d.ref);
    }
    for (const d of oldProt.docs) {
      if (!protIds.has(d.id)) batch.delete(d.ref);
    }

    for (const p of previewList) {
      batch.set(db.collection('books').doc(bookSlug).collection('previewPages').doc(p.pageId), {
        pageId: p.pageId,
        pageNumber: p.pageNumber,
        chapterTitle: p.chapterTitle || null,
        hindiTitle: p.hindiTitle,
        englishSubtitle: p.englishSubtitle,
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
        chapterTitle: p.chapterTitle || null,
        hindiTitle: p.hindiTitle,
        englishSubtitle: p.englishSubtitle,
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
