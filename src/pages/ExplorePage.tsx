import React, { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { type CollectionId, filterCatalogueBooks } from '../data/books';
import { useStore } from '../state/storeContext';
import { SiteHeader } from '../components/SiteHeader';
import { SearchField } from '../components/SearchField';
import { FilterChip } from '../components/FilterChip';
import { BookCard } from '../components/BookCard';
import { EmptyState } from '../components/EmptyState';
import { Footer } from '../components/Footer';
import { SaffronSwash } from '../components/SketchIcons';
import { usePageMeta } from '../utils/usePageMeta';
import './ExplorePage.css';

const FILTER_OPTIONS: ReadonlyArray<'All' | CollectionId> = [
  'All',
  'Ramayana',
  'Mahabharata',
  'Krishna',
];

function parseCollectionParam(raw: string | null): 'All' | CollectionId {
  if (raw === 'Ramayana' || raw === 'Mahabharata' || raw === 'Krishna') {
    return raw;
  }
  return 'All';
}

export const ExplorePage: React.FC = () => {
  const { catalogue } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get('q') ?? '';
  const collection = parseCollectionParam(searchParams.get('collection'));
  const availableOnly = searchParams.get('available') === '1';

  usePageMeta({
    title: 'Explore stories — Chitrayan · चित्रायन',
    description:
      'Browse Chitrayan Hindi illustrated storybooks across Ramayana, Mahabharata, and Krishna collections.',
  });

  const filteredBooks = useMemo(
    () => filterCatalogueBooks(query, collection, availableOnly, catalogue),
    [query, collection, availableOnly, catalogue],
  );

  const handleQueryChange = (nextQ: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (nextQ) next.set('q', nextQ);
      else next.delete('q');
      return next;
    }, { replace: true });
  };

  const handleAvailableToggle = () => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (availableOnly) next.delete('available');
      else next.set('available', '1');
      return next;
    }, { replace: false });
  };

  const handleCollectionChange = (nextCol: 'All' | CollectionId) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (nextCol !== 'All') next.set('collection', nextCol);
      else next.delete('collection');
      return next;
    }, { replace: false });
  };

  const handleClearFilters = () => {
    setSearchParams(new URLSearchParams(), { replace: false });
  };

  return (
    <div className="explore-page">
      <SiteHeader />

      <main id="main-content" className="app-main app-main--with-mobile-nav">
        <section className="container-sketch explore-head">
          <div className="explore-head__title-block">
            <h1 className="explore-head__title">Explore stories</h1>
            <div className="explore-head__swash" aria-hidden="true">
              <SaffronSwash variant="wide" />
            </div>
          </div>

          <div className="explore-head__search">
            <SearchField
              value={query}
              onChange={handleQueryChange}
              placeholder="Search books"
              label="Search books by Hindi or English title"
            />
          </div>
        </section>

        <section className="container-sketch explore-filters" aria-label="Collection filters">
          <span className="explore-filters__rule" aria-hidden="true" />
          <div className="explore-filters__chips">
            {FILTER_OPTIONS.map((option) => (
              <FilterChip
                key={option}
                label={option}
                active={collection === option}
                onClick={() => handleCollectionChange(option)}
              />
            ))}
          </div>
          <span className="explore-filters__rule" aria-hidden="true" />
        </section>

        <section
          className="container-sketch explore-results"
          aria-live="polite"
          aria-label="Catalogue results"
        >
          <div className="catalogue-status">
            <span>
              {filteredBooks.length} {filteredBooks.length === 1 ? 'book' : 'books'}
            </span>
            <label>
              <input
                type="checkbox"
                checked={availableOnly}
                onChange={handleAvailableToggle}
              />
              Available now
            </label>
          </div>
          {filteredBooks.length > 0 ? (
            <div className="explore-grid">
              {filteredBooks.map((book, index) => (
                <BookCard key={book.slug} book={book} index={index} />
              ))}
            </div>
          ) : (
            <EmptyState
              variant="search"
              title="No results"
              description={`No illustrated stories matched "${query.trim() || collection}". Try another Hindi or English keyword.`}
              actionLabel="Clear filters"
              onAction={handleClearFilters}
            />
          )}
        </section>

        <Footer showHorizon horizonVariant="landscape" />
      </main>
    </div>
  );
};
