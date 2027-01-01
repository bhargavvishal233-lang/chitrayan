import React from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../state/storeContext';
import { SiteHeader } from '../components/SiteHeader';
import { WishlistRow } from '../components/LibraryRow';
import { EmptyState } from '../components/EmptyState';
import { Footer } from '../components/Footer';
import { BotanicalCorner, SaffronSwash } from '../components/SketchIcons';
import { usePageMeta } from '../utils/usePageMeta';
import './WishlistPage.css';

export const WishlistPage: React.FC = () => {
  const {
    authReady,
    isLoadingAccount,
    isSignedIn,
    wishlistSlugs,
    getBookBySlug,
  } = useStore();
  const savedBooks = isSignedIn
    ? wishlistSlugs
        .map((slug) => getBookBySlug(slug))
        .filter((b): b is NonNullable<typeof b> => Boolean(b))
    : [];

  usePageMeta({
    title: 'My wishlist — Chitrayan · चित्रायन',
    description: 'Stories you have saved to read or unlock later on Chitrayan.',
    noIndex: true,
  });

  return (
    <div className="wishlist-page">
      <SiteHeader />

      <main id="main-content" className="app-main app-main--with-mobile-nav">
        <div className="container-sketch wishlist-wrap">
          <header className="wishlist-head">
            <h1 className="wishlist-head__title">My wishlist</h1>
            <div className="wishlist-head__swash" aria-hidden="true">
              <SaffronSwash variant="wide" />
            </div>
          </header>

          {!authReady || isLoadingAccount ? (
            <EmptyState
              variant="wishlist"
              title="Loading your wishlist…"
              description="Checking your account session."
            />
          ) : !isSignedIn ? (
            <EmptyState
              variant="wishlist"
              title="Sign in for your personal wishlist"
              description="Saved stories belong privately to your Chitrayan account and never leak between readers on the same device."
              actionLabel="Sign in"
              actionTo="/sign-in?returnTo=%2Fwishlist"
            />
          ) : savedBooks.length > 0 ? (
            <>
              <div className="wishlist-list" role="list">
                {savedBooks.map((book) => (
                  <div key={book.slug} role="listitem">
                    <WishlistRow book={book} />
                  </div>
                ))}
              </div>

              <div className="wishlist-bottom-link-wrap">
                <span className="wishlist-bottom-rule" aria-hidden="true" />
                <div className="wishlist-bottom-center">
                  <BotanicalCorner className="wishlist-bottom-leaf" />
                  <Link to="/explore" className="wishlist-bottom-link">
                    <span>Explore books</span>
                    <SaffronSwash variant="underline" className="wishlist-bottom-link__swash" />
                  </Link>
                </div>
                <span className="wishlist-bottom-rule" aria-hidden="true" />
              </div>
            </>
          ) : (
            <EmptyState
              variant="wishlist"
              title="Wishlist empty"
              description="Tap the bookmark icon on any illustrated story to keep it here for later."
              actionLabel="Explore books"
              actionTo="/explore"
            />
          )}
        </div>

        <Footer />
      </main>
    </div>
  );
};
