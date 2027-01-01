import fs from 'node:fs';
import path from 'node:path';
import type { Firestore } from 'firebase-admin/firestore';
import { writeAuditLog } from './firebaseAdmin.js';

export interface StoryTextBlock {
  text: string;
  speaker?: string;
}

export interface RawBookManifest {
  bookId: string;
  title: string;
  language: string;
  edition: string;
  pageCount: number;
  content: string;
  previewPages: number[];
  legacyPageMap: Record<string, number>;
  credit: string;
}

export interface RawEditionPage {
  pageNumber: number;
  hindiTitle: string;
  blocks: StoryTextBlock[];
  alt: string;
  image: string;
  access: 'preview' | 'protected';
  hindiText: string;
  chapter: string;
}

export interface CanonicalChapterMeta {
  chapterId: string;
  order: number;
  title: string;
  hindiTitle: string;
  startPage: number;
  endPage: number;
  thumbnailPath: string;
}

export interface ValidatedSamudraPage {
  pageId: string;
  pageNumber: number;
  tier: 'preview' | 'protected';
  chapterId: string;
  chapterTitle: string;
  sectionLabel: string;
  hindiTitle: string;
  englishSubtitle: string | null;
  blocks: StoryTextBlock[];
  hindiText: string;
  englishText: string | null;
  characterName: string | null;
  characterDialogue: string | null;
  imagePath: string | null;
  mobileImagePath: string | null;
  secondaryImagePath: string | null;
  assetFileName: string | null;
  pdfFileName: string | null;
  vignetteImagePath: string | null;
  altText: string;
  decorativeElement: 'none' | 'botanical' | 'swash' | 'tape' | 'waves';
  layout: 'classic-spread' | 'image-top' | 'dialogue-focus' | 'epilogue';
  typography: 'serif-balanced' | 'large-devanagari' | 'compact';
  audioAssetPath: string | null;
  assetPresentOnDisk: boolean;
}

export const SAMUDRA_EDITION_ID = 'illustrated-27';
export const SAMUDRA_MIGRATION_ID = 'samudra-ke-us-paar-v10-to-v27';
export const SAMUDRA_BOOK_HINDI_DESCRIPTION =
  'जब जामवंत ने हनुमान को उनकी भूली हुई शक्ति का स्मरण कराया, तब आरम्भ हुई एक ऐसी यात्रा जिसने समुद्र की सीमाओं को भी छोटा कर दिया। स्वर्ण नगरी लंका से अशोक वाटिका तक, माता सीता के संदेश से रामसेतु के निर्माण तक, अनुभव कीजिए भक्ति, साहस और विश्वास की यह अद्भुत चित्रकथा।';

export const SAMUDRA_DEFAULT_LEGACY_MAP: Record<string, number> = {
  '1': 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 18,
  '10': 27,
};

export const SAMUDRA_CANONICAL_CHAPTERS: CanonicalChapterMeta[] = [
  {
    chapterId: 'ch-1',
    order: 1,
    title: 'Chapter 1 — शक्ति का स्मरण',
    hindiTitle: 'शक्ति का स्मरण',
    startPage: 1,
    endPage: 8,
    thumbnailPath: '/art/library-shoreline-hanuman.webp',
  },
  {
    chapterId: 'ch-2',
    order: 2,
    title: 'Chapter 2 — स्वर्ण नगरी लंका',
    hindiTitle: 'स्वर्ण नगरी लंका',
    startPage: 9,
    endPage: 12,
    thumbnailPath: '/art/scene-lanka.webp',
  },
  {
    chapterId: 'ch-3',
    order: 3,
    title: 'Chapter 3 — अशोक वाटिका',
    hindiTitle: 'अशोक वाटिका',
    startPage: 13,
    endPage: 20,
    thumbnailPath: '/art/scene-sita.webp',
  },
  {
    chapterId: 'ch-4',
    order: 4,
    title: 'Chapter 4 — रामदूत का पराक्रम',
    hindiTitle: 'रामदूत का पराक्रम',
    startPage: 21,
    endPage: 25,
    thumbnailPath: '/art/scene-flight.webp',
  },
  {
    chapterId: 'ch-5',
    order: 5,
    title: 'Chapter 5 — श्रीराम का संदेश और सेतु · Ram Setu Epilogue',
    hindiTitle: 'श्रीराम का संदेश और सेतु',
    startPage: 26,
    endPage: 27,
    thumbnailPath: '/art/horizon-landscape.webp',
  },
];

