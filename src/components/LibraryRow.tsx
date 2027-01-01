import React from 'react';
import { Link } from 'react-router-dom';
import type { BookItem } from '../data/books';
import { useStore } from '../state/storeContext';
import { BookCover } from './BookCover';
import { InkButton } from './InkButton';
import { PaperSurface, Tape } from './PaperSurface';
import { Price } from './Price';
import { WishlistToggle } from './WishlistToggle';
import { IconDownload, SaffronSwash } from './SketchIcons';
import './LibraryRow.css';

interface WishlistRowProps {
  book: BookItem;
}

export const WishlistRow: React.FC<WishlistRowProps> = ({ book }) => {
  const { isBookFreeToRead } = useStore();
  const freeToRead = isBookFreeToRead(book);

  return (
    <PaperSurface as="article" variant="raised" className="wishlist-row">
      <Link to={`/books/${book.slug}`} className="wishlist-row__media">
        <img
          src={book.wishlistImage}
          alt={`Artwork for ${book.title}`}
          loading="lazy"
          className="wishlist-row__img"
        />
      </Link>

      <div className="wishlist-row__info">
        <h2 className="wishlist-row__title">
          <Link to={`/books/${book.slug}`}>{book.title}</Link>
        </h2>
        <div className="wishlist-row__swash" aria-hidden="true">
          <SaffronSwash variant="short" />
        </div>
        <div className="wishlist-row__price">
          <Price
            pricePaise={book.pricePaise}
            availability={book.availability}
            size="inline"
            freeToRead={freeToRead}
          />
        </div>
      </div>

      <div className="wishlist-row__actions">
        {book.availability === 'available' ? (
          <InkButton to={`/books/${book.slug}`} variant="primary" size="md">
            {freeToRead ? 'Read for Free' : 'View book'}
          </InkButton>
        ) : (
          <span className="wishlist-row__placeholder" aria-hidden="true" />
        )}
        <WishlistToggle slug={book.slug} bookTitle={book.title} />
      </div>
    </PaperSurface>
  );
};

interface LibraryShelfRowProps {
  book: BookItem;
  currentPage: number;
  isFreeRead?: boolean;
  freeLaunchMode?: boolean;
  onDownloadClick: () => void;
}

export const LibraryRow: React.FC<LibraryShelfRowProps> = ({
  book,
  currentPage,
  isFreeRead = false,
  freeLaunchMode = false,
  onDownloadClick,
}) => {
  const safePage = Math.max(1, Math.min(book.totalPages, currentPage));
  const percent = Math.round((safePage / book.totalPages) * 100);
  const isCompleted = safePage >= book.totalPages;
  const actionLabel =
    safePage <= 1
      ? isFreeRead || freeLaunchMode
        ? 'Start Reading'
        : 'Start reading'
      : isCompleted
        ? 'Read again'
        : isFreeRead || freeLaunchMode
          ? 'Continue Reading'
          : 'Resume reading';

  return (
    <div className="library-shelf-wrap">
      <Tape angle="flat" className="library-shelf__tape" />
      <PaperSurface as="article" variant="raised" className="library-shelf">
        <div className="library-shelf__cover-col">
          <BookCover book={book} size="mini" className="library-shelf__cover" />
        </div>

        <div className="library-shelf__main-col">
          {book.hindiTitle && (
            <p lang="hi" className="library-shelf__hi hindi-display">
              {book.hindiTitle}
            </p>
          )}
          <h3 className="library-shelf__title">{book.title}</h3>
          <p className="library-shelf__progress-text">
            {isCompleted
              ? `Completed (${book.totalPages} of ${book.totalPages} pages)`
              : `Page ${safePage} of ${book.totalPages}`}
          </p>

          <div
            className="library-shelf__bar"
            role="progressbar"
            aria-valuenow={safePage}
            aria-valuemin={1}
            aria-valuemax={book.totalPages}
            aria-label={`Reading progress: page ${safePage} of ${book.totalPages}`}
          >
            <span
              className="library-shelf__bar-fill"
              style={{ width: `${percent}%` }}
            />
          </div>

          <div className="library-shelf__buttons">
            <InkButton
              to={`/read/${book.slug}?page=${safePage}`}
              variant="primary"
              size="md"
            >
              {actionLabel}
            </InkButton>
            {!isFreeRead && (
              <InkButton
                type="button"
                variant="outline"
                size="md"
                onClick={onDownloadClick}
                iconLeft={<IconDownload size={18} />}
              >
                Download PDF
              </InkButton>
            )}
          </div>
        </div>

        {book.shorelineImage && (
          <div className="library-shelf__art-col">
            <img
              src={book.shorelineImage}
              alt="Hanuman seated on coastal rocks looking toward the horizon"
              className="library-shelf__shoreline"
            />
          </div>
        )}
      </PaperSurface>
    </div>
  );
};
