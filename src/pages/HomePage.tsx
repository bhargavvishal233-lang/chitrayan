import React from 'react';
import { Link } from 'react-router-dom';
import { FEATURED_BOOK } from '../data/books';
import { useStore } from '../state/storeContext';
import { SiteHeader } from '../components/SiteHeader';
import { StoryHero } from '../components/StoryHero';
import { SketchShelf } from '../components/SketchShelf';
import { BookCover } from '../components/BookCover';
import { PaperSurface } from '../components/PaperSurface';
import { InkButton } from '../components/InkButton';
import { CollectionTile } from '../components/CollectionTile';
import { Opening } from '../components/Opening';
import { Footer } from '../components/Footer';
import { BotanicalCorner, SaffronSwash } from '../components/SketchIcons';
import { usePageMeta } from '../utils/usePageMeta';
import './HomePage.css';

const COLLECTIONS = [
  {
    id: 'Ramayana' as const,
    image: '/art/collection-ramayana.webp',
    alt: 'Rama drawing his bow in a sunlit forest grove with a spotted deer',
  },
  {
    id: 'Mahabharata' as const,
    image: '/art/collection-mahabharata.webp',
    alt: 'Arjuna aiming his bow beside Krishna guiding the chariot horses',
  },
  {
    id: 'Krishna' as const,
    image: '/art/collection-krishna.webp',
    alt: 'Krishna playing the flute beneath blossoms beside a gentle calf',
  },
];

const BASE_HOW_IT_WORKS_STEPS = [
  {
    id: 'preview',
    label: 'Preview',
    hint: 'Read pages 1–3 free before you decide',
    freeHint: 'Read pages 1–3 free right away',
    image: '/art/step-preview.webp',
    alt: 'Open illustrated sketchbook showing landscape drawings',
  },
  {
    id: 'buy',
    label: 'Buy once',
    freeLabel: 'Free account',
    hint: 'Unlock all 27 illustrated pages across 5 chapters',
    freeHint: 'Sign in free to unlock all 27 illustrated pages across 5 chapters',
    image: '/art/step-buy.webp',
    alt: 'Engraved golden lotus coin',
  },
  {
    id: 'read',
    label: 'Read anytime',
    hint: 'Save reading progress and bookmarks across views',
    freeHint: 'Save reading progress and bookmarks across views',
    image: '/art/step-read.webp',
    alt: 'Ornamental lotus paper bookmark with a vermilion tassel',
  },
];

