import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { SAMUDRA_CHAPTERS, type ChapterDefinition } from '../data/samplePages';
import type { ReaderPageItem } from '../lib/backendApi';
import { submitBookReview, trackStoreAnalytics } from '../lib/adminApi';
import { useStore } from '../state/storeContext';
import { formatInrFromPaise } from '../utils/currency';
import {
  type FontScaleLevel,
  type ReaderAnimationMode,
  loadReaderPrefs,
  playPageTurnSound,
  saveReaderPrefs,
} from '../utils/readerSound';
import { scheduleAdjacentPreload } from '../utils/readerPreloader';
import { PageControls } from '../components/PageControls';
import { EmptyState } from '../components/EmptyState';
import { InkButton } from '../components/InkButton';
import { StoryBlocksView } from '../components/StoryBlocksView';
import {
  BotanicalCorner,
  IconArrowLeft,
  IconBookmark,
  IconChapters,
  IconClose,
  IconFullscreen,
  LotusDivider,
  SaffronSwash,
} from '../components/SketchIcons';
import { usePageMeta } from '../utils/usePageMeta';
import './ReaderPage.css';

const DUST_PARTICLES = [0, 1, 2, 3, 4, 5, 6] as const;

export const ReaderPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    authReady,
    isLoadingAccount,
    isSignedIn,
    userId,
    firebaseConfigured,
    firebaseConfigError,
    getBookBySlug,
    isBookOwned,
    isBookFreeToRead,
    canReadBookNow,
    getReadingProgress,
    setLastReadPage,
    resetReadingProgress,
    togglePageBookmark,
    isPageBookmarked,
    loadEntitledBookPages,
    refreshAccountSnapshot,
    withAdminAuth,
    showToast,
  } = useStore();

  const book = getBookBySlug(slug);
  const owned = book ? isBookOwned(book.slug) : false;
  const freeMode = book ? isBookFreeToRead(book) : false;
  const hasAccess = book ? canReadBookNow(book) : false;

  const [allPages, setAllPages] = useState<ReaderPageItem[]>([]);
  const [chaptersMeta, setChaptersMeta] = useState<ChapterDefinition[]>([]);
  const [editionCredit, setEditionCredit] = useState<string | null>(null);
  const [pagesLoading, setPagesLoading] = useState(false);
  const [pagesError, setPagesError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const initialPrefs = useMemo(() => loadReaderPrefs(), []);
  const [fontScale, setFontScale] = useState<FontScaleLevel>(initialPrefs.fontScale);
  const [soundMuted, setSoundMuted] = useState<boolean>(initialPrefs.soundMuted);
  const [animationMode, setAnimationMode] = useState<ReaderAnimationMode>(
    initialPrefs.animationMode,
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [chaptersOpen, setChaptersOpen] = useState(false);
  const [jumpInput, setJumpInput] = useState('');
  const [turnDirection, setTurnDirection] = useState<'open' | 'next' | 'prev'>('open');
  const [slideAnimClass, setSlideAnimClass] = useState<string>('');
  const [activeTurn, setActiveTurn] = useState<{
    id: number;
    mode: 'flip' | 'slide';
    direction: 'next' | 'prev';
    fromPage: ReaderPageItem;
    toPage: ReaderPageItem;
  } | null>(null);
  const [showCompletion, setShowCompletion] = useState(false);

  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  const readerRootRef = useRef<HTMLDivElement>(null);
  const bindingRef = useRef<HTMLDivElement>(null);
  const chaptersToggleRef = useRef<HTMLButtonElement>(null);
  const settingsWrapRef = useRef<HTMLDivElement>(null);
  const chapterBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const textScrollRef = useRef<HTMLDivElement>(null);
  const touchGestureRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    lastDx: number;
    axis: 'none' | 'horizontal' | 'vertical';
  } | null>(null);
  const turnTimerRef = useRef<number | null>(null);
  const turnIdRef = useRef(0);
  const pageEnteredAtRef = useRef<number>(Date.now());
  const lastTrackedKeyRef = useRef<string | null>(null);
  const completionTrackedSlugRef = useRef<string | null>(null);
  const pendingProgressRef = useRef<{ slug: string; page: number; seconds: number } | null>(null);
  const progressFlushTimerRef = useRef<number | null>(null);

  useEffect(() => {
    saveReaderPrefs({ fontScale, soundMuted, animationMode });
  }, [fontScale, soundMuted, animationMode]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (settingsWrapRef.current && !settingsWrapRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [settingsOpen]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // Load protected + preview pages strictly from authenticated server endpoint.
  useEffect(() => {
    setAllPages([]);
    setChaptersMeta([]);
    setPagesError(null);

    if (!authReady || isLoadingAccount || !book || !hasAccess || !firebaseConfigured) {
      return;
    }

    const ac = new AbortController();
    setPagesLoading(true);

    loadEntitledBookPages(book.slug, ac.signal)
      .then((res) => {
        if (ac.signal.aborted) return;
        if (!res.ok) {
          if (res.status === 403) {
            void refreshAccountSnapshot();
          }
          setPagesError(res.message);
          return;
        }
        setAllPages(res.pages);
        if (Array.isArray(res.chapters) && res.chapters.length > 0) {
          setChaptersMeta(res.chapters);
        } else if (book.slug === 'samudra-ke-us-paar') {
          setChaptersMeta(SAMUDRA_CHAPTERS);
        }
        if (res.credit) setEditionCredit(res.credit);
      })
      .finally(() => {
        if (!ac.signal.aborted) setPagesLoading(false);
      });

    return () => {
      ac.abort();
    };
  }, [
    authReady,
    isLoadingAccount,
    isSignedIn,
    userId,
    book,
    hasAccess,
    firebaseConfigured,
    reloadNonce,
    loadEntitledBookPages,
    refreshAccountSnapshot,
  ]);

  const savedProgress = book
    ? getReadingProgress(book.slug)
    : { lastPage: 1, bookmarks: [], updatedAtIso: '' };

  const totalPages = Math.max(allPages.length || 0, book?.totalPages || 27);
  const pageParamRaw = searchParams.get('page');
  const parsedParam = pageParamRaw !== null ? Number(pageParamRaw) : savedProgress.lastPage;
  const currentPage = Number.isFinite(parsedParam)
    ? Math.max(1, Math.min(totalPages, Math.floor(parsedParam)))
    : 1;

  const progressPct = Math.round((currentPage / Math.max(totalPages, 1)) * 100);
  const isBookCompleted = currentPage >= totalPages || showCompletion;

  usePageMeta({
    title: book
      ? `Reading (${currentPage}/${totalPages}) · ${book.title} — Chitrayan`
      : 'Reader — Chitrayan',
    description: 'Illustrated Hindi spread reader for Chitrayan.',
    noIndex: true,
  });

  const flushPendingProgress = useCallback(() => {
    if (progressFlushTimerRef.current !== null) {
      window.clearTimeout(progressFlushTimerRef.current);
      progressFlushTimerRef.current = null;
    }
    const pending = pendingProgressRef.current;
    if (!pending) return;
    pendingProgressRef.current = null;
    void setLastReadPage(pending.slug, pending.page, pending.seconds);
  }, [setLastReadPage]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushPendingProgress();
    };
    const onPageHide = () => flushPendingProgress();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      flushPendingProgress();
      if (turnTimerRef.current !== null) {
        window.clearTimeout(turnTimerRef.current);
      }
    };
  }, [flushPendingProgress]);

  // Smart adjacent page preloading & HTMLImageElement.decode()
  useEffect(() => {
    if (!book || !hasAccess || allPages.length === 0) return;
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 860;
    return scheduleAdjacentPreload({
      scopeKey: `${userId || 'guest'}:${book.slug}`,
      pages: allPages,
      currentPage,
      direction: turnDirection,
      isMobile: isMobileViewport,
    });
  }, [book, hasAccess, allPages, currentPage, turnDirection, userId]);

  useEffect(() => {
    if (!authReady || !book || !hasAccess || pagesError || allPages.length === 0) {
      return;
    }
    if (isSignedIn) {
      const trackKey = `${book.slug}:${currentPage}`;
      if (lastTrackedKeyRef.current !== trackKey) {
        const elapsedSec =
          lastTrackedKeyRef.current !== null
            ? Math.min(600, Math.max(0, Math.round((Date.now() - pageEnteredAtRef.current) / 1000)))
            : 0;
        pageEnteredAtRef.current = Date.now();
        lastTrackedKeyRef.current = trackKey;
        const prevPending = pendingProgressRef.current;
        pendingProgressRef.current = {
          slug: book.slug,
          page: currentPage,
          seconds: (prevPending?.slug === book.slug ? prevPending.seconds : 0) + elapsedSec,
        };
        if (progressFlushTimerRef.current !== null) {
          window.clearTimeout(progressFlushTimerRef.current);
        }
        progressFlushTimerRef.current = window.setTimeout(flushPendingProgress, 650);
      }
    }
    if (currentPage >= totalPages && completionTrackedSlugRef.current !== book.slug) {
      completionTrackedSlugRef.current = book.slug;
      trackStoreAnalytics('book_complete', book.slug);
    }
    if (Number(searchParams.get('page')) !== currentPage) {
      setSearchParams({ page: String(currentPage) }, { replace: true });
    }
  }, [
    authReady,
    book,
    isSignedIn,
    hasAccess,
    pagesError,
    allPages.length,
    currentPage,
    totalPages,
    searchParams,
    setSearchParams,
    flushPendingProgress,
  ]);

  useEffect(() => {
    if (textScrollRef.current) {
      textScrollRef.current.scrollTop = 0;
    }
  }, [currentPage, showCompletion]);

  const resolveEffectiveAnimation = useCallback((): ReaderAnimationMode => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    ) {
      return 'instant';
    }
    if (animationMode === 'flip' && typeof window !== 'undefined' && window.innerWidth < 860) {
      return 'slide';
    }
    return animationMode;
  }, [animationMode]);

  const goToPage = useCallback(
    (nextPage: number) => {
      const clamped = Math.max(1, Math.min(totalPages, nextPage));
      setShowCompletion(false);
      if (clamped !== currentPage) {
        const dir: 'next' | 'prev' = clamped > currentPage ? 'next' : 'prev';
        setTurnDirection(dir);
        playPageTurnSound(soundMuted);

        if (turnTimerRef.current !== null) {
          window.clearTimeout(turnTimerRef.current);
          turnTimerRef.current = null;
        }

        const effectiveMode = resolveEffectiveAnimation();
        const fromItem =
          allPages.find((p) => p.pageNumber === currentPage) ?? allPages[currentPage - 1];
        const toItem = allPages.find((p) => p.pageNumber === clamped) ?? allPages[clamped - 1];

        if (effectiveMode === 'flip' && fromItem && toItem) {
          turnIdRef.current += 1;
          setSlideAnimClass('');
          setActiveTurn({
            id: turnIdRef.current,
            mode: 'flip',
            direction: dir,
            fromPage: fromItem,
            toPage: toItem,
          });
          turnTimerRef.current = window.setTimeout(() => {
            setActiveTurn(null);
            turnTimerRef.current = null;
          }, 410);
        } else if (effectiveMode === 'slide') {
          setActiveTurn(null);
          setSlideAnimClass('');
          window.requestAnimationFrame(() => {
            setSlideAnimClass(`book-spread--slide-${dir}`);
          });
          turnTimerRef.current = window.setTimeout(() => {
            setSlideAnimClass('');
            turnTimerRef.current = null;
          }, 280);
        } else {
          setActiveTurn(null);
          setSlideAnimClass('');
        }

        setSearchParams({ page: String(clamped) }, { replace: false });
      }
    },
    [currentPage, totalPages, soundMuted, allPages, resolveEffectiveAnimation, setSearchParams],
  );

  const handleStartOver = useCallback(() => {
    if (!book) return;
    setChaptersOpen(false);
    setShowCompletion(false);
    setActiveTurn(null);
    setSlideAnimClass('');
    setTurnDirection('open');
    playPageTurnSound(soundMuted);
    setSearchParams({ page: '1' }, { replace: false });
    void resetReadingProgress(book.slug);
    showToast('Restarted at page 1');
  }, [book, soundMuted, resetReadingProgress, setSearchParams, showToast]);

  const handleNextOrFinish = useCallback(() => {
    if (currentPage >= totalPages) {
      setTurnDirection('next');
      setShowCompletion(true);
      playPageTurnSound(soundMuted);
      if (book) trackStoreAnalytics('book_complete', book.slug);
      return;
    }
    goToPage(currentPage + 1);
  }, [currentPage, totalPages, book, soundMuted, goToPage]);

  const handleCycleFontScale = () => {
    setFontScale((prev) =>
      prev === 'normal' ? 'large' : prev === 'large' ? 'xlarge' : 'normal',
    );
  };

  const handleToggleFullscreen = async () => {
    const el = readerRootRef.current;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el && typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen();
      } else {
        showToast('Fullscreen view is not supported in this browser.');
      }
    } catch {
      showToast('Fullscreen view could not be toggled in this browser.');
    }
  };

  useEffect(() => {
    if (!chaptersOpen) return;
    const raf = window.requestAnimationFrame(() => {
      const targetBtn =
        chapterBtnRefs.current[currentPage - 1] ?? chapterBtnRefs.current[0];
      targetBtn?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [chaptersOpen, currentPage]);

  const closeChapters = useCallback((restoreFocus = false) => {
    setChaptersOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        chaptersToggleRef.current?.focus();
      });
    }
  }, []);

  useEffect(() => {
    if (!book || !hasAccess) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === 'Escape') {
        if (chaptersOpen) {
          e.preventDefault();
          closeChapters(true);
          return;
        }
        if (showCompletion) {
          e.preventDefault();
          setShowCompletion(false);
          return;
        }
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        } else {
          navigate('/my-books');
        }
        return;
      }
      if (chaptersOpen || showCompletion) return;
      if (e.key === 'ArrowLeft' && currentPage > 1) {
        e.preventDefault();
        goToPage(currentPage - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNextOrFinish();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [book, hasAccess, currentPage, chaptersOpen, showCompletion, goToPage, handleNextOrFinish, navigate, closeChapters]);

  const effectiveChapters: ChapterDefinition[] = useMemo(() => {
    if (chaptersMeta.length > 0) return chaptersMeta;
    if (book?.slug === 'samudra-ke-us-paar') return SAMUDRA_CHAPTERS;
    if (allPages.length === 0) return [];
    return [
      {
        chapterId: 'ch-1',
        order: 1,
        title: book?.title || 'Story Chapters',
        hindiTitle: book?.hindiTitle || 'अध्याय',
        startPage: 1,
        endPage: allPages.length,
        thumbnailPath: book?.coverPortraitImage || '/art/library-shoreline-hanuman.webp',
      },
    ];
  }, [chaptersMeta, book, allPages.length]);

  const handleSubmitCompletionReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!book || !reviewText.trim()) return;
    setSubmittingReview(true);
    const res = await withAdminAuth((token) =>
      submitBookReview(token, {
        bookSlug: book.slug,
        rating,
        comment: reviewText.trim(),
      }),
    );
    setSubmittingReview(false);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    setReviewText('');
    setReviewSubmitted(true);
    showToast('Your reflection has been submitted cleanly.');
  };

  if (!book) {
    return (
      <div className="reader-page">
        <main id="main-content" className="app-main container-sketch reader-guard">
          <EmptyState
            variant="search"
            title="Story not found"
            description="We could not locate that book in Chitrayan."
            actionLabel="Explore books"
            actionTo="/explore"
          />
        </main>
      </div>
    );
  }

  if (!authReady || isLoadingAccount) {
    return (
      <div className="reader-page">
        <main id="main-content" className="app-main container-sketch reader-guard">
          <div className="reader-loading">Verifying your reading access…</div>
        </main>
      </div>
    );
  }

  if (!firebaseConfigured) {
    return (
      <div className="reader-page">
        <main id="main-content" className="app-main container-sketch reader-guard">
          <EmptyState
            variant="bookshelf"
            title="Reader offline"
            description={
              firebaseConfigError ||
              'Backend configuration is pending. Protected story delivery is unavailable without Firebase.'
            }
            actionLabel="Back to book"
            actionTo={`/books/${book.slug}`}
          />
        </main>
      </div>
    );
  }

  if (!isSignedIn && !hasAccess) {
    const returnTo = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/sign-in?returnTo=${returnTo}`} replace />;
  }

  if (!hasAccess) {
    const priceLabel = book.pricePaise !== null ? formatInrFromPaise(book.pricePaise) : '';
    const returnTo = encodeURIComponent(`${location.pathname}${location.search}`);
    return (
      <div className="reader-page">
        <header className="reader-bar">
          <div className="container-sketch reader-bar__inner">
            <Link
              to={isSignedIn ? '/my-books' : `/books/${book.slug}`}
              className="reader-bar__back"
            >
              <IconArrowLeft size={18} />
              <span>{isSignedIn ? 'My Books' : 'Back to book'}</span>
            </Link>
            <span className="reader-bar__title">{book.title}</span>
            <span aria-hidden="true" className="reader-bar__spacer" />
          </div>
        </header>
        <main id="main-content" className="app-main container-sketch reader-guard">
          <div className="reader-locked-card">
            {freeMode ? (
              <>
                <span className="price-badge price-badge--free price-badge--inline">
                  FREE TO READ
                </span>
                <h1>Continue reading for free</h1>
                <p>
                  Sign in with a free Chitrayan account to unlock all {book.totalPages} illustrated pages of <strong>{book.title}</strong> and save your progress.
                </p>
                <div className="reader-locked-card__actions">
                  <InkButton to={`/sign-in?returnTo=${returnTo}`} variant="primary">
                    Sign in to Continue
                  </InkButton>
                  <InkButton to={`/books/${book.slug}/preview?page=1`} variant="outline">
                    Free Preview (Pages 1–{book.samplePageCount || 3})
                  </InkButton>
                </div>
              </>
            ) : (
              <>
                <img
                  src="/art/motif-brass-lock.webp"
                  alt="Brass padlock"
                  className="reader-locked-card__lock"
                />
                <h1>This story is locked</h1>
                <p>
                  Unlock <strong>{book.title}</strong> to read all {book.totalPages} illustrated pages, or try the free sample preview first.
                </p>
                <div className="reader-locked-card__actions">
                  {book.availability === 'available' ? (
                    <>
                      <InkButton to={`/checkout/${book.slug}`} variant="primary">
                        Buy Complete Book {priceLabel}
                      </InkButton>
                      <InkButton to={`/books/${book.slug}/preview?page=1`} variant="outline">
                        Free Preview (Pages 1–{book.samplePageCount || 3})
                      </InkButton>
                    </>
                  ) : (
                    <InkButton to={`/books/${book.slug}`} variant="outline">
                      Back to book
                    </InkButton>
                  )}
                </div>
              </>
            )}
          </div>
        </main>
      </div>
    );
  }

  if (pagesError) {
    return (
      <div className="reader-page">
        <header className="reader-bar">
          <div className="container-sketch reader-bar__inner">
            <Link to="/my-books" className="reader-bar__back">
              <IconArrowLeft size={18} />
              <span>My Books</span>
            </Link>
            <span className="reader-bar__title">{book.title}</span>
            <span aria-hidden="true" className="reader-bar__spacer" />
          </div>
        </header>
        <main id="main-content" className="app-main container-sketch reader-guard">
          <EmptyState
            variant="bookshelf"
            title="Could not load protected story pages"
            description={pagesError}
            actionLabel="Try again"
            onAction={() => setReloadNonce((n) => n + 1)}
          />
        </main>
      </div>
    );
  }

  const pageContent = allPages.find((p) => p.pageNumber === currentPage) ?? allPages[currentPage - 1];
  const bookmarkedThisPage = isPageBookmarked(book.slug, currentPage);
  const currentChapter =
    effectiveChapters.find((ch) => currentPage >= ch.startPage && currentPage <= ch.endPage) ??
    effectiveChapters[0];
  const displayCredit =
    editionCredit || book.credit || 'रामायण का रचनात्मक पुनर्कथन · एआई की सहायता से बने चित्र';

  return (
    <div ref={readerRootRef} className="reader-page reader--book-open">
      {/* Subtle floating golden dust particles — paused during active flip to preserve 60fps */}
      {!activeTurn && (
        <div className="reader-dust-layer" aria-hidden="true">
          {DUST_PARTICLES.map((idx) => (
            <span key={idx} className={`reader-dust-mote reader-dust-mote--${idx}`} />
          ))}
        </div>
      )}

      <header className="reader-bar">
        <div className="container-sketch reader-bar__inner">
          <Link to="/my-books" className="reader-bar__back">
            <IconArrowLeft size={18} />
            <span>My Books</span>
          </Link>

          <div className="reader-bar__center">
            <span className="reader-bar__title">
              {book.hindiTitle ? `${book.hindiTitle} · ${book.title}` : book.title}
            </span>
            <div className="reader-bar__progress-row">
              {freeMode && !owned && (
                <span className="reader-bar__free-pill">FREE TO READ</span>
              )}
              <span className="reader-bar__pct">
                {currentPage}/{totalPages} · {progressPct}%
              </span>
              {isBookCompleted && <span className="reader-bar__done-pill">Completed</span>}
            </div>
          </div>

          <div className="reader-bar__actions">
            {currentPage > 1 && (
              <button
                type="button"
                className="reader-bar__icon-btn"
                aria-label="Start over at page 1"
                title="Start over at page 1"
                onClick={handleStartOver}
              >
                <span className="reader-bar__btn-label">Start over</span>
              </button>
            )}

            <button
              ref={chaptersToggleRef}
              type="button"
              className={`reader-bar__icon-btn reader-bar__chapters-btn ${chaptersOpen ? 'is-active' : ''}`}
              aria-expanded={chaptersOpen}
              aria-controls="reader-chapter-index"
              aria-label="Chapters"
              title="Chapter index"
              onClick={() => setChaptersOpen((prev) => !prev)}
            >
              <IconChapters size={20} />
              <span className="reader-bar__btn-label">Chapters</span>
            </button>

            <button
              type="button"
              className={`reader-bar__icon-btn ${soundMuted ? '' : 'is-active'}`}
              aria-pressed={!soundMuted}
              aria-label={soundMuted ? 'Unmute page turn sound' : 'Mute page turn sound'}
              title={soundMuted ? 'Page sound muted' : 'Page sound on'}
              onClick={() => setSoundMuted((m) => !m)}
            >
              <span aria-hidden="true">{soundMuted ? '🔇' : '🔊'}</span>
            </button>

            <div ref={settingsWrapRef} style={{ position: 'relative' }}>
              <button
                type="button"
                className={`reader-bar__icon-btn ${settingsOpen ? 'is-active' : ''}`}
                aria-expanded={settingsOpen}
                aria-label="Reader settings"
                title="Page turn & reading settings"
                onClick={() => setSettingsOpen((prev) => !prev)}
              >
                <span aria-hidden="true">⚙</span>
              </button>

              {settingsOpen && (
                <div
                  className="reader-settings-popover"
                  role="dialog"
                  aria-label="Reader preferences"
                >
                  <div className="reader-settings-popover__head">
                    <span>Reader settings</span>
                    <button
                      type="button"
                      className="reader-bar__icon-btn"
                      aria-label="Close reader settings"
                      onClick={() => setSettingsOpen(false)}
                    >
                      <IconClose size={16} />
                    </button>
                  </div>

                  <div className="reader-settings-popover__group">
                    <span className="reader-settings-popover__label">Page turn animation</span>
                    <div className="reader-settings-popover__choices">
                      {(
                        [
                          { id: 'flip', label: 'Realistic Flip' },
                          { id: 'slide', label: 'Smooth Slide' },
                          { id: 'instant', label: 'Instant' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`reader-settings-chip ${animationMode === opt.id ? 'is-active' : ''}`}
                          aria-pressed={animationMode === opt.id}
                          onClick={() => setAnimationMode(opt.id)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="reader-settings-popover__group">
                    <span className="reader-settings-popover__label">Hindi text size</span>
                    <div className="reader-settings-popover__choices">
                      {(
                        [
                          { id: 'normal', label: 'Standard' },
                          { id: 'large', label: 'Large' },
                          { id: 'xlarge', label: 'Extra Large' },
                        ] as const
                      ).map((sz) => (
                        <button
                          key={sz.id}
                          type="button"
                          className={`reader-settings-chip ${fontScale === sz.id ? 'is-active' : ''}`}
                          aria-pressed={fontScale === sz.id}
                          onClick={() => setFontScale(sz.id)}
                        >
                          {sz.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              className={`reader-bar__icon-btn ${bookmarkedThisPage ? 'is-bookmarked' : ''}`}
              aria-pressed={bookmarkedThisPage}
              aria-label={
                bookmarkedThisPage
                  ? `Remove page ${currentPage} bookmark`
                  : `Bookmark reading page ${currentPage}`
              }
              title={
                bookmarkedThisPage
                  ? `Page ${currentPage} bookmarked`
                  : `Bookmark page ${currentPage}`
              }
              onClick={() => {
                void togglePageBookmark(book.slug, currentPage);
              }}
            >
              <IconBookmark size={21} filled={bookmarkedThisPage} />
              <span className="reader-bar__page-tag">{currentPage}</span>
            </button>

            <button
              type="button"
              className="reader-bar__icon-btn"
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              onClick={handleToggleFullscreen}
            >
              <IconFullscreen size={20} active={isFullscreen} />
            </button>
          </div>
        </div>
        <div className="reader-bar__track" aria-hidden="true">
          <div className="reader-bar__track-fill" style={{ width: `${progressPct}%` }} />
        </div>
      </header>

      {chaptersOpen && (
        <div
          id="reader-chapter-index"
          className="reader-chapters-drawer"
          role="region"
          aria-label="Story chapters"
        >
          <div className="container-sketch reader-chapters-drawer__inner">
            <div className="reader-chapters-drawer__head">
              <div>
                <h2 className="reader-chapters-drawer__title">
                  अध्याय सूची · Chapters ({effectiveChapters.length})
                </h2>
                <p className="reader-chapters-drawer__sub">
                  Page {currentPage} of {totalPages} ({progressPct}% completed)
                  {currentChapter ? ` · ${currentChapter.title}` : ''}
                </p>
              </div>
              <div className="reader-chapters-drawer__quick">
                <form
                  className="reader-jump-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const p = Number(jumpInput);
                    if (Number.isFinite(p) && p >= 1 && p <= totalPages) {
                      goToPage(Math.floor(p));
                      closeChapters(false);
                      setJumpInput('');
                    }
                  }}
                >
                  <label htmlFor="reader-jump-page" className="sr-only">
                    Jump to page number
                  </label>
                  <input
                    id="reader-jump-page"
                    type="number"
                    min={1}
                    max={totalPages}
                    value={jumpInput}
                    onChange={(e) => setJumpInput(e.target.value)}
                    placeholder={`1–${totalPages}`}
                    className="reader-jump-form__input"
                  />
                  <button type="submit" className="reader-jump-form__btn">
                    Go
                  </button>
                </form>

                {savedProgress.lastPage > 1 && savedProgress.lastPage !== currentPage && (
                  <button
                    type="button"
                    className="reader-jump-form__btn"
                    onClick={() => {
                      goToPage(savedProgress.lastPage);
                      closeChapters(false);
                    }}
                  >
                    Continue ({savedProgress.lastPage})
                  </button>
                )}

                <button
                  type="button"
                  className="reader-chapters-drawer__close"
                  aria-label="Close chapters"
                  onClick={() => closeChapters(true)}
                >
                  <IconClose size={20} />
                </button>
              </div>
            </div>

            {effectiveChapters.length > 0 && (
              <div className="reader-chapter-cards" role="group" aria-label="Story chapter cards">
                {effectiveChapters.map((ch) => {
                  const isActiveCh = currentPage >= ch.startPage && currentPage <= ch.endPage;
                  return (
                    <button
                      key={ch.chapterId}
                      type="button"
                      className={`reader-chapter-card ${isActiveCh ? 'is-active' : ''}`}
                      onClick={() => {
                        goToPage(ch.startPage);
                        closeChapters(false);
                      }}
                    >
                      <img
                        src={ch.thumbnailPath}
                        alt=""
                        className="reader-chapter-card__thumb"
                        loading="lazy"
                      />
                      <span className="reader-chapter-card__meta">
                        <strong lang="hi" className="hindi-display">
                          {ch.hindiTitle ? `${ch.order}. ${ch.hindiTitle}` : ch.title}
                        </strong>
                        <span>
                          Pages {ch.startPage}–{ch.endPage}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <ol className="reader-chapters-list">
              {allPages.map((chapter, idx) => {
                const isCurrent = chapter.pageNumber === currentPage;
                const isSavedBookmark = isPageBookmarked(book.slug, chapter.pageNumber);
                return (
                  <li key={chapter.pageNumber}>
                    <button
                      ref={(el) => {
                        chapterBtnRefs.current[idx] = el;
                      }}
                      type="button"
                      className={`reader-chapters-item ${isCurrent ? 'is-current' : ''}`}
                      aria-current={isCurrent ? 'page' : undefined}
                      onClick={() => {
                        goToPage(chapter.pageNumber);
                        closeChapters(false);
                      }}
                      onKeyDown={(e) => {
                        const count = allPages.length;
                        if (count === 0) return;
                        let targetIdx: number | null = null;
                        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
                          targetIdx = (idx + 1) % count;
                        } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
                          targetIdx = (idx - 1 + count) % count;
                        } else if (e.key === 'Home') {
                          targetIdx = 0;
                        } else if (e.key === 'End') {
                          targetIdx = count - 1;
                        }
                        if (targetIdx !== null) {
                          e.preventDefault();
                          chapterBtnRefs.current[targetIdx]?.focus();
                        }
                      }}
                    >
                      <span className="reader-chapters-item__num">
                        {String(chapter.pageNumber).padStart(2, '0')}
                      </span>
                      <span className="reader-chapters-item__titles">
                        <strong lang="hi" className="hindi-display">
                          {chapter.hindiTitle}
                        </strong>
                        {(chapter.sectionLabel || chapter.englishSubtitle) && (
                          <span className="reader-chapters-item__en">
                            {chapter.sectionLabel || chapter.englishSubtitle}
                          </span>
                        )}
                      </span>
                      <span className="reader-chapters-item__badges">
                        {isSavedBookmark && (
                          <span className="reader-chapters-item__bm" title="Bookmarked page">
                            <IconBookmark size={14} filled />
                          </span>
                        )}
                        {isCurrent && (
                          <span className="reader-chapters-item__now">Reading</span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      )}

      <main
        id="main-content"
        className={`app-main container-sketch reader-main reader-font--${fontScale}`}
        onTouchStart={(e) => {
          if (showCompletion || e.touches.length !== 1) return;
          const t = e.touches[0];
          touchGestureRef.current = {
            startX: t.clientX,
            startY: t.clientY,
            startTime: performance.now(),
            lastDx: 0,
            axis: 'none',
          };
          if (bindingRef.current) {
            bindingRef.current.style.transition = 'none';
          }
        }}
        onTouchMove={(e) => {
          const g = touchGestureRef.current;
          if (!g || showCompletion || e.touches.length !== 1) return;
          const t = e.touches[0];
          const dx = t.clientX - g.startX;
          const dy = t.clientY - g.startY;
          if (g.axis === 'none') {
            if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
              g.axis = 'vertical';
              return;
            }
            if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.25) {
              g.axis = 'horizontal';
            } else {
              return;
            }
          }
          if (g.axis !== 'horizontal') return;
          g.lastDx = dx;
          if (bindingRef.current) {
            const clamped = Math.max(-140, Math.min(140, dx * 0.45));
            bindingRef.current.style.transform = `translate3d(${clamped}px, 0, 0)`;
          }
        }}
        onTouchEnd={(e) => {
          const g = touchGestureRef.current;
          touchGestureRef.current = null;
          if (bindingRef.current) {
            bindingRef.current.style.transition = 'transform 220ms cubic-bezier(0.22, 0.61, 0.36, 1)';
            bindingRef.current.style.transform = 'translate3d(0, 0, 0)';
          }
          if (!g || g.axis !== 'horizontal' || showCompletion) return;
          const deltaX = (e.changedTouches[0]?.clientX ?? g.startX) - g.startX;
          const elapsed = Math.max(16, performance.now() - g.startTime);
          const velocity = Math.abs(deltaX) / elapsed;
          const shouldTurn = Math.abs(deltaX) > 62 || (Math.abs(deltaX) > 28 && velocity > 0.38);
          if (!shouldTurn) return;
          if (deltaX > 0 && currentPage > 1) {
            goToPage(currentPage - 1);
          } else if (deltaX < 0) {
            handleNextOrFinish();
          }
        }}
        onTouchCancel={() => {
          touchGestureRef.current = null;
          if (bindingRef.current) {
            bindingRef.current.style.transition = 'transform 220ms cubic-bezier(0.22, 0.61, 0.36, 1)';
            bindingRef.current.style.transform = 'translate3d(0, 0, 0)';
          }
        }}
      >
        {showCompletion ? (
          <section className="reader-completion-card" aria-labelledby="completion-heading">
            <BotanicalCorner className="reader-completion-card__corner reader-completion-card__corner--tl" />
            <BotanicalCorner className="reader-completion-card__corner reader-completion-card__corner--tr" flipX />

            <span className="reader-completion-card__badge">
              Book Completed · {totalPages} / {totalPages} Illustrated Pages · 100%
            </span>

            <h1 id="completion-heading" lang="hi" className="reader-completion-card__title hindi-display">
              इस बार सब साथ चलेंगे।
            </h1>

            <LotusDivider className="reader-completion-card__divider" />

            <p className="reader-completion-card__sub">
              You have completed <strong>{book.hindiTitle ?? book.title}</strong> ({book.title}).
              Your reading progress and saved bookmarks remain preserved in your library.
            </p>

            <div className="reader-completion-card__actions">
              <InkButton type="button" variant="primary" size="lg" onClick={handleStartOver}>
                Read Again
              </InkButton>
              <InkButton to="/my-books" variant="outline" size="lg">
                Back to My Books
              </InkButton>
              <InkButton to="/explore" variant="outline" size="lg">
                Explore More Stories
              </InkButton>
            </div>

            <div className="reader-completion-review">
              <h2 className="reader-completion-review__heading">Rate this Book</h2>
              {reviewSubmitted ? (
                <p className="reader-completion-review__done" role="status">
                  Thank you — your review note has been submitted.
                </p>
              ) : (
                <form className="reader-completion-review__form" onSubmit={handleSubmitCompletionReview}>
                  <div className="reader-completion-review__stars" role="radiogroup" aria-label="Book rating">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        aria-label={`${star} star${star > 1 ? 's' : ''}`}
                        aria-pressed={rating === star}
                        className={`reader-star-btn ${star <= rating ? 'is-filled' : ''}`}
                        onClick={() => setRating(star)}
                      >
                        ★
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    maxLength={800}
                    value={reviewText}
                    onChange={(e) => setReviewText(e.target.value)}
                    placeholder="Share a brief reflection on this 27-page edition…"
                    required
                  />
                  <div className="reader-completion-review__submit">
                    <InkButton type="submit" variant="outline" size="sm" loading={submittingReview}>
                      Submit Rating &amp; Note
                    </InkButton>
                  </div>
                </form>
              )}
            </div>
          </section>
        ) : pagesLoading ? (
          <div className="reader-loading">Loading story pages from private library…</div>
        ) : pageContent ? (
          (() => {
            const baseLeftPage =
              activeTurn?.mode === 'flip' && activeTurn.direction === 'next'
                ? activeTurn.fromPage
                : pageContent;
            const baseRightPage =
              activeTurn?.mode === 'flip' && activeTurn.direction === 'prev'
                ? activeTurn.fromPage
                : pageContent;

            const renderLeftSheet = (item: ReaderPageItem) => {
              const pNum = item.pageNumber;
              const ch =
                effectiveChapters.find((c) => pNum >= c.startPage && pNum <= c.endPage) ??
                effectiveChapters[0];
              const sec = item.sectionLabel || ch?.hindiTitle || book.hindiTitle || book.title;
              return (
                <div className="book-spread__page book-spread__page--left">
                  <div className="book-spread__folio-frame">
                    <div className="book-spread__running-top" lang="hi">
                      <span>चित्रायन / {book.series || 'रामायण'}</span>
                      <span>{sec}</span>
                    </div>

                    {pNum === 1 && book.hindiTitle && (
                      <p lang="hi" className="book-spread__cover-masthead hindi-display">
                        {book.hindiTitle}
                      </p>
                    )}

                    <div className="book-spread__art-stage">
                      {item.image ? (
                        <picture>
                          <source
                            media="(max-width: 819px)"
                            srcSet={item.mobileImage ?? item.image}
                          />
                          <img
                            src={item.image}
                            alt={item.alt}
                            className="book-spread__art"
                            decoding="async"
                          />
                        </picture>
                      ) : (
                        <div className="reader-loading">
                          Protected illustration queued for server delivery (`server-assets/`).
                        </div>
                      )}
                    </div>

                    <div className="book-spread__running-bottom" lang="hi">
                      <span>{ch?.title || book.title}</span>
                      <span>{String(pNum).padStart(2, '0')} / {totalPages}</span>
                    </div>
                  </div>
                </div>
              );
            };

            const renderRightSheet = (item: ReaderPageItem, isInteractive: boolean) => {
              const pNum = item.pageNumber;
              const ch =
                effectiveChapters.find((c) => pNum >= c.startPage && pNum <= c.endPage) ??
                effectiveChapters[0];
              const sec = item.sectionLabel || ch?.hindiTitle || book.hindiTitle || book.title;
              return (
                <div className="book-spread__page book-spread__page--right">
                  <div className="book-spread__folio-frame book-spread__folio-frame--right">
                    <BotanicalCorner className="book-spread__corner" />

                    <div className="book-spread__top-tools">
                      <button
                        type="button"
                        className={`book-spread__text-toggle ${fontScale !== 'normal' ? 'is-active' : ''}`}
                        onClick={isInteractive ? handleCycleFontScale : undefined}
                        tabIndex={isInteractive ? 0 : -1}
                      >
                        {fontScale === 'normal'
                          ? 'Aa · Standard'
                          : fontScale === 'large'
                            ? 'Aa · Large'
                            : 'Aa · Extra Large'}
                      </button>
                      <span className="book-spread__demo-badge" lang="hi">
                        {sec}
                      </span>
                    </div>

                    <div
                      ref={isInteractive ? textScrollRef : undefined}
                      className="book-spread__text-scroll"
                    >
                      <div className="book-spread__text-wrap">
                        <h1 lang="hi" className="book-spread__hi-title hindi-display">
                          {item.hindiTitle}
                        </h1>
                        <div className="book-spread__swash" aria-hidden="true">
                          <SaffronSwash variant="wide" />
                        </div>
                        <StoryBlocksView
                          blocks={item.blocks}
                          hindiText={item.hindiText}
                          className="book-spread__hi-blocks"
                        />
                      </div>

                      {item.vignetteImage && (
                        <img
                          src={item.vignetteImage}
                          alt=""
                          aria-hidden="true"
                          className="book-spread__vignette"
                        />
                      )}
                    </div>

                    <div className="book-spread__running-bottom book-spread__running-bottom--right" lang="hi">
                      <span className="book-spread__credit-note">
                        {pNum >= totalPages
                          ? displayCredit
                          : `${book.hindiTitle || book.title} · ${book.editionLabel || 'भाग 1'}`}
                      </span>
                      <span>
                        {String(pNum).padStart(2, '0')} / {totalPages}
                      </span>
                    </div>
                  </div>
                </div>
              );
            };

            return (
              <article
                className={`book-spread ${slideAnimClass}`}
                aria-label={`Story page ${currentPage} of ${totalPages}`}
              >
                <div ref={bindingRef} className="book-spread__binding">
                  {renderLeftSheet(baseLeftPage)}
                  <div className="book-spread__spine" aria-hidden="true" />
                  {renderRightSheet(baseRightPage, true)}
                </div>

                {activeTurn?.mode === 'flip' && (
                  <div
                    key={activeTurn.id}
                    className={`book-flip-layer book-flip-layer--${activeTurn.direction}`}
                    aria-hidden="true"
                  >
                    <div className="book-flip-sheet book-flip-sheet--left">
                      {renderLeftSheet(
                        activeTurn.direction === 'next' ? activeTurn.toPage : activeTurn.fromPage,
                      )}
                    </div>
                    <div className="book-flip-sheet book-flip-sheet--right">
                      {renderRightSheet(
                        activeTurn.direction === 'next' ? activeTurn.fromPage : activeTurn.toPage,
                        false,
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })()
        ) : (
          <div className="reader-loading">Loading story page…</div>
        )}

        {!showCompletion && (
          <footer className="reader-footer">
            <BotanicalCorner className="reader-footer__corner reader-footer__corner--left" flipY />
            <PageControls
              currentPage={currentPage}
              totalPages={totalPages}
              onPrev={() => goToPage(currentPage - 1)}
              onNext={handleNextOrFinish}
              onSelectPage={goToPage}
              prevDisabled={currentPage <= 1}
              nextLabel={currentPage >= totalPages ? 'Complete Story' : 'Next'}
            />
            <BotanicalCorner className="reader-footer__corner reader-footer__corner--right" flipX flipY />
          </footer>
        )}
      </main>
    </div>
  );
};
