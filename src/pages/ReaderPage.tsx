import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { getBookBySlug } from '../data/books';
import { SAMUDRA_SAMPLE_PAGES, type StorySpreadPage } from '../data/samplePages';
import { IS_DEMO_MODE } from '../config/demo';
import { useStore } from '../state/storeContext';
import { PageControls } from '../components/PageControls';
import { EmptyState } from '../components/EmptyState';
import { InkButton } from '../components/InkButton';
import {
  BotanicalCorner,
  IconArrowLeft,
  IconBookmark,
  IconChapters,
  IconClose,
  IconFullscreen,
  SaffronSwash,
} from '../components/SketchIcons';
import { usePageMeta } from '../utils/usePageMeta';
import './ReaderPage.css';

export const ReaderPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const book = getBookBySlug(slug);
  const {
    isSignedIn,
    isBookOwned,
    getReadingProgress,
    setLastReadPage,
    togglePageBookmark,
    isPageBookmarked,
    showToast,
  } = useStore();

  const [lockedDemoPages, setLockedDemoPages] = useState<StorySpreadPage[]>([]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [chaptersOpen, setChaptersOpen] = useState(false);
  const [largeText, setLargeText] = useState(false);
  const [curlKey, setCurlKey] = useState(0);
  const readerRootRef = useRef<HTMLDivElement>(null);
  const chaptersToggleRef = useRef<HTMLButtonElement>(null);
  const chapterBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    if (IS_DEMO_MODE) {
      import('../demo/demoReaderPages').then((mod) => {
        if (active) setLockedDemoPages(mod.SAMUDRA_DEMO_LOCKED_PAGES);
      });
    }
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const owned = book ? isBookOwned(book.slug) : false;
  const savedProgress = book ? getReadingProgress(book.slug) : { lastPage: 1, bookmarks: [], updatedAtIso: '' };

  const allPages: StorySpreadPage[] =
    book?.slug === 'samudra-ke-us-paar'
      ? [...SAMUDRA_SAMPLE_PAGES, ...lockedDemoPages]
      : [];
  const totalPages = book?.totalPages || allPages.length || 10;

  const pageParamRaw = searchParams.get('page');
  const parsedParam = pageParamRaw !== null ? Number(pageParamRaw) : savedProgress.lastPage;
  const currentPage = Number.isFinite(parsedParam)
    ? Math.max(1, Math.min(totalPages, Math.floor(parsedParam)))
    : 1;

  usePageMeta({
    title: book
      ? `Reading (${currentPage}/${totalPages}) · ${book.title} — Chitrayan`
      : 'Reader — Chitrayan',
    description: 'Illustrated Hindi spread reader for Chitrayan.',
    noIndex: true,
  });

  // Persist last read page & sync clean page query param
  useEffect(() => {
    if (!book || !isSignedIn || !owned || !IS_DEMO_MODE) return;
    setLastReadPage(book.slug, currentPage);
    if (Number(searchParams.get('page')) !== currentPage) {
      setSearchParams({ page: String(currentPage) }, { replace: true });
    }
  }, [book, isSignedIn, owned, currentPage, searchParams, setSearchParams, setLastReadPage]);

  const goToPage = useCallback(
    (nextPage: number) => {
      const clamped = Math.max(1, Math.min(totalPages, nextPage));
      if (clamped !== currentPage) {
        setCurlKey((k) => k + 1);
        setSearchParams({ page: String(clamped) }, { replace: false });
      }
    },
    [currentPage, totalPages, setSearchParams],
  );

  const handleNextOrFinish = useCallback(() => {
    if (currentPage >= totalPages) {
      showToast(`Finished reading "${book?.title ?? 'story'}"`);
      navigate('/my-books');
      return;
    }
    goToPage(currentPage + 1);
  }, [currentPage, totalPages, book?.title, navigate, goToPage, showToast]);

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
    if (!book || !isSignedIn || !owned) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (chaptersOpen) {
          e.preventDefault();
          closeChapters(true);
          return;
        }
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        } else {
          navigate('/my-books');
        }
        return;
      }
      if (chaptersOpen) return;
      if (e.key === 'ArrowLeft' && currentPage > 1) {
        e.preventDefault();
        goToPage(currentPage - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (currentPage < totalPages) {
          goToPage(currentPage + 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [book, isSignedIn, owned, currentPage, totalPages, goToPage, navigate, chaptersOpen, closeChapters]);

  // Unknown book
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

  // Production guard
  if (!IS_DEMO_MODE) {
    return (
      <div className="reader-page">
        <main id="main-content" className="app-main container-sketch reader-guard">
          <EmptyState
            variant="bookshelf"
            title="Protected reader offline"
            description="Authorized page delivery is handled in production backend integration (Stage 6)."
            actionLabel="Back to book"
            actionTo={`/books/${book.slug}`}
          />
        </main>
      </div>
    );
  }

  // Auth guard
  if (!isSignedIn) {
    const returnTo = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/sign-in?returnTo=${returnTo}`} replace />;
  }

  // Ownership guard (for direct /read/:slug URLs)
  if (!owned) {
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
          <div className="reader-locked-card">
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
                    Buy eBook ₹49
                  </InkButton>
                  <InkButton to={`/books/${book.slug}/preview?page=1`} variant="outline">
                    Free Preview (Pages 1–3)
                  </InkButton>
                </>
              ) : (
                <InkButton to={`/books/${book.slug}`} variant="outline">
                  Back to book
                </InkButton>
              )}
            </div>
          </div>
        </main>
      </div>
    );
  }

  const pageContent = allPages[currentPage - 1];
  const bookmarkedThisPage = isPageBookmarked(book.slug, currentPage);

  return (
    <div ref={readerRootRef} className="reader-page">
      {/* Compact reader toolbar (Board 10 & Board 12 right) */}
      <header className="reader-bar">
        <div className="container-sketch reader-bar__inner">
          <Link to="/my-books" className="reader-bar__back">
            <IconArrowLeft size={18} />
            <span>My Books</span>
          </Link>

          <div className="reader-bar__center">
            <span className="reader-bar__title">{book.title}</span>
            <span className="reader-bar__swash" aria-hidden="true">
              <SaffronSwash variant="underline" />
            </span>
          </div>

          <div className="reader-bar__actions">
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
              onClick={() => togglePageBookmark(book.slug, currentPage)}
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
                <h2 className="reader-chapters-drawer__title">Chapters</h2>
                <p className="reader-chapters-drawer__sub">
                  Use arrow keys or Tab to jump to any spread ({currentPage} of {totalPages})
                </p>
              </div>
              <button
                type="button"
                className="reader-chapters-drawer__close"
                aria-label="Close chapters"
                onClick={() => closeChapters(true)}
              >
                <IconClose size={20} />
              </button>
            </div>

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
                        {chapter.englishSubtitle && (
                          <span className="reader-chapters-item__en">
                            {chapter.englishSubtitle}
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
        className={`app-main container-sketch reader-main ${largeText ? 'reader-main--large-text' : ''}`}
        onTouchStart={(e) => {
          touchStartX.current = e.changedTouches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null) return;
          const deltaX = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
          touchStartX.current = null;
          if (deltaX > 55 && currentPage > 1) {
            goToPage(currentPage - 1);
          } else if (deltaX < -55 && currentPage < totalPages) {
            goToPage(currentPage + 1);
          }
        }}
      >
        {pageContent ? (
          <article key={curlKey} className="book-spread" aria-label={`Story page ${currentPage} of ${totalPages}`}>
            <div className="book-spread__binding">
              <div className="book-spread__page book-spread__page--left">
                <picture>
                  <source
                    media="(max-width: 819px)"
                    srcSet={pageContent.mobileImage ?? pageContent.image}
                  />
                  <img
                    src={pageContent.image}
                    alt={pageContent.alt}
                    className="book-spread__art"
                  />
                </picture>
              </div>

              <div className="book-spread__spine" aria-hidden="true" />

              <div className="book-spread__page book-spread__page--right">
                <BotanicalCorner className="book-spread__corner" />
                <div className="book-spread__top-tools">
                  <button
                    type="button"
                    className={`book-spread__text-toggle ${largeText ? 'is-active' : ''}`}
                    aria-pressed={largeText}
                    onClick={() => setLargeText((v) => !v)}
                  >
                    {largeText ? 'Default text' : 'Aa + Larger text'}
                  </button>
                  <span className="book-spread__demo-badge">
                    Original Hindi retelling · Demo reader
                  </span>
                </div>

                <div className="book-spread__text-wrap">
                  <h1 lang="hi" className="book-spread__hi-title hindi-display">
                    {pageContent.hindiTitle}
                  </h1>
                  <div className="book-spread__swash" aria-hidden="true">
                    <SaffronSwash variant="wide" />
                  </div>
                  <p lang="hi" className="book-spread__hi-body hindi-reading">
                    {pageContent.hindiText}
                  </p>
                </div>

                {pageContent.vignetteImage && (
                  <img
                    src={pageContent.vignetteImage}
                    alt=""
                    aria-hidden="true"
                    className="book-spread__vignette"
                  />
                )}
              </div>
            </div>
          </article>
        ) : (
          <div className="reader-loading">Loading story page…</div>
        )}

        <footer className="reader-footer">
          <BotanicalCorner className="reader-footer__corner reader-footer__corner--left" flipY />
          <PageControls
            currentPage={currentPage}
            totalPages={totalPages}
            onPrev={() => goToPage(currentPage - 1)}
            onNext={handleNextOrFinish}
            onSelectPage={goToPage}
            prevDisabled={currentPage <= 1}
            nextLabel={currentPage >= totalPages ? 'Finish' : 'Next'}
          />
          <BotanicalCorner className="reader-footer__corner reader-footer__corner--right" flipX flipY />
        </footer>
      </main>
    </div>
  );
};