export const HomePage: React.FC = () => {
  const {
    isSignedIn,
    ownedSlugs,
    getReadingProgress,
    getBookBySlug,
    catalogue,
    siteContent,
    freeLaunchMode,
    freeAccessEndingNotice,
    canReadBookNow,
  } = useStore();
  const featuredBook =
    (siteContent.featuredBookSlug ? catalogue.find((b) => b.slug === siteContent.featuredBookSlug) : undefined) ??
    catalogue.find((b) => b.slug === FEATURED_BOOK.slug) ??
    catalogue.find((b) => b.availability === 'available') ??
    FEATURED_BOOK;
  const ownedBooks = isSignedIn
    ? ownedSlugs
        .map((slug) => getBookBySlug(slug))
        .filter((b): b is NonNullable<typeof b> => Boolean(b && canReadBookNow(b)))
    : [];

  const howItWorksSteps = BASE_HOW_IT_WORKS_STEPS.map((step) => ({
    ...step,
    displayLabel: freeLaunchMode && step.freeLabel ? step.freeLabel : step.label,
    displayHint: freeLaunchMode ? step.freeHint : step.hint,
  }));

  usePageMeta({
    title: 'Chitrayan · चित्रायन — Illustrated Hindi Storybooks',
    description:
      'Discover Samudra Ke Us Paar and hand-illustrated Hindi mythic e-books in an ancient sketchbook style.',
  });

  return (
    <div className="home-page">
      <SiteHeader />

      <main id="main-content" className="app-main app-main--with-mobile-nav">
        {freeLaunchMode ? (
          <div
            className="home-announcement home-announcement--free"
            role="region"
            aria-label="Free launch announcement"
          >
            <div className="container-sketch home-announcement__inner">
              <span className="home-announcement__free-tag">FREE TO READ</span>
              <span lang="hi" className="hindi-reading home-announcement__hindi">
                चित्रायन की सभी कथाएँ अभी निःशुल्क पढ़ें।
              </span>
              {freeAccessEndingNotice && (
                <span className="home-announcement__notice">
                  · {freeAccessEndingNotice}
                </span>
              )}
              <Link to="/explore" className="home-announcement__link">
                Explore →
              </Link>
            </div>
          </div>
        ) : (
          siteContent.announcementEnabled &&
          siteContent.announcementText.trim() && (
            <div className="home-announcement" role="region" aria-label="Announcement">
              <div className="container-sketch home-announcement__inner">
                <span>{siteContent.announcementText}</span>
                {siteContent.announcementLink &&
                  (siteContent.announcementLink.startsWith('/') ? (
                    <Link to={siteContent.announcementLink} className="home-announcement__link">
                      Explore →
                    </Link>
                  ) : /^https?:\/\//i.test(siteContent.announcementLink) ? (
                    <a
                      href={siteContent.announcementLink}
                      target="_blank"
                      rel="noreferrer"
                      className="home-announcement__link"
                    >
                      Learn more →
                    </a>
                  ) : null)}
              </div>
            </div>
          )
        )}

        <StoryHero
          book={featuredBook}
          eyebrowOverride={siteContent.heroEyebrowOverride}
          subtitleOverride={siteContent.heroSubtitleOverride}
        />

        {isSignedIn && ownedBooks.length > 0 && (
          <section
            className="home-continue container-sketch"
            aria-label="Continue reading"
          >
            {ownedBooks.map((book) => {
              const progress = getReadingProgress(book.slug);
              const safePage = Math.max(1, Math.min(book.totalPages, progress.lastPage));
              const isCompleted = safePage >= book.totalPages;
              const actionLabel =
                safePage <= 1
                  ? freeLaunchMode
                    ? 'Start Reading'
                    : 'Start reading'
                  : isCompleted
                    ? 'Read again'
                    : freeLaunchMode
                      ? 'Continue Reading'
                      : 'Resume reading';

              return (
                <PaperSurface
                  key={book.slug}
                  as="article"
                  variant="raised"
                  className="home-continue__card"
                >
                  <div className="home-continue__cover">
                    <BookCover book={book} size="mini" />
                  </div>
                  <div className="home-continue__meta">
                    <p className="edition-kicker home-continue__kicker">
                      Continue reading
                    </p>
                    <h2 className="home-continue__title">
                      {book.hindiTitle && (
                        <span lang="hi" className="hindi-display">
                          {book.hindiTitle}
                        </span>
                      )}
                      {book.hindiTitle && <span aria-hidden="true"> · </span>}
                      <span>{book.title}</span>
                    </h2>
                    <div className="home-continue__progress-row">
                      <span>
                        {isCompleted
                          ? `Completed (${book.totalPages} of ${book.totalPages} pages)`
                          : `Page ${safePage} of ${book.totalPages}`}
                      </span>
                      {progress.bookmarks.length > 0 && (
                        <span>
                          · {progress.bookmarks.length}{' '}
                          {progress.bookmarks.length === 1 ? 'bookmark' : 'bookmarks'}
                        </span>
                      )}
                    </div>
                    <progress
                      className="home-continue__meter"
                      value={safePage}
                      max={book.totalPages}
                      aria-label={`Reading progress: page ${safePage} of ${book.totalPages}`}
                    />
                  </div>
                  <div className="home-continue__actions">
                    <InkButton
                      to={`/read/${book.slug}?page=${safePage}`}
                      variant="primary"
                      size="md"
                    >
                      {actionLabel}
                    </InkButton>
                    <InkButton to="/my-books" variant="outline" size="sm">
                      My Books
                    </InkButton>
                  </div>
                </PaperSurface>
              );
            })}
          </section>
        )}

        <SketchShelf />

        {/* Board 02: Lower Home — Collections + How it works */}
        <section
          id="collections"
          className="home-collections container-sketch"
          aria-labelledby="collections-heading"
        >
          <BotanicalCorner className="home-collections__corner home-collections__corner--tl" />
          <BotanicalCorner className="home-collections__corner home-collections__corner--tr" flipX />

          <div className="home-section-head">
            <h2 id="collections-heading" className="home-section-head__title">
              Browse by collection
            </h2>
            <div className="home-section-head__swash" aria-hidden="true">
              <SaffronSwash variant="short" />
            </div>
          </div>

          <div className="home-collections__grid">
            {COLLECTIONS.map((col) => {
              const cmsCol = Array.isArray(siteContent.collections)
                ? siteContent.collections.find((c) => c.id === col.id)
                : undefined;
              return (
                <CollectionTile
                  key={col.id}
                  collection={col.id}
                  image={cmsCol?.image || col.image}
                  alt={cmsCol?.description || col.alt}
                />
              );
            })}
          </div>
        </section>

        <section
          className="home-how container-sketch"
          aria-labelledby="how-it-works-heading"
        >
          <div className="home-how__rule-head">
            <span className="home-how__rule" aria-hidden="true" />
            <BotanicalCorner className="home-how__sprig" />
            <div className="home-section-head">
              <h2 id="how-it-works-heading" className="home-section-head__title">
                How it works
              </h2>
              <div className="home-section-head__swash" aria-hidden="true">
                <SaffronSwash variant="short" />
              </div>
            </div>
            <BotanicalCorner className="home-how__sprig home-how__sprig--right" flipX />
            <span className="home-how__rule" aria-hidden="true" />
          </div>

          <div className="home-how__grid">
            {howItWorksSteps.map((step, idx) => (
              <React.Fragment key={step.id}>
                <div className="home-how__step">
                  <img
                    src={step.image}
                    alt={step.alt}
                    loading="lazy"
                    className="home-how__img"
                  />
                  <span className="home-how__pill">{step.displayLabel}</span>
                  <p>{step.displayHint}</p>
                </div>
                {idx < howItWorksSteps.length - 1 && (
                  <span className="home-how__divider" aria-hidden="true" />
                )}
              </React.Fragment>
            ))}
          </div>
        </section>

        <Opening />
        <Footer showHorizon horizonVariant="landscape" />
      </main>
    </div>
  );
};
