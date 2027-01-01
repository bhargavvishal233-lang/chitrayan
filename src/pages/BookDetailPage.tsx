import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { formatInrFromPaise } from '../utils/currency';
import {
  fetchBookReviews,
  submitBookReview,
  trackStoreAnalytics,
} from '../lib/adminApi';
import { useStore } from '../state/storeContext';
import { SiteHeader } from '../components/SiteHeader';
import { BookCover } from '../components/BookCover';
import { Tape } from '../components/PaperSurface';
import { InkButton } from '../components/InkButton';
import { WishlistToggle } from '../components/WishlistToggle';
import { Accordion } from '../components/Accordion';
import { Price } from '../components/Price';
import { Footer } from '../components/Footer';
import { EmptyState } from '../components/EmptyState';
import { SaffronSwash } from '../components/SketchIcons';
import { usePageMeta } from '../utils/usePageMeta';
import './BookDetailPage.css';

export const BookDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const {
    getBookBySlug,
    isBookOwned,
    isBookFreeToRead,
    isBookInLibrary,
    canReadBookNow,
    addBookToMyBooks,
    getReadingProgress,
    isSignedIn,
    withAdminAuth,
    showToast,
  } = useStore();
  const book = getBookBySlug(slug);
  const [selectedGalleryIdx, setSelectedGalleryIdx] = useState<number | null>(null);
  const [reviews, setReviews] = useState<Array<Record<string, unknown>>>([]);
  const [averageRating, setAverageRating] = useState<number | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [addingToLibrary, setAddingToLibrary] = useState(false);

  useEffect(() => {
    if (!book) return;
    trackStoreAnalytics('book_view', book.slug);
    let active = true;
    fetchBookReviews(book.slug).then((res) => {
      if (active && res.ok) {
        setReviews(res.reviews);
        setAverageRating(res.averageRating);
      }
    });
    return () => {
      active = false;
    };
  }, [book?.slug]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!book || !reviewComment.trim()) return;
    setSubmittingReview(true);
    const res = await withAdminAuth((token) =>
      submitBookReview(token, {
        bookSlug: book.slug,
        rating: reviewRating,
        comment: reviewComment.trim(),
      }),
    );
    setSubmittingReview(false);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    setReviewComment('');
    showToast('Reflection submitted for review.');
  };

  usePageMeta({
    title: book
      ? `${book.title}${book.hindiTitle ? ` · ${book.hindiTitle}` : ''} — Chitrayan`
      : 'Story not found — Chitrayan',
    description: book
      ? `${book.synopsis} Illustrated Hindi e-book in the ${book.collection} collection.`
      : 'Explore illustrated Hindi storybooks from Chitrayan.',
  });

  if (!book) {
    return (
      <div className="book-detail-page">
        <SiteHeader mode="detail" backTo="/explore" backLabel="Explore books" />
        <main id="main-content" className="app-main app-main--with-mobile-nav container-sketch">
          <div className="book-detail-not-found">
            <EmptyState
              variant="search"
              title="Story not found"
              description="We could not find that illustrated book in our catalogue. Browse our collections instead."
              actionLabel="Explore books"
              actionTo="/explore"
            />
          </div>
          <Footer />
        </main>
      </div>
    );
  }

  const freeMode = isBookFreeToRead(book);
  const isAvailable =
    book.availability === 'available' && (book.pricePaise !== null || freeMode);
  const owned = isBookOwned(book.slug);
  const inLibrary = isBookInLibrary(book.slug);
  const canRead = canReadBookNow(book);
  const progress = getReadingProgress(book.slug);
  const selectedScene =
    selectedGalleryIdx !== null ? book.gallery[selectedGalleryIdx] ?? null : null;

  const handleAddToLibrary = async () => {
    if (!isSignedIn) {
      navigate(
        `/sign-in?mode=signup&returnTo=${encodeURIComponent(`/books/${book.slug}`)}`,
      );
      return;
    }
    setAddingToLibrary(true);
    await addBookToMyBooks(book.slug);
    setAddingToLibrary(false);
  };

  const accordionItems = [
    {
      id: 'about',
      title: 'About this book',
      content: (
        <div className="book-detail__about-copy">
          {book.aboutParagraphs.map((para, idx) => (
            <p key={idx}>
              {freeMode
                ? para
                    .replace(/\s*for\s*₹\s*\d[\d,.]*/gi, '')
                    .replace(/\s*\(MRP\s*₹\s*\d[\d,.]*\)/gi, '')
                    .replace(/\s*at\s*₹\s*\d[\d,.]*/gi, '')
                : para}
            </p>
          ))}
        </div>
      ),
    },
  ];

  return (
    <div className="book-detail-page">
      <SiteHeader
        mode="detail"
        backTo="/explore"
        backLabel="Back to explore"
        rightSlot={
          <WishlistToggle
            slug={book.slug}
            bookTitle={book.title}
            variant="heart-icon"
          />
        }
      />

      <main id="main-content" className="app-main app-main--with-mobile-nav">
        <div className="container-sketch book-detail__breadcrumb-wrap">
          <nav className="book-detail__breadcrumb" aria-label="Breadcrumb">
            <Link to="/explore">Explore</Link>
            <span aria-hidden="true">/</span>
            <Link to={`/explore?collection=${encodeURIComponent(book.collection)}`}>
              {book.collection}
            </Link>
          </nav>
        </div>

        <section className="container-sketch book-detail__grid">
          {/* Left column: Cover / Gallery Showcase + 3 selectable taped thumbnails */}
          <div className="book-detail__media-col">
            <div className="book-detail__showcase">
              {selectedScene ? (
                <div className="book-detail__scene-preview">
                  <img
                    src={selectedScene.src}
                    alt={selectedScene.alt}
                    className="book-detail__scene-preview-img"
                  />
                  <p className="book-detail__scene-caption">{selectedScene.caption}</p>
                  <button
                    type="button"
                    className="book-detail__reset-cover"
                    onClick={() => setSelectedGalleryIdx(null)}
                  >
                    Show book cover
                  </button>
                </div>
              ) : (
                <>
                  <div className="book-detail__cover-desktop">
                    <BookCover book={book} size="hero" />
                  </div>
                  <div className="book-detail__cover-mobile">
                    <img
                      src={
                        book.slug === 'samudra-ke-us-paar'
                          ? '/art/scene-flight.webp'
                          : book.coverPortraitImage
                      }
                      alt={`Illustration for ${book.title}`}
                      className="book-detail__mobile-art"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="book-detail__gallery" role="group" aria-label="Book art gallery">
              {book.gallery.map((item, idx) => {
                const isSelected = selectedGalleryIdx === idx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`View gallery artwork ${idx + 1}: ${item.caption}`}
                    className={`book-detail__thumb ${isSelected ? 'is-selected' : ''}`}
                    onClick={() =>
                      setSelectedGalleryIdx(isSelected ? null : idx)
                    }
                  >
                    <Tape angle="flat" className="book-detail__thumb-tape" />
                    <img
                      src={item.src}
                      alt={item.alt}
                      className="book-detail__thumb-img"
                      loading="lazy"
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right column: Titles, specs, synopsis, purchase/preview actions, wishlist & About accordion */}
          <div className="book-detail__info-col">
            {book.hindiTitle && (
              <h1 lang="hi" className="book-detail__hindi-title hindi-display">
                {book.hindiTitle}
              </h1>
            )}
            <div className="book-detail__swash" aria-hidden="true">
              <SaffronSwash variant="wide" />
            </div>

            {book.hindiTitle ? (
              <p className="book-detail__english-title">{book.title}</p>
            ) : (
              <h1 className="book-detail__english-title book-detail__english-title--h1">
                {book.title}
              </h1>
            )}

            {isAvailable && freeMode && (
              <div style={{ marginBottom: 'var(--space-2)' }}>
                <Price
                  pricePaise={book.pricePaise}
                  availability={book.availability}
                  size="inline"
                  freeToRead
                />
              </div>
            )}

            <p className="book-detail__specs">
              <span>{book.language} Edition</span>
              <span aria-hidden="true">•</span>
              <span>{book.totalPages} Illustrated Pages</span>
              {book.chaptersCount ? (
                <>
                  <span aria-hidden="true">•</span>
                  <span>{book.chaptersCount} Chapters</span>
                </>
              ) : null}
              {book.samplePageCount > 0 ? (
                <>
                  <span aria-hidden="true">•</span>
                  <span>Free Preview Available</span>
                </>
              ) : (
                <>
                  <span aria-hidden="true">•</span>
                  <span>{book.format}</span>
                </>
              )}
            </p>
            {book.hindiDescription ? (
              <p
                className="book-detail__hindi-desc"
                lang="hi"
                style={{
                  fontFamily: 'var(--font-hindi-body)',
                  fontSize: 'var(--text-base)',
                  lineHeight: 1.78,
                  color: 'var(--color-ink)',
                  marginTop: 'var(--space-2)',
                  marginBottom: 'var(--space-3)',
                }}
              >
                {book.hindiDescription}
              </p>
            ) : null}

            <div className="book-detail__rule" aria-hidden="true" />

            <p className="book-detail__synopsis">{book.synopsis}</p>

            {isAvailable ? (
              <div className="book-detail__actions">
                {freeMode ? (
                  <>
                    <InkButton
                      to={
                        inLibrary
                          ? `/read/${book.slug}?page=${Math.max(1, progress.lastPage)}`
                          : canRead
                            ? `/read/${book.slug}?page=1`
                            : `/books/${book.slug}/preview?page=1`
                      }
                      variant="primary"
                      size="lg"
                    >
                      {inLibrary
                        ? progress.lastPage > 1
                          ? 'Continue Reading'
                          : 'Start Reading'
                        : 'Read for Free'}
                    </InkButton>
                    {!inLibrary && (
                      <InkButton
                        type="button"
                        variant="outline"
                        size="lg"
                        loading={addingToLibrary}
                        onClick={handleAddToLibrary}
                      >
                        Add to My Books
                      </InkButton>
                    )}
                    <InkButton
                      to={`/books/${book.slug}/preview?page=1`}
                      variant="outline"
                      size="lg"
                    >
                      Free Preview
                    </InkButton>
                  </>
                ) : (
                  <>
                    {owned ? (
                      <InkButton
                        to={`/read/${book.slug}?page=${progress.lastPage}`}
                        variant="primary"
                        size="lg"
                      >
                        {progress.lastPage > 1 ? 'Resume reading' : 'Read book'}
                      </InkButton>
                    ) : (
                      <InkButton
                        to={`/checkout/${book.slug}`}
                        variant="primary"
                        size="lg"
                      >
                        Buy eBook {formatInrFromPaise(book.pricePaise!)}
                      </InkButton>
                    )}
                    <InkButton
                      to={`/books/${book.slug}/preview?page=1`}
                      variant="outline"
                      size="lg"
                    >
                      Free Preview
                    </InkButton>
                  </>
                )}
              </div>
            ) : (
              <div className="book-detail__coming-soon-box">
                <Price
                  pricePaise={null}
                  availability="coming_soon"
                  size="pill"
                />
                <p className="book-detail__coming-note">
                  Proposed upcoming edition. Checkout and preview are not yet open.
                </p>
              </div>
            )}

            <div className="book-detail__wishlist-row">
              <WishlistToggle
                slug={book.slug}
                bookTitle={book.title}
                variant="inline-label"
              />
            </div>

            <div className="book-detail__accordion">
              <Accordion items={accordionItems} />
            </div>

            <img
              src="/art/motif-mountains-sketch.webp"
              alt=""
              aria-hidden="true"
              className="book-detail__mountains"
            />
          </div>
        </section>

        {(reviews.length > 0 || isSignedIn) && (
          <section
            className="container-sketch book-detail__reviews"
            aria-labelledby="reader-reflections-heading"
          >
            <div className="book-detail__reviews-head">
              <h2 id="reader-reflections-heading">Reader reflections</h2>
              {averageRating !== null && (
                <span className="book-detail__reviews-avg">
                  {averageRating.toFixed(1)} / 5 · {reviews.length}{' '}
                  {reviews.length === 1 ? 'note' : 'notes'}
                </span>
              )}
            </div>

            {reviews.length > 0 && (
              <div className="book-detail__reviews-grid">
                {reviews.slice(0, 6).map((rev) => (
                  <article key={String(rev.id)} className="book-detail__review-card">
                    <div className="book-detail__review-top">
                      <strong>{String(rev.userName ?? 'Reader')}</strong>
                      <span>{'★'.repeat(Math.max(1, Math.min(5, Number(rev.rating ?? 5))))}</span>
                    </div>
                    <p>{String(rev.comment ?? '')}</p>
                  </article>
                ))}
              </div>
            )}

            {isSignedIn && (
              <form className="book-detail__review-form" onSubmit={handleSubmitReview}>
                <label className="book-detail__review-label">
                  Share a reflection
                  <select
                    value={reviewRating}
                    onChange={(e) => setReviewRating(Number(e.target.value))}
                    aria-label="Rating out of 5"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} stars
                      </option>
                    ))}
                  </select>
                </label>
                <textarea
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  rows={2}
                  maxLength={800}
                  placeholder="Write a brief thought on this illustrated edition…"
                  required
                />
                <InkButton type="submit" variant="outline" size="sm" loading={submittingReview}>
                  Submit note
                </InkButton>
              </form>
            )}
          </section>
        )}

        <Footer />
      </main>
    </div>
  );
};
