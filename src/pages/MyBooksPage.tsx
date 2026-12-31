import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { getBookBySlug } from '../data/books';
import { IS_DEMO_MODE } from '../config/demo';
import { useStore } from '../state/storeContext';
import { SiteHeader } from '../components/SiteHeader';
import { LibraryRow } from '../components/LibraryRow';
import { EmptyState } from '../components/EmptyState';
import { Dialog } from '../components/Dialog';
import { InkButton } from '../components/InkButton';
import { Tape } from '../components/PaperSurface';
import { WishlistToggle } from '../components/WishlistToggle';
import { Footer } from '../components/Footer';
import { BotanicalCorner, SaffronSwash } from '../components/SketchIcons';
import { usePageMeta } from '../utils/usePageMeta';
import './MyBooksPage.css';

export const MyBooksPage: React.FC = () => {
  const { isSignedIn, ownedSlugs, wishlistSlugs, getReadingProgress } = useStore();
  const [downloadModalSlug, setDownloadModalSlug] = useState<string | null>(null);

  usePageMeta({
    title: 'My Books — Chitrayan · चित्रायन',
    description: 'Your unlocked Chitrayan storybooks, reading progress, and saved wishlist items.',
    noIndex: true,
  });

  if (!IS_DEMO_MODE) {
    return (
      <div className="my-books-page">
        <SiteHeader />
        <main id="main-content" className="app-main app-main--with-mobile-nav container-sketch">
          <EmptyState
            variant="bookshelf"
            title="Reader authentication required"
            description="Sign-in and protected library sync will be connected in production backend integration (Stage 6)."
            actionLabel="Explore books"
            actionTo="/explore"
          />
          <Footer />
        </main>
      </div>
    );
  }

  if (!isSignedIn) {
    return <Navigate to="/sign-in?returnTo=%2Fmy-books" replace />;
  }

  const ownedBooks = ownedSlugs
    .map((slug) => getBookBySlug(slug))
    .filter((b): b is NonNullable<typeof b> => Boolean(b));

  const recommendedFromWishlist = wishlistSlugs
    .filter((slug) => !ownedSlugs.includes(slug))
    .map((slug) => getBookBySlug(slug))
    .filter((b): b is NonNullable<typeof b> => Boolean(b))
    .slice(0, 2);

  const downloadBook = downloadModalSlug ? getBookBySlug(downloadModalSlug) : null;

  return (
    <div className="my-books-page">
      <SiteHeader />

      <main id="main-content" className="app-main app-main--with-mobile-nav">
        <div className="container-sketch my-books-wrap">
          <header className="my-books-head">
            <BotanicalCorner className="my-books-head__corner" />
            <div className="my-books-head__title-row">
              <h1 className="my-books-head__title">My Books</h1>
              <div className="my-books-head__swash" aria-hidden="true">
                <SaffronSwash variant="wide" />
              </div>
            </div>
            <img
              src="/art/motif-child-hanuman-sun.webp"
              alt=""
              aria-hidden="true"
              className="my-books-head__sun"
            />
          </header>

          {/* Library | Orders tab switch matching Board 09 */}
          <div className="my-books-tabs">
            <span className="my-books-tabs__rule" aria-hidden="true" />
            <div className="my-books-tabs__group" role="tablist" aria-label="My Books sections">
              <Link
                to="/my-books"
                role="tab"
                aria-selected="true"
                className="my-books-tab is-active"
              >
                Library
              </Link>
              <Link
                to="/orders"
                role="tab"
                aria-selected="false"
                className="my-books-tab"
              >
                Orders
              </Link>
            </div>
            <span className="my-books-tabs__rule" aria-hidden="true" />
          </div>

          <section aria-labelledby="continue-reading-heading" className="my-books-section">
            <div className="my-books-section__head">
              <h2 id="continue-reading-heading" className="my-books-section__title">
                Continue reading
              </h2>
              <div className="my-books-section__swash" aria-hidden="true">
                <SaffronSwash variant="short" />
              </div>
            </div>

            {ownedBooks.length > 0 ? (
              <div className="my-books-shelves">
                {ownedBooks.map((book) => {
                  const progress = getReadingProgress(book.slug);
                  return (
                    <LibraryRow
                      key={book.slug}
                      book={book}
                      currentPage={progress.lastPage}
                      onDownloadClick={() => setDownloadModalSlug(book.slug)}
                    />
                  );
                })}
              </div>
            ) : (
              <EmptyState
                variant="bookshelf"
                title="No books yet"
                description="Unlocked stories appear here so you can resume reading anytime across mobile and desktop."
                actionLabel="Explore books"
                actionTo="/explore"
              />
            )}
          </section>

          {recommendedFromWishlist.length > 0 && (
            <section
              aria-labelledby="from-wishlist-heading"
              className="my-books-wishlist-section"
            >
              <div className="my-books-section__head">
                <h2 id="from-wishlist-heading" className="my-books-section__title">
                  From your wishlist
                </h2>
                <div className="my-books-section__swash" aria-hidden="true">
                  <SaffronSwash variant="short" />
                </div>
              </div>

              <div className="my-books-wishlist-grid">
                {recommendedFromWishlist.map((book, idx) => (
                  <article key={book.slug} className="my-books-wish-card">
                    <Tape
                      angle={idx % 2 === 0 ? 'flat' : 'right'}
                      className="my-books-wish-card__tape"
                    />
                    <Link to={`/books/${book.slug}`} className="my-books-wish-card__link">
                      <img
                        src={book.wishlistImage}
                        alt={`Artwork for ${book.title}`}
                        className="my-books-wish-card__img"
                        loading="lazy"
                      />
                      <span className="my-books-wish-card__caption">
                        <strong>{book.title}</strong>
                        <span>
                          {book.availability === 'available' ? 'Available' : 'Coming soon'}
                        </span>
                      </span>
                    </Link>
                    <div className="my-books-wish-card__bookmark">
                      <WishlistToggle slug={book.slug} bookTitle={book.title} />
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>

        <Footer />
      </main>

      <Dialog
        open={downloadBook !== null}
        onClose={() => setDownloadModalSlug(null)}
        title="PDF download unavailable in demo mode"
        maxWidth="520px"
      >
        {downloadBook && (
          <div className="download-unavailable-dialog">
            <p>
              Full illustrated PDF files for <strong>{downloadBook.title}</strong> are
              held in private storage for production delivery (Stage 6) and are never
              bundled in the public frontend.
            </p>
            <p className="download-unavailable-dialog__alt">
              You can read the demo edition right away in our online book reader or open
              the 3-page free sample.
            </p>
            <div className="download-unavailable-dialog__actions">
              <InkButton
                to={`/read/${downloadBook.slug}?page=${getReadingProgress(downloadBook.slug).lastPage}`}
                variant="primary"
                onClick={() => setDownloadModalSlug(null)}
              >
                Open online Reader
              </InkButton>
              <InkButton
                to={`/books/${downloadBook.slug}/preview?page=1`}
                variant="outline"
                onClick={() => setDownloadModalSlug(null)}
              >
                Read Free Sample (1–3)
              </InkButton>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
};