const PUBLIC_PREVIEW_ART: Record<
  number,
  { imagePath: string; mobileImagePath: string | null; vignetteImagePath: string | null }
> = {
  1: {
    imagePath: '/art/library-shoreline-hanuman.webp',
    mobileImagePath: '/art/library-shoreline-hanuman.webp',
    vignetteImagePath: null,
  },
  2: {
    imagePath: '/art/reader-jamvant-hanuman.webp',
    mobileImagePath: '/art/hero-jamvant-hanuman-mobile.webp',
    vignetteImagePath: '/art/reader-vignette-waves.webp',
  },
  3: {
    imagePath: '/art/preview-bal-hanuman-sun.webp',
    mobileImagePath: '/art/reader-mobile-sun-hanuman.webp',
    vignetteImagePath: null,
  },
};

function resolveEditionPaths() {
  const cwd = process.cwd();
  return {
    bookJsonPath: path.resolve(cwd, 'server-assets', 'editions', 'samudra-ke-us-paar', 'book.json'),
    pagesJsonPath: path.resolve(cwd, 'server-assets', 'editions', 'samudra-ke-us-paar', 'pages.json'),
    protectedDir: path.resolve(cwd, 'server-assets', 'protected-books', 'samudra-ke-us-paar'),
  };
}

function getChapterForPage(pageNumber: number): CanonicalChapterMeta {
  return (
    SAMUDRA_CANONICAL_CHAPTERS.find((c) => pageNumber >= c.startPage && pageNumber <= c.endPage) ??
    SAMUDRA_CANONICAL_CHAPTERS[0]
  );
}

let cachedBundle: {
  manifest: RawBookManifest;
  pages: ValidatedSamudraPage[];
  chapters: CanonicalChapterMeta[];
  previewPages: ValidatedSamudraPage[];
  protectedPages: ValidatedSamudraPage[];
} | null = null;

