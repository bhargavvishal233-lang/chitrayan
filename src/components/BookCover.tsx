import React from 'react';
import type { BookItem } from '../data/books';
import './BookCover.css';

interface BookCoverProps {
  book: BookItem;
  size?: 'hero' | 'mini' | 'card';
  className?: string;
}

export const BookCover: React.FC<BookCoverProps> = ({
  book,
  size = 'hero',
  className = '',
}) => {
  const isSamudra3d = book.slug === 'samudra-ke-us-paar' && size !== 'card';

  if (isSamudra3d) {
    return (
      <div className={`book-cover book-cover--3d book-cover--${size} ${className}`}>
        <img
          src={book.coverImage}
          alt={`Hardcover edition of ${book.title}`}
          className="book-cover__img-3d"
          width={552}
          height={640}
        />
      </div>
    );
  }

  return (
    <div className={`book-cover book-cover--framed book-cover--${size} ${className}`}>
      <div className="book-cover__spine" aria-hidden="true" />
      <div className="book-cover__face">
        <img
          src={book.coverPortraitImage}
          alt={`Illustrated cover of ${book.title}`}
          className="book-cover__img-portrait"
          width={334}
          height={398}
        />
        <div className="book-cover__title-overlay">
          {book.hindiTitle && (
            <span lang="hi" className="book-cover__hindi hindi-display">
              {book.hindiTitle}
            </span>
          )}
          <span className="book-cover__english">{book.title}</span>
        </div>
      </div>
    </div>
  );
};
