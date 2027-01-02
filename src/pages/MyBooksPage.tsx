import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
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
  const {
    authReady,
    isLoadingAccount,
    isSignedIn,
    ownedSlugs,
    wishlistSlugs,
    orders,
    freeLaunchMode,
    canReadBookNow,
    isBookOwned,
    isBookFreeToRead,
    getBookBySlug,
    getReadingProgress,
    getProtectedDownloadUrl,
  } = useStore();
  const [downloadModal, setDownloadModal] = useState<{ slug: string; message: string } | null>(
    null,
  );

  usePageMeta({
    title: 'My Books — Chitrayan · चित्रायन',
    description: 'Your unlocked Chitrayan storybooks, reading progress, and saved wishlist items.',
    noIndex: true,
  });

  if (!authReady || isLoadingAccount) {
    return (
      <div className="my-books-page">
        <SiteHeader />
        <main id="main-content" className="app-main app-main--with-mobile-nav container-sketch">
          <EmptyState
            variant="bookshelf"
            title="Opening your library…"
            description="Verifying your account session and purchased books."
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
    .filter((b): b is NonNullable<typeof b> => Boolean(b && canReadBookNow(b)));

  const recommendedFromWishlist = wishlistSlugs
    .filter((slug) => !ownedSlugs.includes(slug))
    .map((slug) => getBookBySlug(slug))
    .filter((b): b is NonNullable<typeof b> => Boolean(b))
    .slice(0, 2);

  const downloadBook = downloadModal ? getBookBySlug(downloadModal.slug) : null;

  const handleDownloadClick = async (slug: string) => {
    const res = await getProtectedDownloadUrl(slug);
    if (res.ok && res.downloadUrl) {
      window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    setDownloadModal({
      slug,
      message: res.ok
        ? 'Download URL unavailable right now.'
        : res.message,
    });
  };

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
              {(!freeLaunchMode || orders.length > 0) && (
                <Link
                  to="/orders"
                  role="tab"
                  aria-selected="false"
                  className="my-books-tab"
                >
                  Orders
                </Link>
              )}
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
                  const isFreeRead = isBookFreeToRead(book) && !isBookOwned(book.slug);
                  return (
                    <LibraryRow
                      key={book.slug}
                      book={book}
                      currentPage={progress.lastPage}
                      isFreeRead={isFreeRead}
                      freeLaunchMode={freeLaunchMode}
                      onDownloadClick={() => {
                        void handleDownloadClick(book.slug);
                      }}
                    />
                  );
                })}
              </div>
            ) : (
              <EmptyState
                variant="bookshelf"
                title="No books yet"
                description="Your personal library is currently empty. Unlocked stories appear here with your own saved page progress."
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
        open={downloadBook !== null && downloadModal !== null}
        onClose={() => setDownloadModal(null)}
        title="Protected PDF delivery"
        maxWidth="520px"
      >
        {downloadBook && downloadModal && (
          <div className="download-unavailable-dialog">
            <p>{downloadModal.message}</p>
            <p className="download-unavailable-dialog__alt">
              Continue reading <strong>{downloadBook.title}</strong> right away in the
              online spread reader or review pages 1–3 in Free Preview.
            </p>
            <div className="download-unavailable-dialog__actions">
              <InkButton
                to={`/read/${downloadBook.slug}?page=${getReadingProgress(downloadBook.slug).lastPage}`}
                variant="primary"
                onClick={() => setDownloadModal(null)}
              >
                Open online Reader
              </InkButton>
              <InkButton
                to={`/books/${downloadBook.slug}/preview?page=1`}
                variant="outline"
                onClick={() => setDownloadModal(null)}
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