export function loadValidatedSamudra27Bundle() {
  if (cachedBundle) return cachedBundle;

  const { bookJsonPath, pagesJsonPath, protectedDir } = resolveEditionPaths();
  if (!fs.existsSync(bookJsonPath) || !fs.existsSync(pagesJsonPath)) {
    throw new Error('Authoritative 27-page edition bundle missing in server-assets/editions/samudra-ke-us-paar.');
  }

  const manifest = JSON.parse(fs.readFileSync(bookJsonPath, 'utf8')) as RawBookManifest;
  const rawPages = JSON.parse(fs.readFileSync(pagesJsonPath, 'utf8')) as RawEditionPage[];

  if (manifest.bookId !== 'samudra-ke-us-paar' || manifest.pageCount !== 27) {
    throw new Error('Invalid book.json manifest for samudra-ke-us-paar collector edition.');
  }
  if (!Array.isArray(rawPages) || rawPages.length !== 27) {
    throw new Error(`Expected exactly 27 pages in pages.json, found ${Array.isArray(rawPages) ? rawPages.length : 0}.`);
  }

  const diskProtected = fs.existsSync(protectedDir)
    ? new Set(fs.readdirSync(protectedDir).filter((f) => f.endsWith('.webp')))
    : new Set<string>();

  const seenNumbers = new Set<number>();
  const pages: ValidatedSamudraPage[] = rawPages
    .slice()
    .sort((a, b) => a.pageNumber - b.pageNumber)
    .map((rp, idx) => {
      const expectedNum = idx + 1;
      if (rp.pageNumber !== expectedNum || seenNumbers.has(rp.pageNumber)) {
        throw new Error(`Invalid or duplicate pageNumber ${rp.pageNumber} at index ${idx}.`);
      }
      seenNumbers.add(rp.pageNumber);

      if (!rp.hindiTitle?.trim()) {
        throw new Error(`Page ${rp.pageNumber} missing hindiTitle.`);
      }
      const padded = String(rp.pageNumber).padStart(2, '0');
      const expectedImage = `art/${padded}.webp`;
      if (rp.image !== expectedImage) {
        throw new Error(`Page ${rp.pageNumber} expected image "${expectedImage}", got "${rp.image}".`);
      }

      const blocks: StoryTextBlock[] = Array.isArray(rp.blocks)
        ? rp.blocks
            .filter((b) => b && typeof b.text === 'string' && b.text.trim().length > 0)
            .map((b) => ({
              text: b.text.trim(),
              ...(typeof b.speaker === 'string' && b.speaker.trim()
                ? { speaker: b.speaker.trim() }
                : {}),
            }))
        : [];
      const hindiText = String(rp.hindiText || '').trim();
      if (blocks.length === 0 && !hindiText) {
        throw new Error(`Page ${rp.pageNumber} contains neither blocks nor hindiText.`);
      }

      const isPreview = rp.pageNumber <= 3;
      const tier: 'preview' | 'protected' = isPreview ? 'preview' : 'protected';
      const chapterMeta = getChapterForPage(rp.pageNumber);
      const assetFileName = isPreview ? null : `page-${padded}.webp`;
      const previewArt = isPreview ? PUBLIC_PREVIEW_ART[rp.pageNumber] : null;
      const firstSpeakerBlock = blocks.find((b) => b.speaker);

      return {
        pageId: `page-${padded}`,
        pageNumber: rp.pageNumber,
        tier,
        chapterId: chapterMeta.chapterId,
        chapterTitle: chapterMeta.title,
        sectionLabel: String(rp.chapter || chapterMeta.hindiTitle).trim(),
        hindiTitle: rp.hindiTitle.trim(),
        englishSubtitle: null,
        blocks,
        hindiText,
        englishText: null,
        characterName: firstSpeakerBlock?.speaker ?? null,
        characterDialogue: firstSpeakerBlock?.text ?? null,
        imagePath: previewArt?.imagePath ?? null,
        mobileImagePath: previewArt?.mobileImagePath ?? null,
        secondaryImagePath: null,
        assetFileName,
        pdfFileName: isPreview ? null : 'samudra-ke-us-paar.pdf',
        vignetteImagePath: previewArt?.vignetteImagePath ?? null,
        altText: String(rp.alt || rp.hindiTitle).trim(),
        decorativeElement: rp.pageNumber === 27 ? 'swash' : 'botanical',
        layout: rp.pageNumber === 27 ? 'epilogue' : firstSpeakerBlock ? 'dialogue-focus' : 'classic-spread',
        typography: 'serif-balanced',
        audioAssetPath: null,
        assetPresentOnDisk: isPreview ? true : Boolean(assetFileName && diskProtected.has(assetFileName)),
      };
    });

  cachedBundle = {
    manifest,
    pages,
    chapters: SAMUDRA_CANONICAL_CHAPTERS,
    previewPages: pages.filter((p) => p.tier === 'preview'),
    protectedPages: pages.filter((p) => p.tier === 'protected'),
  };
  return cachedBundle;
}

export function mapLegacyPageNumber(
  oldPage: number,
  legacyMap: Record<string, number> = SAMUDRA_DEFAULT_LEGACY_MAP,
): number {
  const safeOld = Math.max(1, Math.floor(Number(oldPage) || 1));
  const mapped = legacyMap[String(safeOld)];
  if (typeof mapped === 'number' && Number.isFinite(mapped)) {
    return mapped;
  }
  return safeOld >= 10 ? 27 : Math.max(1, Math.min(27, safeOld));
}

