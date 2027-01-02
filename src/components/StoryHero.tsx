import React from 'react';
import { Link } from 'react-router-dom';
import type { BookItem } from '../data/books';
import { formatInrFromPaise } from '../utils/currency';
import { useStore } from '../state/storeContext';
import { InkButton } from './InkButton';
import { SaffronSwash } from './SketchIcons';
import './StoryHero.css';

interface StoryHeroProps {
  book: BookItem;
  eyebrowOverride?: string | null;
  subtitleOverride?: string | null;
}

export const StoryHero: React.FC<StoryHeroProps> = ({
  book,
  eyebrowOverride,
  subtitleOverride,
}) => {
  const {
    isBookOwned,
    isBookFreeToRead,
    isBookInLibrary,
    canReadBookNow,
    getReadingProgress,
  } = useStore();
  const owned = isBookOwned(book.slug);
  const freeMode = isBookFreeToRead(book);
  const inLibrary = isBookInLibrary(book.slug);
  const canRead = canReadBookNow(book);
  const progress = getReadingProgress(book.slug);
  const priceLabel = book.pricePaise !== null ? formatInrFromPaise(book.pricePaise) : '';
  const heroSrc = book.heroImage ?? book.coverImage;
  const heroMobileSrc = book.heroMobileImage ?? heroSrc;
  const heroAlt =
    book.slug === 'samudra-ke-us-paar'
      ? 'Elder Jamvant sitting on coastal rocks gently reminding a crowned young Hanuman of his forgotten strength'
      : book.synopsis || book.title;

  return (
    <section className="story-hero" aria-labelledby="hero-story-title">
      <div className="container-sketch story-hero__grid">
        <div className="story-hero__art-col">
          <picture>
            <source
              media="(max-width: 899px)"
              srcSet={heroMobileSrc}
            />
            <img
              src={heroSrc}
              alt={heroAlt}
              className="story-hero__img"
              width={952}
              height={678}
              fetchPriority="high"
            />
          </picture>
        </div>

        <div className="story-hero__copy-col">
          <img
            src="/art/motif-child-hanuman-sun.webp"
            alt=""
            aria-hidden="true"
            className="story-hero__sun-motif"
            width={390}
            height={185}
          />

          <div className="story-hero__titles">
            {freeMode && (
              <div className="story-hero__free-badge-wrap">
                <span className="story-hero__free-badge">FREE TO READ</span>
              </div>
            )}
            <p className="edition-kicker">
              {eyebrowOverride?.trim() || `${book.collection} · Illustrated in Hindi`}
            </p>
            <h1 id="hero-story-title" lang="hi" className="story-hero__title hindi-display">
              {book.hindiTitle ?? book.title}
            </h1>
            <div className="story-hero__swash" aria-hidden="true">
              <SaffronSwash variant="wide" />
            </div>
            <p className="story-hero__subtitle">{subtitleOverride?.trim() || book.title}</p>
          </div>

          <div className="story-hero__actions">
            {freeMode ? (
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
            ) : owned ? (
              <InkButton
                to={`/read/${book.slug}?page=${progress.lastPage}`}
                variant="primary"
                size="lg"
              >
                {progress.lastPage > 1 ? 'Resume reading' : 'Start reading'}
              </InkButton>
            ) : (
              <InkButton
                to={`/checkout/${book.slug}`}
                variant="primary"
                size="lg"
              >
                Buy eBook {priceLabel}
              </InkButton>
            )}
            <InkButton
              to={`/books/${book.slug}/preview?page=1`}
              variant="outline"
              size="lg"
            >
              Free Preview
            </InkButton>
          </div>

          <Link className="edition-details" to={`/books/${book.slug}`}>
            About the book <span aria-hidden="true">→</span>
          </Link>

          <img
            src="/art/motif-mountains-sketch.webp"
            alt=""
            aria-hidden="true"
            className="story-hero__mountains"
            width={530}
            height={125}
          />
        </div>
      </div>
    </section>
  );
};
