import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useStore } from '../../state/storeContext';
import {
  adminFetchOverview,
  adminGetMedia,
  adminGetStoryDraft,
  adminMediaAction,
  adminStoryAction,
  type ChapterDraftItem,
  type MediaAssetItem,
  type StoryPageDraft,
} from '../../lib/adminApi';
import { parseValidatedStoryZip, validateStoryJsonInput } from '../../lib/zipParser';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { Dialog } from '../../components/Dialog';
import { BotanicalCorner, SaffronSwash } from '../../components/SketchIcons';
import { StoryBlocksView } from '../../components/StoryBlocksView';

function reindexPages(list: StoryPageDraft[], samplePageCount = 3): StoryPageDraft[] {
  return list.map((p, idx) => {
    const num = idx + 1;
    const pid = `page-${String(num).padStart(2, '0')}`;
    const tier: 'preview' | 'protected' = num <= samplePageCount ? 'preview' : 'protected';
    return {
      ...p,
      pageNumber: num,
      pageId: pid,
      tier,
      assetFileName: tier === 'protected' ? p.assetFileName || `${pid}.webp` : p.assetFileName,
    };
  });
}

export const AdminStoryBuilderPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { withAdminAuth, refreshCatalogue, showToast } = useStore();

  const [books, setBooks] = useState<Array<{ slug: string; title: string; samplePageCount: number }>>([]);
  const [bookSlug, setBookSlug] = useState(id || 'samudra-ke-us-paar');
  const [mediaAssets, setMediaAssets] = useState<MediaAssetItem[]>([]);
  const [pages, setPages] = useState<StoryPageDraft[]>([]);
  const [chapters, setChapters] = useState<ChapterDraftItem[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [sampleCount, setSampleCount] = useState(3);

  const [undoStack, setUndoStack] = useState<StoryPageDraft[][]>([]);
  const [redoStack, setRedoStack] = useState<StoryPageDraft[][]>([]);
  const [autosaveStatus, setAutosaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [previewRole, setPreviewRole] = useState<'reader' | 'guest'>('reader');
  const [fullscreen, setFullscreen] = useState(false);

  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [dirty, setDirty] = useState(false);

  const [extendedPreview, setExtendedPreview] = useState<Record<string, unknown> | null>(null);
  const [snapshots, setSnapshots] = useState<
    Array<{ snapshotId: string; createdAt: string; actorUid: string; reason: string; pageCount: number }>
  >([]);
  const [selectedSnapshotId, setSelectedSnapshotId] = useState('');
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [stagedZipMediaCount, setStagedZipMediaCount] = useState(0);

  const autosaveTimerRef = useRef<number | null>(null);

  const loadAll = useCallback(
    async (slugToLoad: string) => {
      setLoading(true);
      const [ovRes, stRes, medRes] = await Promise.all([
        withAdminAuth((token) => adminFetchOverview(token, { range: '30d' })),
        withAdminAuth((token) => adminGetStoryDraft(token, slugToLoad)),
        withAdminAuth((token) => adminGetMedia(token)),
      ]);
      setLoading(false);

      if (ovRes.ok) {
        setBooks(
          ovRes.books.map((b) => ({
            slug: String(b.slug || b.id),
            title: String(b.title || b.id),
            samplePageCount: Number(b.samplePageCount ?? 3),
          })),
        );
      }
      if (medRes.ok) {
        setMediaAssets(medRes.assets);
      }
      if (stRes.ok) {
        setPages(stRes.pages);
        setChapters(stRes.chapters);
        setSnapshots(stRes.snapshots ?? []);
        setSelectedSnapshotId(stRes.snapshots?.[0]?.snapshotId ?? '');
        setSampleCount(Number(stRes.book?.samplePageCount ?? 3));
        setSelectedIdx(0);
        setUndoStack([]);
        setRedoStack([]);
        setDirty(false);
        setAutosaveStatus(stRes.hasSavedDraft ? 'saved' : 'idle');
      } else {
        showToast(stRes.message);
      }
    },
    [withAdminAuth, showToast],
  );

  useEffect(() => {
    void loadAll(bookSlug);
  }, [bookSlug, loadAll]);

  const commitPagesChange = (nextPages: StoryPageDraft[]) => {
    setUndoStack((prev) => [...prev.slice(-19), pages]);
    setRedoStack([]);
    setPages(reindexPages(nextPages, sampleCount));
    setDirty(true);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, pages]);
    setPages(prev);
    setDirty(true);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, pages]);
    setPages(next);
    setDirty(true);
  };

  const saveDraftNow = useCallback(
    async (pagesToSave: StoryPageDraft[], chaptersToSave: ChapterDraftItem[], quiet = false) => {
      if (pagesToSave.length === 0) return;
      setAutosaveStatus('saving');
      const res = await withAdminAuth((token) =>
        adminStoryAction(token, {
          action: 'save_draft',
          bookSlug,
          samplePageCount: sampleCount,
          pages: pagesToSave,
          chapters: chaptersToSave,
        }),
      );
      if (res.ok) {
        setAutosaveStatus('saved');
        setDirty(false);
        if (!quiet) showToast('Draft story saved to Firestore.');
      } else {
        setAutosaveStatus('idle');
        if (!quiet) showToast(res.message);
      }
    },
    [withAdminAuth, bookSlug, sampleCount, showToast],
  );

  // Debounced 2.2s autosave when edits occur
  useEffect(() => {
    if (!dirty || pages.length === 0) return;
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => {
      void saveDraftNow(pages, chapters, true);
    }, 2200);
    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, [dirty, pages, chapters, saveDraftNow]);

  const currentPage = pages[selectedIdx] ?? null;

  const updateCurrentPage = (patch: Partial<StoryPageDraft>) => {
    if (!currentPage) return;
    const next = pages.map((p, idx) => (idx === selectedIdx ? { ...p, ...patch } : p));
    commitPagesChange(next);
  };

  const updateCurrentPageBlocks = (
    nextBlocks: Array<{ text: string; speaker?: string }>,
  ) => {
    const joined = nextBlocks
      .map((b) => (b.speaker ? `${b.speaker}: “${b.text}”` : b.text))
      .join('\n\n');
    updateCurrentPage({ blocks: nextBlocks, hindiText: joined });
  };

  const handleSampleCountChange = (rawVal: number) => {
    const maxAllowed = Math.max(1, pages.length || 27);
    const nextSample = Math.max(0, Math.min(maxAllowed, Math.floor(rawVal)));
    setSampleCount(nextSample);
    setUndoStack((prev) => [...prev.slice(-19), pages]);
    setRedoStack([]);
    setPages((prev) => reindexPages(prev, nextSample));
    setDirty(true);
  };

  const handleAddPage = () => {
    const nextNum = pages.length + 1;
    const newPage: StoryPageDraft = {
      pageId: `page-${String(nextNum).padStart(2, '0')}`,
      pageNumber: nextNum,
      tier: nextNum <= sampleCount ? 'preview' : 'protected',
      chapterId: null,
      chapterTitle: `Chapter · Page ${nextNum}`,
      hindiTitle: `नया पृष्ठ ${nextNum}`,
      englishSubtitle: `Scene ${nextNum}`,
      hindiText: 'यहाँ हिंदी कथा लिखें…',
      englishText: '',
      characterName: null,
      characterDialogue: null,
      imagePath: '/art/library-shoreline-hanuman.webp',
      secondaryImagePath: null,
      assetFileName: `page-${String(nextNum).padStart(2, '0')}.webp`,
      pdfFileName: `${bookSlug}.pdf`,
      vignetteImagePath: null,
      altText: `Illustration for page ${nextNum}`,
      decorativeElement: 'swash',
      layout: 'classic-spread',
      typography: 'serif-balanced',
      audioAssetPath: null,
    };
    const nextList = [...pages, newPage];
    commitPagesChange(nextList);
    setSelectedIdx(nextList.length - 1);
  };

  const handleDuplicatePage = () => {
    if (!currentPage) return;
    const copy: StoryPageDraft = {
      ...currentPage,
      hindiTitle: `${currentPage.hindiTitle} (प्रतिलिपि)`,
    };
    const next = [
      ...pages.slice(0, selectedIdx + 1),
      copy,
      ...pages.slice(selectedIdx + 1),
    ];
    commitPagesChange(next);
    setSelectedIdx(selectedIdx + 1);
  };

  const handleDeletePage = () => {
    if (!currentPage || pages.length <= 1) {
      showToast('A story must retain at least 1 page.');
      return;
    }
    const next = pages.filter((_, idx) => idx !== selectedIdx);
    commitPagesChange(next);
    setSelectedIdx(Math.max(0, selectedIdx - 1));
  };

  const movePage = (from: number, to: number) => {
    if (from === to || to < 0 || to >= pages.length) return;
    const next = [...pages];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    commitPagesChange(next);
    setSelectedIdx(to);
  };

  const handlePublishLive = async () => {
    const res = await withAdminAuth((token) =>
      adminStoryAction(token, {
        action: 'publish_draft',
        bookSlug,
        samplePageCount: sampleCount,
        pages,
        chapters,
      }),
    );
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    setDirty(false);
    showToast('Published draft pages live to previewPages & protectedBooks!');
    await Promise.all([refreshCatalogue(), loadAll(bookSlug)]);
  };

  const handleRestoreSnapshot = async () => {
    if (!selectedSnapshotId) return;
    const res = await withAdminAuth((token) =>
      adminStoryAction(token, {
        action: 'restore_snapshot',
        bookSlug,
        snapshotId: selectedSnapshotId,
      }),
    );
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast('Restored previous snapshot version into Story Builder draft.');
    await loadAll(bookSlug);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.name.toLowerCase().endsWith('.json')) {
        const text = await file.text();
        const { pages: parsed, warnings } = validateStoryJsonInput(text);
        const merged: StoryPageDraft[] = parsed.map((p, idx) => ({
          ...(pages[idx] ?? {
            pageId: `page-${String(idx + 1).padStart(2, '0')}`,
            pageNumber: idx + 1,
            tier: idx + 1 <= sampleCount ? 'preview' : 'protected',
            chapterId: null,
            chapterTitle: '',
            sectionLabel: null,
            hindiTitle: '',
            englishSubtitle: null,
            blocks: undefined,
            hindiText: '',
            englishText: null,
            characterName: null,
            characterDialogue: null,
            imagePath: '/art/library-shoreline-hanuman.webp',
            secondaryImagePath: null,
            assetFileName: null,
            pdfFileName: `${bookSlug}.pdf`,
            vignetteImagePath: null,
            altText: '',
            decorativeElement: 'none',
            layout: 'classic-spread',
            typography: 'serif-balanced',
            audioAssetPath: null,
          }),
          ...p,
        })) as StoryPageDraft[];
        commitPagesChange(merged);
        setImportWarnings(warnings);
        setStagedZipMediaCount(0);
        showToast(`Imported ${merged.length} validated pages into draft.`);
      } else if (file.name.toLowerCase().endsWith('.zip')) {
        const bundle = await parseValidatedStoryZip(file);
        setImportWarnings(bundle.warnings);
        setStagedZipMediaCount(bundle.mediaFiles.length);
        let uploadedCount = 0;
        for (const m of bundle.mediaFiles) {
          const uploadRes = await withAdminAuth((token) =>
            adminMediaAction(token, {
              fileName: m.fileName,
              tier: 'protected',
              folder: bookSlug,
              base64Data: m.base64Data,
              altText: `${bookSlug} illustration ${m.fileName}`,
            }),
          );
          if (uploadRes.ok) uploadedCount += 1;
        }
        if (bundle.pages.length > 0) {
          const merged = bundle.pages.map((p, idx) => ({
            pageId: `page-${String(p.pageNumber ?? idx + 1).padStart(2, '0')}`,
            pageNumber: p.pageNumber ?? idx + 1,
            tier: (p.pageNumber ?? idx + 1) <= sampleCount ? 'preview' : 'protected',
            chapterId: null,
            chapterTitle: p.chapterTitle || '',
            sectionLabel: p.sectionLabel ?? null,
            hindiTitle: p.hindiTitle || '',
            englishSubtitle: p.englishSubtitle ?? null,
            blocks: p.blocks,
            hindiText: p.hindiText || '',
            englishText: p.englishText ?? null,
            characterName: p.characterName ?? null,
            characterDialogue: p.characterDialogue ?? null,
            imagePath: p.imagePath || '/art/library-shoreline-hanuman.webp',
            secondaryImagePath: null,
            assetFileName: p.assetFileName || null,
            pdfFileName: `${bookSlug}.pdf`,
            vignetteImagePath: null,
            altText: p.altText || p.hindiTitle || '',
            decorativeElement: 'none',
            layout: 'classic-spread',
            typography: 'serif-balanced',
            audioAssetPath: null,
          })) as StoryPageDraft[];
          commitPagesChange(merged);
        }
        showToast(
          `ZIP verified: ${bundle.pages.length} pages staged, ${uploadedCount}/${bundle.mediaFiles.length} protected assets synced.`,
        );
      } else {
        showToast('Upload a validated .json story file or .zip story/illustration bundle.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Story bundle validation failed.');
    }
    e.target.value = '';
  };

  const handleOpenExtended27Preview = async () => {
    const res = await withAdminAuth((token) =>
      adminStoryAction(token, {
        action: 'preview_extended_samudra',
        bookSlug: 'samudra-ke-us-paar',
      }),
    );
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    setExtendedPreview(res.preview ?? null);
  };

  const handleApplyExtended27 = async () => {
    const res = await withAdminAuth((token) =>
      adminStoryAction(token, {
        action: 'apply_extended_samudra',
        bookSlug: 'samudra-ke-us-paar',
      }),
    );
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    setExtendedPreview(null);
    await loadAll('samudra-ke-us-paar');
    await refreshCatalogue();
    showToast('27-page Extended Edition applied & synced (existing purchases/progress preserved).');
  };

  const handleRollbackExtended27 = async () => {
    const res = await withAdminAuth((token) =>
      adminStoryAction(token, {
        action: 'rollback_extended_samudra',
        bookSlug: 'samudra-ke-us-paar',
      }),
    );
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    setExtendedPreview(null);
    await loadAll('samudra-ke-us-paar');
    await refreshCatalogue();
    showToast('Rolled back extended edition from saved migration backup.');
  };

  const publicArtOptions = mediaAssets.filter((a) => a.tier === 'public');
  const protectedFileOptions = mediaAssets.filter(
    (a) => a.tier === 'protected' && a.folder === bookSlug,
  );
  const isLockedAsGuest =
    previewRole === 'guest' && currentPage && currentPage.pageNumber > sampleCount;

  return (
    <AdminLayout
      title="Visual Story Builder"
      subtitle="Page-by-page illustration, Devanagari narration, drag ordering, JSON/ZIP import, and 27-page Extended Edition staging."
      actions={
        <>
          <select
            aria-label="Select book for Story Builder"
            value={bookSlug}
            onChange={(e) => setBookSlug(e.target.value)}
            style={{
              padding: '6px 10px',
              borderRadius: '8px',
              border: '1.2px solid var(--adm-border-strong)',
              background: 'var(--adm-card)',
              color: 'var(--adm-ink)',
            }}
          >
            {books.map((b) => (
              <option key={b.slug} value={b.slug}>
                {b.title} ({b.slug})
              </option>
            ))}
            {books.length === 0 && <option value="samudra-ke-us-paar">Samudra Ke Us Paar</option>}
          </select>

          <button type="button" className="admin-btn" onClick={() => setImportModalOpen(true)}>
            Import JSON / ZIP
          </button>

          {bookSlug === 'samudra-ke-us-paar' && (
            <button
              type="button"
              className="admin-btn admin-btn--accent"
              onClick={handleOpenExtended27Preview}
            >
              27-Page Migrator
            </button>
          )}

          <button
            type="button"
            className="admin-btn"
            onClick={() => void saveDraftNow(pages, chapters, false)}
          >
            Save Draft
          </button>
          <button
            type="button"
            className="admin-btn admin-btn--primary"
            onClick={handlePublishLive}
          >
            Publish Story Live
          </button>
        </>
      }
    >
      <div className="admin-toolbar">
        <div className="admin-chip-row">
          <button type="button" className="admin-chip" disabled={undoStack.length === 0} onClick={handleUndo}>
            ↶ Undo
          </button>
          <button type="button" className="admin-chip" disabled={redoStack.length === 0} onClick={handleRedo}>
            ↷ Redo
          </button>
          <span className="adm-status adm-status--draft">
            {autosaveStatus === 'saving'
              ? 'Autosaving draft…'
              : autosaveStatus === 'saved'
                ? 'Draft autosaved'
                : dirty
                  ? 'Unsaved edits'
                  : 'Synced'}
          </span>
        </div>

        <div className="admin-chip-row">
          {snapshots.length > 0 && (
            <>
              <select
                aria-label="Select version snapshot to restore"
                value={selectedSnapshotId}
                onChange={(e) => setSelectedSnapshotId(e.target.value)}
                style={{
                  padding: '4px 8px',
                  borderRadius: '8px',
                  border: '1px solid var(--adm-border-strong)',
                  background: 'var(--adm-card)',
                  color: 'var(--adm-ink)',
                  fontSize: '0.82rem',
                }}
              >
                {snapshots.map((s) => (
                  <option key={s.snapshotId} value={s.snapshotId}>
                    {new Date(s.createdAt).toLocaleString('en-IN', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}{' '}
                    · {s.pageCount}p ({s.reason})
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="admin-chip"
                onClick={handleRestoreSnapshot}
              >
                Restore Snapshot
              </button>
            </>
          )}
          <button
            type="button"
            className={`admin-chip ${previewDevice === 'desktop' ? 'is-active' : ''}`}
            onClick={() => setPreviewDevice('desktop')}
          >
            Desktop
          </button>
          <button
            type="button"
            className={`admin-chip ${previewDevice === 'mobile' ? 'is-active' : ''}`}
            onClick={() => setPreviewDevice('mobile')}
          >
            Mobile
          </button>
          <button
            type="button"
            className={`admin-chip ${previewRole === 'reader' ? 'is-active' : ''}`}
            onClick={() => setPreviewRole('reader')}
          >
            As Purchased Reader
          </button>
          <button
            type="button"
            className={`admin-chip ${previewRole === 'guest' ? 'is-active' : ''}`}
            onClick={() => setPreviewRole('guest')}
          >
            As Guest
          </button>
          <button type="button" className="admin-chip" onClick={() => setFullscreen((p) => !p)}>
            {fullscreen ? 'Exit Fullscreen' : 'Fullscreen Preview'}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="admin-skeleton" />
      ) : (
        <div className="story-builder-grid">
          {/* LEFT PANEL: Page thumbnails, chapters & drag ordering */}
          <aside className="sb-panel" aria-label="Pages and chapters list">
            <div className="admin-toolbar">
              <strong>Pages ({pages.length})</strong>
              <button type="button" className="admin-mini-btn" onClick={handleAddPage}>
                + Add
              </button>
            </div>

            <div className="sb-thumb-list">
              {pages.map((p, idx) => (
                <div
                  key={`${p.pageId}-${idx}`}
                  draggable
                  onDragStart={() => setDragFromIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragFromIdx !== null) movePage(dragFromIdx, idx);
                    setDragFromIdx(null);
                  }}
                  className={`sb-thumb-item ${idx === selectedIdx ? 'is-selected' : ''}`}
                  onClick={() => setSelectedIdx(idx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setSelectedIdx(idx);
                  }}
                >
                  <img
                    src={p.previewUrl || p.imagePath || '/art/library-shoreline-hanuman.webp'}
                    alt=""
                    className="sb-thumb-img"
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '4px' }}>
                      <strong style={{ fontSize: '0.82rem' }}>p.{p.pageNumber}</strong>
                      <span className="adm-status adm-status--draft">
                        {p.tier === 'preview' ? 'Free' : 'Paid'}
                      </span>
                    </div>
                    <div
                      lang="hi"
                      style={{
                        fontSize: '0.78rem',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {p.hindiTitle}
                    </div>
                    <div className="admin-chip-row" style={{ marginTop: '4px' }}>
                      <button
                        type="button"
                        className="admin-mini-btn"
                        aria-label={`Move page ${p.pageNumber} up`}
                        disabled={idx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          movePage(idx, idx - 1);
                        }}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="admin-mini-btn"
                        aria-label={`Move page ${p.pageNumber} down`}
                        disabled={idx === pages.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          movePage(idx, idx + 1);
                        }}
                      >
                        ↓
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="admin-chip-row">
              <button type="button" className="admin-mini-btn" onClick={handleDuplicatePage}>
                Duplicate page
              </button>
              <button type="button" className="admin-mini-btn" onClick={handleDeletePage}>
                Remove page
              </button>
            </div>
          </aside>

          {/* CENTER PANEL: Live Illustrated Book Preview + Story Editing */}
          <section className="sb-panel" aria-label="Live illustrated preview and story editor">
            {currentPage && (
              <>
                <div
                  className={`sb-preview-stage ${previewDevice === 'mobile' ? 'is-mobile' : ''} ${fullscreen ? 'is-fullscreen' : ''}`}
                >
                  {fullscreen && (
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="admin-btn"
                        onClick={() => setFullscreen(false)}
                      >
                        Close Fullscreen
                      </button>
                    </div>
                  )}

                  {isLockedAsGuest ? (
                    <div style={{ textAlign: 'center', padding: '32px 16px' }}>
                      <span className="adm-status adm-status--bad">Protected Page {currentPage.pageNumber}</span>
                      <h3>Locked in Guest Preview</h3>
                      <p>
                        Guest readers only access pages 1–{sampleCount}. Switch preview mode to
                        <strong> As Purchased Reader</strong> to inspect this spread.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <small style={{ letterSpacing: '0.1em', textTransform: 'uppercase', color: '#91401B' }}>
                          {currentPage.sectionLabel || currentPage.chapterTitle || `Page ${String(currentPage.pageNumber).padStart(2, '0')}`}
                        </small>
                        {currentPage.decorativeElement === 'botanical' && (
                          <span style={{ width: '52px', height: '40px', display: 'inline-flex', opacity: 0.72 }}>
                            <BotanicalCorner />
                          </span>
                        )}
                      </div>

                      {(currentPage.previewUrl || currentPage.imagePath) && (
                        <img
                          src={currentPage.previewUrl || currentPage.imagePath || ''}
                          alt={currentPage.altText}
                          style={{
                            width: '100%',
                            maxHeight: '300px',
                            objectFit: 'contain',
                            borderRadius: '8px',
                          }}
                        />
                      )}

                      <div style={{ textAlign: 'center' }}>
                        <h2
                          lang="hi"
                          className="hindi-display"
                          style={{
                            margin: '4px 0',
                            fontSize:
                              currentPage.typography === 'large-devanagari'
                                ? '2rem'
                                : currentPage.typography === 'compact'
                                  ? '1.35rem'
                                  : '1.65rem',
                          }}
                        >
                          {currentPage.hindiTitle}
                        </h2>
                        {currentPage.decorativeElement === 'swash' && (
                          <div style={{ maxWidth: '180px', marginInline: 'auto' }}>
                            <SaffronSwash variant="short" />
                          </div>
                        )}
                        {currentPage.englishSubtitle && (
                          <p style={{ fontStyle: 'italic', margin: '0 0 8px', color: '#69503C' }}>
                            {currentPage.englishSubtitle}
                          </p>
                        )}
                      </div>

                      <div
                        style={{
                          fontSize:
                            currentPage.typography === 'large-devanagari'
                              ? '1.22rem'
                              : currentPage.typography === 'compact'
                                ? '0.96rem'
                                : '1.08rem',
                        }}
                      >
                        <StoryBlocksView
                          blocks={currentPage.blocks}
                          hindiText={currentPage.hindiText}
                        />
                      </div>

                      {currentPage.englishText && (
                        <p style={{ fontStyle: 'italic', color: '#5A4331', margin: 0 }}>
                          {currentPage.englishText}
                        </p>
                      )}

                      {(!currentPage.blocks || currentPage.blocks.length === 0) &&
                        currentPage.characterDialogue && (
                          <blockquote
                            style={{
                              margin: 0,
                              padding: '10px 14px',
                              borderLeft: '3px solid #D58728',
                              background: 'rgba(255,250,240,0.85)',
                              borderRadius: '6px',
                            }}
                          >
                            {currentPage.characterName && <strong>{currentPage.characterName}: </strong>}
                            <span>{currentPage.characterDialogue}</span>
                          </blockquote>
                        )}
                    </>
                  )}
                </div>

                <div className="admin-form-inputs">
                  <div className="admin-input-group">
                    <label htmlFor="sb-ch">Chapter Title</label>
                    <input
                      id="sb-ch"
                      value={currentPage.chapterTitle}
                      onChange={(e) => updateCurrentPage({ chapterTitle: e.target.value })}
                    />
                  </div>
                  <div className="admin-input-group">
                    <label htmlFor="sb-hi-t">Hindi Page Title</label>
                    <input
                      id="sb-hi-t"
                      value={currentPage.hindiTitle}
                      onChange={(e) => updateCurrentPage({ hindiTitle: e.target.value })}
                    />
                  </div>
                  <div className="admin-input-group">
                    <label htmlFor="sb-en-s">English Subtitle</label>
                    <input
                      id="sb-en-s"
                      value={currentPage.englishSubtitle || ''}
                      onChange={(e) => updateCurrentPage({ englishSubtitle: e.target.value || null })}
                    />
                  </div>
                  <div className="admin-input-group admin-input-group--full">
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: '6px',
                      }}
                    >
                      <label style={{ margin: 0 }}>
                        Structured Dialogues &amp; Narration Blocks ({currentPage.blocks?.length ?? 0})
                      </label>
                      <button
                        type="button"
                        className="admin-mini-btn"
                        onClick={() => {
                          const existing = currentPage.blocks ?? [];
                          updateCurrentPageBlocks([...existing, { text: '' }]);
                        }}
                      >
                        + Add Block
                      </button>
                    </div>
                    {currentPage.blocks && currentPage.blocks.length > 0 ? (
                      <div style={{ display: 'grid', gap: '8px' }}>
                        {currentPage.blocks.map((blk, bIdx) => (
                          <div
                            key={bIdx}
                            style={{
                              display: 'grid',
                              gap: '6px',
                              padding: '8px',
                              border: '1px solid var(--adm-border)',
                              borderRadius: '8px',
                              background: 'rgba(255, 250, 240, 0.7)',
                            }}
                          >
                            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                              <input
                                aria-label={`Block ${bIdx + 1} speaker`}
                                value={blk.speaker || ''}
                                placeholder="Speaker (blank for narration, e.g. जामवंत, हनुमान, माता सीता)"
                                style={{ flex: 1 }}
                                onChange={(e) => {
                                  const next = [...(currentPage.blocks ?? [])];
                                  next[bIdx] = {
                                    text: blk.text,
                                    ...(e.target.value ? { speaker: e.target.value } : {}),
                                  };
                                  updateCurrentPageBlocks(next);
                                }}
                              />
                              <button
                                type="button"
                                className="admin-mini-btn"
                                disabled={bIdx === 0}
                                onClick={() => {
                                  const next = [...(currentPage.blocks ?? [])];
                                  const [item] = next.splice(bIdx, 1);
                                  next.splice(bIdx - 1, 0, item);
                                  updateCurrentPageBlocks(next);
                                }}
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                className="admin-mini-btn"
                                disabled={bIdx === (currentPage.blocks?.length ?? 1) - 1}
                                onClick={() => {
                                  const next = [...(currentPage.blocks ?? [])];
                                  const [item] = next.splice(bIdx, 1);
                                  next.splice(bIdx + 1, 0, item);
                                  updateCurrentPageBlocks(next);
                                }}
                              >
                                ↓
                              </button>
                              <button
                                type="button"
                                className="admin-mini-btn"
                                onClick={() => {
                                  const next = (currentPage.blocks ?? []).filter((_, i) => i !== bIdx);
                                  updateCurrentPageBlocks(next);
                                }}
                              >
                                Remove
                              </button>
                            </div>
                            <textarea
                              aria-label={`Block ${bIdx + 1} Hindi text`}
                              rows={2}
                              lang="hi"
                              value={blk.text}
                              onChange={(e) => {
                                const next = [...(currentPage.blocks ?? [])];
                                next[bIdx] = { ...blk, text: e.target.value };
                                updateCurrentPageBlocks(next);
                              }}
                            />
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <div className="admin-input-group admin-input-group--full">
                    <label htmlFor="sb-hi-b">Hindi Narration (Plain Fallback)</label>
                    <textarea
                      id="sb-hi-b"
                      rows={4}
                      value={currentPage.hindiText}
                      onChange={(e) => updateCurrentPage({ hindiText: e.target.value })}
                    />
                  </div>
                  <div className="admin-input-group admin-input-group--full">
                    <label htmlFor="sb-en-b">Optional English Narration / Notes</label>
                    <textarea
                      id="sb-en-b"
                      rows={2}
                      value={currentPage.englishText || ''}
                      onChange={(e) => updateCurrentPage({ englishText: e.target.value || null })}
                    />
                  </div>
                  <div className="admin-input-group">
                    <label htmlFor="sb-cname">Character Name</label>
                    <input
                      id="sb-cname"
                      value={currentPage.characterName || ''}
                      placeholder="e.g. Jamvant / Hanuman"
                      onChange={(e) => updateCurrentPage({ characterName: e.target.value || null })}
                    />
                  </div>
                  <div className="admin-input-group">
                    <label htmlFor="sb-cdial">Character Dialogue</label>
                    <input
                      id="sb-cdial"
                      value={currentPage.characterDialogue || ''}
                      onChange={(e) =>
                        updateCurrentPage({ characterDialogue: e.target.value || null })
                      }
                    />
                  </div>
                </div>
              </>
            )}
          </section>

          {/* RIGHT PANEL: Page Settings, Typography, Image, Layout & Access */}
          <aside className="sb-panel" aria-label="Page settings and typography">
            <strong>Page Settings</strong>
            {currentPage && (
              <div style={{ display: 'grid', gap: '10px' }}>
                <div className="admin-input-group">
                  <label htmlFor="sb-preview-limit">Free Preview Pages (1–N)</label>
                  <input
                    id="sb-preview-limit"
                    type="number"
                    min={0}
                    max={Math.max(1, pages.length)}
                    value={sampleCount}
                    onChange={(e) => handleSampleCountChange(Number(e.target.value))}
                  />
                </div>

                <div className="admin-input-group">
                  <label htmlFor="sb-tier">Access Tier</label>
                  <select
                    id="sb-tier"
                    value={currentPage.tier}
                    onChange={(e) =>
                      updateCurrentPage({
                        tier: e.target.value === 'preview' ? 'preview' : 'protected',
                      })
                    }
                  >
                    <option value="preview">Free Preview (Public)</option>
                    <option value="protected">Protected Paid Page</option>
                  </select>
                </div>

                <div className="admin-input-group">
                  <label htmlFor="sb-layout">Page Layout</label>
                  <select
                    id="sb-layout"
                    value={currentPage.layout}
                    onChange={(e) =>
                      updateCurrentPage({
                        layout: e.target.value as StoryPageDraft['layout'],
                      })
                    }
                  >
                    <option value="classic-spread">Classic Spread</option>
                    <option value="image-top">Full Image Top</option>
                    <option value="dialogue-focus">Dialogue Focus</option>
                    <option value="epilogue">Ram Setu Epilogue</option>
                  </select>
                </div>

                <div className="admin-input-group">
                  <label htmlFor="sb-typo">Typography Scale</label>
                  <select
                    id="sb-typo"
                    value={currentPage.typography}
                    onChange={(e) =>
                      updateCurrentPage({
                        typography: e.target.value as StoryPageDraft['typography'],
                      })
                    }
                  >
                    <option value="serif-balanced">Balanced Devanagari &amp; Serif</option>
                    <option value="large-devanagari">Large Children’s Reader</option>
                    <option value="compact">Compact Editorial</option>
                  </select>
                </div>

                <div className="admin-input-group">
                  <label htmlFor="sb-deco">Decorative Flourish</label>
                  <select
                    id="sb-deco"
                    value={currentPage.decorativeElement}
                    onChange={(e) =>
                      updateCurrentPage({
                        decorativeElement: e.target.value as StoryPageDraft['decorativeElement'],
                      })
                    }
                  >
                    <option value="none">None</option>
                    <option value="swash">Saffron Swash</option>
                    <option value="botanical">Botanical Sprig</option>
                    <option value="tape">Washi Tape Corners</option>
                    <option value="waves">Ocean Border</option>
                  </select>
                </div>

                <div className="admin-input-group">
                  <label htmlFor="sb-img">Preview Illustration</label>
                  <select
                    id="sb-img"
                    value={currentPage.imagePath || ''}
                    onChange={(e) => updateCurrentPage({ imagePath: e.target.value || null })}
                  >
                    <option value="">Select public /art image…</option>
                    {publicArtOptions.map((a) => (
                      <option key={a.id} value={a.publicOrApiPath}>
                        {a.fileName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="admin-input-group">
                  <label htmlFor="sb-asset">Protected Server Asset File</label>
                  <input
                    id="sb-asset"
                    list="protected-asset-options"
                    value={currentPage.assetFileName || ''}
                    placeholder="page-11.webp"
                    onChange={(e) =>
                      updateCurrentPage({ assetFileName: e.target.value.trim() || null })
                    }
                  />
                  <datalist id="protected-asset-options">
                    {protectedFileOptions.map((a) => (
                      <option key={a.id} value={a.fileName} />
                    ))}
                  </datalist>
                </div>

                <div className="admin-input-group">
                  <label htmlFor="sb-sec-img">Secondary Illustration URL</label>
                  <input
                    id="sb-sec-img"
                    value={currentPage.secondaryImagePath || ''}
                    placeholder="/art/scene-flight.webp"
                    onChange={(e) =>
                      updateCurrentPage({ secondaryImagePath: e.target.value || null })
                    }
                  />
                </div>

                <div className="admin-input-group">
                  <label htmlFor="sb-alt">Illustration Alt Text</label>
                  <textarea
                    id="sb-alt"
                    rows={2}
                    value={currentPage.altText}
                    onChange={(e) => updateCurrentPage({ altText: e.target.value })}
                  />
                </div>

                <div className="admin-input-group">
                  <label htmlFor="sb-audio">Future Audio Ref (Optional)</label>
                  <input
                    id="sb-audio"
                    value={currentPage.audioAssetPath || ''}
                    placeholder="https://…/narration-04.mp3"
                    onChange={(e) =>
                      updateCurrentPage({ audioAssetPath: e.target.value || null })
                    }
                  />
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Import JSON / ZIP Dialog */}
      <Dialog
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Import Validated Story JSON or Illustration ZIP"
        maxWidth="540px"
      >
        <div style={{ display: 'grid', gap: '12px' }}>
          <p className="admin-page-sub">
            Strictly validates JSON schema, filenames, image extensions (`.webp/.png/.jpg/.pdf`),
            file sizes (&lt;= 8 MB per entry, 35 MB archive), and page sequence. No uploaded code is
            ever executed.
          </p>
          <input
            type="file"
            accept=".json,.zip"
            onChange={handleImportFile}
            aria-label="Choose story JSON or ZIP archive"
          />
          {stagedZipMediaCount > 0 && (
            <p className="adm-status adm-status--ok">
              {stagedZipMediaCount} verified media files processed from ZIP.
            </p>
          )}
          {importWarnings.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.84rem' }}>
              {importWarnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}
        </div>
      </Dialog>

      {/* 27-Page Extended Samudra Migration Preview Modal */}
      <Dialog
        open={extendedPreview !== null}
        onClose={() => setExtendedPreview(null)}
        title="27-Page Extended Edition Migration Preview — Samudra Ke Us Paar"
        maxWidth="700px"
      >
        {extendedPreview && (
          <div style={{ display: 'grid', gap: '12px' }}>
            <div className="admin-kpi-grid">
              <div className="admin-kpi-card">
                <span className="admin-kpi-card__label">Price &amp; Access</span>
                <span className="admin-kpi-card__value">₹49 · 27 Pages</span>
                <span className="admin-kpi-card__hint">Free preview 1–3 · Protected 4–27</span>
              </div>
              <div className="admin-kpi-card">
                <span className="admin-kpi-card__label">Preserved 1–8</span>
                <span className="admin-kpi-card__value">{String(extendedPreview.preservedPagesCount)} pages</span>
                <span className="admin-kpi-card__hint">Purchases, progress &amp; bookmarks untouched</span>
              </div>
              <div className="admin-kpi-card">
                <span className="admin-kpi-card__label">Missing Disk Assets</span>
                <span className="admin-kpi-card__value">{String(extendedPreview.missingAssetsCount)} files</span>
                <span className="admin-kpi-card__hint">No missing art invented automatically</span>
              </div>
            </div>

            <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '0.88rem' }}>
              {((extendedPreview.planSummary as string[]) || []).map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>

            <div className="admin-chip-row">
              <button
                type="button"
                className="admin-btn admin-btn--primary"
                onClick={handleApplyExtended27}
              >
                Apply 27-Page Edition
              </button>
              <button
                type="button"
                className="admin-btn"
                onClick={handleRollbackExtended27}
              >
                Rollback Backup
              </button>
              <button type="button" className="admin-btn" onClick={() => setExtendedPreview(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </AdminLayout>
  );
};