export function buildFirestoreBook27Patch(manifest: RawBookManifest, nowIso: string) {
  return {
    id: 'samudra-ke-us-paar',
    slug: 'samudra-ke-us-paar',
    sku: 'CHIT-RAM-001',
    title: 'Samudra Ke Us Paar',
    englishTitle: 'Samudra Ke Us Paar',
    hindiTitle: manifest.title || 'समुद्र के उस पार',
    series: 'रामायण',
    editionLabel: 'भाग 1',
    part: 1,
    edition: manifest.edition || SAMUDRA_EDITION_ID,
    language: 'Hindi' as const,
    languageCode: 'hi' as const,
    totalPages: manifest.pageCount || 27,
    plannedExtendedPages: manifest.pageCount || 27,
    samplePageCount: 3,
    chaptersCount: SAMUDRA_CANONICAL_CHAPTERS.length,
    format: 'Illustrated PDF' as const,
    checkoutFormatLabel: 'Hindi · 27 Illustrated Pages · 5 Chapters',
    pricePaise: 4900,
    currency: 'INR' as const,
    availability: 'available' as const,
    credit: manifest.credit,
    hindiDescription: SAMUDRA_BOOK_HINDI_DESCRIPTION,
    synopsis: 'Jamvant reminds Hanuman of a strength he had forgotten.',
    aboutParagraphs: [
      SAMUDRA_BOOK_HINDI_DESCRIPTION,
      'Illustrated in an ancient Indian watercolour sketchbook style across 27 story pages and 5 chapters. Enjoy pages 1–3 in the free preview before unlocking the complete digital edition for ₹49.',
      manifest.credit,
    ],
    coverImage: '/art/book-cover-samudra-3d.webp',
    coverPortraitImage: '/art/cover-samudra-portrait.webp',
    heroImage: '/art/hero-jamvant-hanuman.webp',
    heroMobileImage: '/art/hero-jamvant-hanuman-mobile.webp',
    wishlistImage: '/art/wishlist-samudra.webp',
    shorelineImage: '/art/library-shoreline-hanuman.webp',
    updatedAt: nowIso,
  };
}

export async function previewSamudra27Migration(db: Firestore) {
  const migRef = db.collection('bookMigrations').doc(SAMUDRA_MIGRATION_ID);
  const bundle = loadValidatedSamudra27Bundle();
  const [bookSnap, prevSnap, protSnap, usersSnap] = await Promise.all([
    db.collection('books').doc('samudra-ke-us-paar').get(),
    db.collection('books').doc('samudra-ke-us-paar').collection('previewPages').get(),
    db.collection('protectedBooks').doc('samudra-ke-us-paar').collection('pages').get(),
    db.collection('users').get(),
  ]);

  let usersWithProgressToMap = 0;
  let bookmarksToMap = 0;
  for (const u of usersSnap.docs) {
    const [progSnap, bmSnap, ubSnap] = await Promise.all([
      u.ref.collection('readingProgress').doc('samudra-ke-us-paar').get(),
      u.ref.collection('bookmarks').where('bookSlug', '==', 'samudra-ke-us-paar').get(),
      migRef.collection('userBackups').doc(u.id).get(),
    ]);
    const alreadyMigrated = ubSnap.exists && ubSnap.data()?.migratedToEdition === SAMUDRA_EDITION_ID;
    if (alreadyMigrated) continue;
    const p = progSnap.data();
    if (progSnap.exists && p && Number(p.totalPages || 10) < 27) {
      usersWithProgressToMap += 1;
      bookmarksToMap += bmSnap.size;
    } else if (bmSnap.size > 0 && Number(bookSnap.data()?.totalPages || 10) < 27) {
      bookmarksToMap += bmSnap.size;
    }
  }

  return {
    bookSlug: 'samudra-ke-us-paar',
    migrationId: SAMUDRA_MIGRATION_ID,
    currentEdition: String(bookSnap.data()?.edition || 'short-10'),
    currentTotalPages: Number(bookSnap.data()?.totalPages || prevSnap.size + protSnap.size || 10),
    targetEdition: bundle.manifest.edition,
    totalPages: 27,
    samplePageCount: 3,
    chaptersCount: bundle.chapters.length,
    pricePaise: 4900,
    protectedRange: '4-27',
    missingAssetsCount: bundle.pages.filter((p) => !p.assetPresentOnDisk).length,
    usersWithProgressToMap,
    bookmarksToMap,
    legacyPageMap: bundle.manifest.legacyPageMap,
    planSummary: [
      `Validated all 27 scenes and speakers from pages.json (${bundle.pages.filter((p) => !p.assetPresentOnDisk).length} missing disk assets).`,
      'Preserves bookId samudra-ke-us-paar, price ₹49, purchases, entitlements, wishlists, and reviews.',
      'Replaces the 10-page short edition cleanly with exactly 27 story pages (1–3 Free Preview, 4–27 Protected) across 5 chapters.',
      `Maps legacy reading progress (1–8 -> same, 9 -> 18, 10 -> 27) once idempotently (${usersWithProgressToMap} reader progress doc(s), ${bookmarksToMap} bookmark(s) pending).`,
    ],
    preservedFirst8: bundle.pages.slice(0, 8),
    lankaPages: bundle.pages.slice(8, 26),
    epiloguePage27: bundle.pages[26],
  };
}

