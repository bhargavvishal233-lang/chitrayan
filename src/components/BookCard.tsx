import React from 'react';
import { Link } from 'react-router-dom';
import type { BookItem } from '../data/books';
import { useStore } from '../state/storeContext';
import { Tape } from './PaperSurface';
import { Price } from './Price';
import { WishlistToggle } from './WishlistToggle';
import './BookCard.css';

interface BookCardProps {
  book: BookItem;
  index?: number;
}

export const BookCard: React.FC<BookCardProps> = ({ book, index = 0 }) => {
  const { isBookFreeToRead } = useStore();
  const freeToRead = isBookFreeToRead(book);

  return (
    <article className="book-card">
      <div className="book-card__bookmark">
        <WishlistToggle slug={book.slug} bookTitle={book.title} />
      </div>

      <Link
        to={`/books/${book.slug}`}
        className="book-card__link"
      >
        <div className="book-card__frame-wrap">
          <Tape
            angle={index % 2 === 0 ? 'flat' : 'right'}
            className="book-card__tape"
          />
          <div className="book-card__cover-frame">
            <img
              src={book.coverPortraitImage}
              alt={`Illustrated cover art for ${book.title}`}
              className="book-card__img"
              loading={index < 4 ? 'eager' : 'lazy'}
              width={334}
              height={398}
            />
          </div>
        </div>

        <div className="book-card__meta">
          <span className="card-category">{book.collection}</span>
          <h2 className="book-card__title">{book.title}</h2>
          {book.hindiTitle && (
            <p lang="hi" className="book-card__hindi hindi-reading">
              {book.hindiTitle}
            </p>
          )}
          <div className="book-card__price">
            <Price
              pricePaise={book.pricePaise}
              availability={book.availability}
              size="pill"
              freeToRead={freeToRead}
            />
          </div>
        </div>
      </Link>
    </article>
  );
};
