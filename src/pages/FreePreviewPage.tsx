import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { SAMUDRA_SAMPLE_PAGES, type StorySpreadPage } from '../data/samplePages';
import { getFirebaseServices } from '../lib/firebaseClient';
import { fetchPublicPreviewPages } from '../lib/backendApi';
import { trackStoreAnalytics } from '../lib/adminApi';
import { formatInrFromPaise } from '../utils/currency';
import { useStore } from '../state/storeContext';
import { SiteHeader } from '../components/SiteHeader';
import { Tape } from '../components/PaperSurface';
import { InkButton } from '../components/InkButton';
import { EmptyState } from '../components/EmptyState';
import { StoryBlocksView } from '../components/StoryBlocksView';
import { Footer } from '../components/Footer';
import {
  BotanicalCorner,
  IconArrowLeft,
  IconArrowRight,
  LotusDivider,
  SaffronSwash,
} from '../components/SketchIcons';
import { usePageMeta } from '../utils/usePageMeta';
import './FreePreviewPage.css';

export const FreePreviewPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    getBookBySlug,
    isBookOwned,
    isBookFreeToRead,
    isBookInLibrary,
    canReadBookNow,
    isSignedIn,
    getReadingProgress,
  } = useStore();
  const book = getBookBySlug(slug);
  const touchStartX = useRef<number | null>(null);
  const [largeText, setLargeText] = useState(false);

  const [remotePages, setRemotePages] = useState<StorySpreadPage[] | null>(null);

  useEffect(() => {
    if (!book || book.availability !== 'available') return;
    trackStoreAnalytics('preview_start', book.slug);
    const services = getFirebaseServices();
    if (!services) return;

    let active = true;
    fetchPublicPreviewPages(services.db, book.slug)
      .then((pages) => {
        if (active && pages && pages.length > 0) {
          setRemotePages(pages.slice(0, book.samplePageCount || 3));
        }
      })
      .catch(() => {
        // Fallback strictly covers public sample pages 1-3 only
      });
    return () => {
      active = false;
    };
  }, [book]);

  const samplePages =
    remotePages ??
    (book?.slug === 'samudra-ke-us-paar' ? SAMUDRA_SAMPLE_PAGES : []);
  const maxSamplePage = Math.min(book?.samplePageCount || 3, samplePages.length) || 1;

  const rawPageParam = Number(searchParams.get('page') ?? '1');
  const requestedOutOfRange =
    Number.isFinite(rawPageParam) &&
    (rawPageParam > maxSamplePage || rawPageParam < 1);
  const currentPage = Number.isFinite(rawPageParam)
    ? Math.max(1, Math.min(maxSamplePage, Math.floor(rawPageParam)))
    : 1;
  const [outOfRangeNotice, setOutOfRangeNotice] = useState(requestedOutOfRange);

  usePageMeta({
    title: book
      ? `Free Preview (${currentPage}/${maxSamplePage}) · ${book.title} — Chitrayan`
      : 'Preview unavailable — Chitrayan',
    description: book
      ? `Read free sample pages 1–${maxSamplePage} of ${book.title}.`
      : 'Free storybook preview unavailable.',
  });

  useEffect(() => {
    if (requestedOutOfRange) {
      setOutOfRangeNotice(true);
    }
    if (book && book.availability === 'available' && currentPage >= maxSamplePage) {
      trackStoreAnalytics('preview_complete', book.slug);
    }
    if (book && book.availability === 'available' && Number(searchParams.get('page')) !== currentPage) {
      setSearchParams({ page: String(currentPage) }, { replace: true });
    }
  }, [book, currentPage, requestedOutOfRange, searchParams, setSearchParams]);

  const goToPage = useCallback(
    (nextPage: number) => {
      const clamped = Math.max(1, Math.min(maxSamplePage, nextPage));
      setOutOfRangeNotice(false);
      setSearchParams({ page: String(clamped) }, { replace: false });
    },
    [maxSamplePage, setSearchParams],
  );

  useEffect(() => {
    if (!book || book.availability !== 'available') return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' && currentPage > 1) {
        e.preventDefault();
        goToPage(currentPage - 1);
      } else if (e.key === 'ArrowRight' && currentPage < maxSamplePage) {
        e.preventDefault();
        goToPage(currentPage + 1);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [book, currentPage, maxSamplePage, goToPage]);

  if (!book || book.availability !== 'available' || samplePages.length === 0) {
    return (
      <div className="preview-page">
        <SiteHeader />
        <main id="main-content" className="app-main app-main--with-mobile-nav container-sketch">
          <EmptyState
            variant="search"
            title="Free preview unavailable"
            description={
              book
                ? `"${book.title}" is a forthcoming title and does not have sample pages yet.`
                : 'That story could not be found in our catalogue.'
            }
            actionLabel={book ? 'Back to book' : 'Explore books'}
            actionTo={book ? `/books/${book.slug}` : '/explore'}
          />
          <Footer />
        </main>
      </div>
    );
  }

  const pageData = samplePages[currentPage - 1];
  const isLastSample = currentPage === maxSamplePage;
  const freeMode = isBookFreeToRead(book);
  const owned = isBookOwned(book.slug);
  const inLibrary = isBookInLibrary(book.slug);
  const canRead = canReadBookNow(book);
  const progress = getReadingProgress(book.slug);
  const priceLabel =
    book.pricePaise !== null ? formatInrFromPaise(book.pricePaise) : '';

  return (
    <div className="preview-page">
      <SiteHeader />

      <main
        id="main-content"
        className="app-main app-main--with-mobile-nav"
        onTouchStart={(e) => {
          touchStartX.current = e.changedTouches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null) return;
          const deltaX = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
          touchStartX.current = null;
          if (deltaX > 55 && currentPage > 1) {
            goToPage(currentPage - 1);
          } else if (deltaX < -55 && currentPage < maxSamplePage) {
            goToPage(currentPage + 1);
          }
        }}
      >
        <div className="container-sketch preview-wrap">
          {outOfRangeNotice && (
            <div className="preview-limit-banner" role="status">
              {freeMode
                ? `Free preview includes sample pages 1–${maxSamplePage}. Sign in free to read pages ${maxSamplePage + 1}–${book.totalPages}.`
                : `Free preview includes sample pages 1–${maxSamplePage} only. Purchase the eBook to read pages ${maxSamplePage + 1}–${book.totalPages}.`}
            </div>
          )}

          <div className="preview-grid">
            <div className="preview-art-col">
              <div className="preview-art-card">
                <Tape angle="flat" className="preview-art-card__tape" />
                <img
                  src={pageData.image}
                  alt={pageData.alt}
                  className="preview-art-card__img"
                />
              </div>

              {isLastSample && (
                <div className={`preview-art-caption-wrap ${largeText ? 'enlarged' : ''}`}>
                  <h2 lang="hi" className="preview-art-caption__title hindi-display">
                    {pageData.hindiTitle}
                  </h2>
                  <StoryBlocksView
                    blocks={pageData.blocks}
                    hindiText={pageData.hindiText}
                    className="preview-art-caption"
                  />
                </div>
              )}

              <div className="preview-pager" role="navigation" aria-label="Preview page navigation">
                <span className="preview-pager__rule" aria-hidden="true" />
                <InkButton
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={currentPage <= 1}
                  onClick={() => goToPage(currentPage - 1)}
                  iconLeft={<IconArrowLeft size={16} />}
                >
                  Previous
                </InkButton>

                <span className="preview-pager__count" aria-live="polite">
                  {currentPage} / {maxSamplePage}
                </span>

                {!isLastSample && (
                  <InkButton
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => goToPage(currentPage + 1)}
                    iconRight={<IconArrowRight size={16} />}
                  >
                    Next
                  </InkButton>
                )}
                <span className="preview-pager__rule" aria-hidden="true" />
              </div>
            </div>

            <div className="preview-side-col">
              <BotanicalCorner className="preview-side-col__corner" flipX />
              <div className="preview-side-col__head">
                <h1 className="preview-side-col__heading">Free preview</h1>
                <div className="preview-side-col__swash" aria-hidden="true">
                  <SaffronSwash variant="short" />
                </div>
                <p className="preview-side-col__book-name">{book.title}</p>
              </div>

              <div className="preview-tools">
                <progress
                  value={currentPage}
                  max={maxSamplePage}
                  aria-label={`Free preview progress: page ${currentPage} of ${maxSamplePage}`}
                />
                <button
                  type="button"
                  onClick={() => setLargeText((v) => !v)}
                  aria-pressed={largeText}
                >
                  {largeText ? 'Default text' : 'Aa + Larger text'}
                </button>
              </div>

              {isLastSample ? (
                <div className="preview-lock-panel">
                  {freeMode ? (
                    <span className="price-badge price-badge--free price-badge--inline">
                      FREE TO READ
                    </span>
                  ) : (
                    <img
                      src="/art/motif-brass-lock.webp"
                      alt="Gilded brass lotus padlock"
                      className="preview-lock-panel__img"
                    />
                  )}
                  <h2 className="preview-lock-panel__title">
                    {freeMode ? 'Continue reading for free' : 'Continue the story'}
                  </h2>
                  <LotusDivider className="preview-lock-panel__divider" />
                  <p className="preview-lock-panel__read-count">
                    {freeMode
                      ? isSignedIn && canRead
                        ? `Enjoy all ${book.totalPages} illustrated pages completely free`
                        : `Create a free account to read pages ${maxSamplePage + 1}–${book.totalPages} at no cost`
                      : `${maxSamplePage} of ${book.totalPages} pages free preview`}
                  </p>

                  <div className="preview-lock-panel__actions">
                    {freeMode ? (
                      isSignedIn && canRead ? (
                        <InkButton
                          to={`/read/${book.slug}?page=${
                            inLibrary && progress.lastPage > maxSamplePage
                              ? progress.lastPage
                              : maxSamplePage + 1
                          }`}
                          variant="primary"
                          size="lg"
                          fullWidth
                        >
                          {inLibrary && progress.lastPage > maxSamplePage
                            ? 'Continue Reading'
                            : 'Start Reading'}
                        </InkButton>
                      ) : (
                        <>
                          <InkButton
                            to={`/sign-in?returnTo=${encodeURIComponent(
                              `/read/${book.slug}?page=${maxSamplePage + 1}`,
                            )}`}
                            variant="primary"
                            size="lg"
                            fullWidth
                          >
                            Sign in to Continue
                          </InkButton>
                          <InkButton
                            to={`/sign-in?mode=signup&returnTo=${encodeURIComponent(
                              `/read/${book.slug}?page=${maxSamplePage + 1}`,
                            )}`}
                            variant="outline"
                            size="md"
                            fullWidth
                          >
                            Create Free Account
                          </InkButton>
                        </>
                      )
                    ) : owned ? (
                      <InkButton
                        to={`/read/${book.slug}?page=${progress.lastPage}`}
                        variant="primary"
                        size="lg"
                        fullWidth
                      >
                        Open in Reader
                      </InkButton>
                    ) : (
                      <InkButton
                        to={`/checkout/${book.slug}`}
                        variant="primary"
                        size="lg"
                        fullWidth
                      >
                        Buy Complete Book {priceLabel}
                      </InkButton>
                    )}
                    <InkButton
                      to={`/books/${book.slug}`}
                      variant="outline"
                      size="md"
                      fullWidth
                    >
                      Back to book
                    </InkButton>
                  </div>
                  <span className="preview-demo-pill">
                    {freeMode
                      ? `Free sample · Pages 1–${maxSamplePage} open to all`
                      : `Free sample · Pages 1–${maxSamplePage}`}
                  </span>
                </div>
              ) : (
                <article
                  className={`preview-story-box ${largeText ? 'enlarged' : ''}`}
                >
                  <h2 lang="hi" className="preview-story-box__hi-title hindi-display">
                    {pageData.hindiTitle}
                  </h2>
                  <div className="preview-story-box__swash" aria-hidden="true">
                    <SaffronSwash variant="short" />
                  </div>
                  <StoryBlocksView
                    blocks={pageData.blocks}
                    hindiText={pageData.hindiText}
                    className="preview-story-box__hi-body"
                  />
                  <div className="preview-story-box__footer">
                    <InkButton
                      to={`/books/${book.slug}`}
                      variant="ghost"
                      size="sm"
                      iconLeft={<IconArrowLeft size={16} />}
                    >
                      Back to book
                    </InkButton>
                  </div>
                </article>
              )}
            </div>
          </div>
        </div>

        <Footer />
      </main>
    </div>
  );
};