export async function applySamudra27Migration(db: Firestore, actorUid = 'system-migration') {
  const bundle = loadValidatedSamudra27Bundle();
  const missing = bundle.pages.filter((p) => !p.assetPresentOnDisk);
  if (missing.length > 0) {
    throw new Error(
      `Missing protected illustration files on disk: ${missing.map((m) => m.assetFileName).join(', ')}`,
    );
  }

  const nowIso = new Date().toISOString();
  const bookRef = db.collection('books').doc('samudra-ke-us-paar');
  const migRef = db.collection('bookMigrations').doc(SAMUDRA_MIGRATION_ID);

  const [existingMigSnap, bookSnap, oldPrevSnap, oldProtSnap, oldChSnap, usersSnap] =
    await Promise.all([
      migRef.get(),
      bookRef.get(),
      bookRef.collection('previewPages').get(),
      db.collection('protectedBooks').doc('samudra-ke-us-paar').collection('pages').get(),
      bookRef.collection('chapters').get(),
      db.collection('users').get(),
    ]);

  // 1. Capture lossless pre-migration backup snapshot once before altering edition
  if (!existingMigSnap.exists) {
    const backupBatch = db.batch();
    backupBatch.set(migRef, {
      migrationId: SAMUDRA_MIGRATION_ID,
      bookSlug: 'samudra-ke-us-paar',
      previousEdition: String(bookSnap.data()?.edition || 'short-10'),
      previousBookData: bookSnap.exists ? bookSnap.data() : null,
      previousPreviewPages: oldPrevSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      previousProtectedPages: oldProtSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      previousChapters: oldChSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      backedUpAt: nowIso,
      backedUpBy: actorUid,
      status: 'applying',
    });
    await backupBatch.commit();
  }

  // 2. Replace old short edition with authoritative 27 pages + 5 chapters + draft sync
  const bookPatch = buildFirestoreBook27Patch(bundle.manifest, nowIso);
  const ops: Array<(b: FirebaseFirestore.WriteBatch) => void> = [];

  ops.push((b) => b.set(bookRef, { ...bookPatch, published: bookSnap.exists ? Boolean(bookSnap.data()?.published ?? true) : true }, { merge: true }));

  const nextPrevIds = new Set(bundle.previewPages.map((p) => p.pageId));
  for (const d of oldPrevSnap.docs) {
    if (!nextPrevIds.has(d.id)) ops.push((b) => b.delete(d.ref));
  }
  const nextProtIds = new Set(bundle.protectedPages.map((p) => p.pageId));
  for (const d of oldProtSnap.docs) {
    if (!nextProtIds.has(d.id)) ops.push((b) => b.delete(d.ref));
  }
  const nextChIds = new Set(bundle.chapters.map((c) => c.chapterId));
  for (const d of oldChSnap.docs) {
    if (!nextChIds.has(d.id)) ops.push((b) => b.delete(d.ref));
  }

  for (const ch of bundle.chapters) {
    ops.push((b) => b.set(bookRef.collection('chapters').doc(ch.chapterId), { ...ch, updatedAt: nowIso }));
  }

  for (const p of bundle.previewPages) {
    ops.push((b) =>
      b.set(bookRef.collection('previewPages').doc(p.pageId), {
        pageId: p.pageId,
        pageNumber: p.pageNumber,
        chapterId: p.chapterId,
        chapterTitle: p.chapterTitle,
        sectionLabel: p.sectionLabel,
        hindiTitle: p.hindiTitle,
        englishSubtitle: p.englishSubtitle,
        blocks: p.blocks,
        hindiText: p.hindiText,
        imagePath: p.imagePath,
        mobileImagePath: p.mobileImagePath,
        vignetteImagePath: p.vignetteImagePath,
        altText: p.altText,
        updatedAt: nowIso,
      }),
    );
  }

  for (const p of bundle.protectedPages) {
    ops.push((b) =>
      b.set(db.collection('protectedBooks').doc('samudra-ke-us-paar').collection('pages').doc(p.pageId), {
        pageId: p.pageId,
        pageNumber: p.pageNumber,
        chapterId: p.chapterId,
        chapterTitle: p.chapterTitle,
        sectionLabel: p.sectionLabel,
        hindiTitle: p.hindiTitle,
        englishSubtitle: p.englishSubtitle,
        blocks: p.blocks,
        hindiText: p.hindiText,
        assetFileName: p.assetFileName,
        pdfFileName: p.pdfFileName,
        vignetteImagePath: p.vignetteImagePath,
        altText: p.altText,
        updatedAt: nowIso,
      }),
    );
  }

  ops.push((b) =>
    b.set(
      db.collection('bookDrafts').doc('samudra-ke-us-paar'),
      {
        bookSlug: 'samudra-ke-us-paar',
        edition: SAMUDRA_EDITION_ID,
        pageCount: 27,
        samplePageCount: 3,
        updatedAt: nowIso,
        updatedBy: actorUid,
      },
      { merge: true },
    ),
  );
  for (const p of bundle.pages) {
    ops.push((b) =>
      b.set(db.collection('bookDrafts').doc('samudra-ke-us-paar').collection('storyPages').doc(p.pageId), {
        pageId: p.pageId,
        pageNumber: p.pageNumber,
        tier: p.tier,
        chapterId: p.chapterId,
        chapterTitle: p.chapterTitle,
        sectionLabel: p.sectionLabel,
        hindiTitle: p.hindiTitle,
        englishSubtitle: p.englishSubtitle,
        blocks: p.blocks,
        hindiText: p.hindiText,
        englishText: p.englishText,
        characterName: p.characterName,
        characterDialogue: p.characterDialogue,
        imagePath: p.imagePath,
        secondaryImagePath: p.secondaryImagePath,
        assetFileName: p.assetFileName,
        pdfFileName: p.pdfFileName,
        vignetteImagePath: p.vignetteImagePath,
        altText: p.altText,
        decorativeElement: p.decorativeElement,
        layout: p.layout,
        typography: p.typography,
        audioAssetPath: p.audioAssetPath,
        updatedAt: nowIso,
      }),
    );
  }

  // 3. Idempotent customer readingProgress & bookmark migration (runs once per user)
  let migratedProgressCount = 0;
  let migratedBookmarksCount = 0;

  for (const userDoc of usersSnap.docs) {
    const uid = userDoc.id;
    const progRef = userDoc.ref.collection('readingProgress').doc('samudra-ke-us-paar');
    const [progSnap, bmSnap, userBackupSnap] = await Promise.all([
      progRef.get(),
      userDoc.ref.collection('bookmarks').where('bookSlug', '==', 'samudra-ke-us-paar').get(),
      migRef.collection('userBackups').doc(uid).get(),
    ]);

    const progData = progSnap.data();
    const alreadyMigratedUser =
      userBackupSnap.exists && userBackupSnap.data()?.migratedToEdition === SAMUDRA_EDITION_ID;
    const shouldMigrateProg =
      !alreadyMigratedUser &&
      progSnap.exists &&
      progData &&
      Number(progData.totalPages || 10) < 27;

    const legacyBookmarks = alreadyMigratedUser ? [] : bmSnap.docs;

    if (!shouldMigrateProg && legacyBookmarks.length === 0) continue;

    ops.push((b) =>
      b.set(
        migRef.collection('userBackups').doc(uid),
        userBackupSnap.exists
          ? {
              ...userBackupSnap.data(),
              migratedToEdition: SAMUDRA_EDITION_ID,
              migratedAt: nowIso,
            }
          : {
              uid,
              progress: progSnap.exists ? progData : null,
              bookmarks: bmSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
              migratedToEdition: SAMUDRA_EDITION_ID,
              migratedAt: nowIso,
              backedUpAt: nowIso,
            },
      ),
    );

    if (shouldMigrateProg && progData) {
      const oldLastPage = Number(progData.lastPage || 1);
      const wasCompleted = Boolean(progData.completedAt) || oldLastPage >= 10;
      const mappedLastPage = wasCompleted
        ? 27
        : mapLegacyPageNumber(oldLastPage, bundle.manifest.legacyPageMap);
      ops.push((b) =>
        b.set(progRef, {
          bookId: 'samudra-ke-us-paar',
          bookSlug: 'samudra-ke-us-paar',
          lastPage: mappedLastPage,
          totalPages: 27,
          completedAt: wasCompleted ? (progData.completedAt ?? nowIso) : null,
          updatedAt: nowIso,
        }),
      );
      migratedProgressCount += 1;
    }

    if (legacyBookmarks.length > 0) {
      const targetPages = new Map<number, Record<string, unknown>>();
      for (const bmDoc of bmSnap.docs) {
        const bmData = bmDoc.data();
        const oldNum = Number(bmData.pageNumber || 1);
        const nextNum = mapLegacyPageNumber(oldNum, bundle.manifest.legacyPageMap);
        targetPages.set(nextNum, {
          bookId: 'samudra-ke-us-paar',
          bookSlug: 'samudra-ke-us-paar',
          pageNumber: nextNum,
          createdAt: typeof bmData.createdAt === 'string' && bmData.createdAt ? bmData.createdAt : nowIso,
        });
        if (bmDoc.id !== `samudra-ke-us-paar_${nextNum}`) {
          ops.push((b) => b.delete(bmDoc.ref));
        }
        migratedBookmarksCount += 1;
      }
      for (const [pageNum, payload] of targetPages.entries()) {
        const targetRef = userDoc.ref.collection('bookmarks').doc(`samudra-ke-us-paar_${pageNum}`);
        ops.push((b) => b.set(targetRef, payload));
      }
    }
  }

  ops.push((b) =>
    b.set(
      migRef,
      {
        status: 'applied',
        appliedAt: nowIso,
        appliedBy: actorUid,
        migratedProgressCount,
        migratedBookmarksCount,
      },
      { merge: true },
    ),
  );

  // Commit in chunks under Firestore's 500-op batch ceiling
  for (let i = 0; i < ops.length; i += 400) {
    const chunk = ops.slice(i, i + 400);
    const batch = db.batch();
    for (const applyOp of chunk) applyOp(batch);
    await batch.commit();
  }

  await writeAuditLog(db, {
    actorUid,
    action: 'admin.book.migrate_27',
    targetCollection: 'books',
    targetId: 'samudra-ke-us-paar',
    updatedValues: {
      edition: SAMUDRA_EDITION_ID,
      totalPages: 27,
      migratedProgressCount,
      migratedBookmarksCount,
    },
    result: 'success',
  });

  return {
    ok: true as const,
    bookSlug: 'samudra-ke-us-paar',
    totalPages: 27,
    samplePageCount: 3,
    chaptersCount: bundle.chapters.length,
    migratedProgressCount,
    migratedBookmarksCount,
    pages: bundle.pages,
    chapters: bundle.chapters,
  };
}

export async function rollbackSamudra27Migration(db: Firestore, actorUid = 'system-rollback') {
  const migRef = db.collection('bookMigrations').doc(SAMUDRA_MIGRATION_ID);
  const migSnap = await migRef.get();
  if (!migSnap.exists) {
    throw new Error('No reversible migration backup snapshot found to roll back.');
  }

  const backup = migSnap.data()!;
  const bookRef = db.collection('books').doc('samudra-ke-us-paar');
  const nowIso = new Date().toISOString();

  const [currPrevSnap, currProtSnap, currChSnap, userBackupsSnap] = await Promise.all([
    bookRef.collection('previewPages').get(),
    db.collection('protectedBooks').doc('samudra-ke-us-paar').collection('pages').get(),
    bookRef.collection('chapters').get(),
    migRef.collection('userBackups').get(),
  ]);

  const ops: Array<(b: FirebaseFirestore.WriteBatch) => void> = [];
  if (backup.previousBookData) {
    ops.push((b) => b.set(bookRef, { ...(backup.previousBookData as Record<string, unknown>), updatedAt: nowIso }));
  }
  for (const d of currPrevSnap.docs) ops.push((b) => b.delete(d.ref));
  for (const d of currProtSnap.docs) ops.push((b) => b.delete(d.ref));
  for (const d of currChSnap.docs) ops.push((b) => b.delete(d.ref));

  for (const item of ((backup.previousPreviewPages as Array<Record<string, unknown>>) || [])) {
    const { id, ...rest } = item;
    ops.push((b) => b.set(bookRef.collection('previewPages').doc(String(id)), rest));
  }
  for (const item of ((backup.previousProtectedPages as Array<Record<string, unknown>>) || [])) {
    const { id, ...rest } = item;
    ops.push((b) =>
      b.set(db.collection('protectedBooks').doc('samudra-ke-us-paar').collection('pages').doc(String(id)), rest),
    );
  }
  for (const item of ((backup.previousChapters as Array<Record<string, unknown>>) || [])) {
    const { id, ...rest } = item;
    ops.push((b) => b.set(bookRef.collection('chapters').doc(String(id)), rest));
  }

  let restoredUsers = 0;
  for (const ubDoc of userBackupsSnap.docs) {
    const ub = ubDoc.data();
    const uid = String(ub.uid || ubDoc.id);
    const userRef = db.collection('users').doc(uid);
    const progRef = userRef.collection('readingProgress').doc('samudra-ke-us-paar');
    if (ub.progress) {
      ops.push((b) => b.set(progRef, ub.progress as Record<string, unknown>));
    }
    const currBmSnap = await userRef.collection('bookmarks').where('bookSlug', '==', 'samudra-ke-us-paar').get();
    for (const bd of currBmSnap.docs) ops.push((b) => b.delete(bd.ref));
    for (const oldBm of ((ub.bookmarks as Array<Record<string, unknown>>) || [])) {
      const { id, ...rest } = oldBm;
      ops.push((b) => b.set(userRef.collection('bookmarks').doc(String(id)), rest));
    }
    ops.push((b) => b.delete(ubDoc.ref));
    restoredUsers += 1;
  }

  ops.push((b) =>
    b.set(
      migRef,
      {
        status: 'rolled_back',
        rolledBackAt: nowIso,
        rolledBackBy: actorUid,
      },
      { merge: true },
    ),
  );

  for (let i = 0; i < ops.length; i += 400) {
    const chunk = ops.slice(i, i + 400);
    const batch = db.batch();
    for (const applyOp of chunk) applyOp(batch);
    await batch.commit();
  }

  await writeAuditLog(db, {
    actorUid,
    action: 'admin.book.rollback_27',
    targetCollection: 'books',
    targetId: 'samudra-ke-us-paar',
    updatedValues: { totalPages: 10, restoredUsers },
    result: 'success',
  });

  return { ok: true as const, restoredUsers };
}
