import React, { useState } from 'react';
import { BOOKS_CATALOGUE } from '../data/books';
import { SiteHeader } from '../components/SiteHeader';
import { PaperSurface, Tape, TornEdge } from '../components/PaperSurface';
import { InkButton } from '../components/InkButton';
import { SearchField } from '../components/SearchField';
import { FilterChip } from '../components/FilterChip';
import { WishlistToggle } from '../components/WishlistToggle';
import { Price } from '../components/Price';
import { Accordion } from '../components/Accordion';
import { Skeleton } from '../components/Skeleton';
import { EmptyState } from '../components/EmptyState';
import {
  IconArrowLeft,
  IconArrowRight,
  IconBookmark,
  IconBookshelf,
  IconClose,
  IconDownload,
  IconHeart,
  IconHome,
  SaffronSwash,
} from '../components/SketchIcons';
import { Footer } from '../components/Footer';
import { usePageMeta } from '../utils/usePageMeta';

export const ComponentShowcasePage: React.FC = () => {
  const [query, setQuery] = useState('');
  const [chip, setChip] = useState<'All' | 'Ramayana' | 'Krishna'>('All');

  usePageMeta({
    title: 'Component Library — Chitrayan Dev',
    noIndex: true,
  });

  return (
    <div>
      <SiteHeader />
      <main id="main-content" className="app-main app-main--with-mobile-nav container-sketch" style={{ paddingBlock: '24px', gap: '28px' }}>
        <PaperSurface variant="raised" showCorners className="policy-card" style={{ maxWidth: '1080px' }}>
          <h1 style={{ fontStyle: 'italic', marginBottom: '4px' }}>Chitrayan Component Kit (Board 14)</h1>
          <div style={{ width: '200px', marginBottom: '18px' }}>
            <SaffronSwash variant="short" />
          </div>

          <section style={{ marginBottom: '24px' }}>
            <h2>Buttons</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
              <InkButton variant="primary">Buy eBook ₹49</InkButton>
              <InkButton variant="outline">Free Preview</InkButton>
              <InkButton variant="outline" iconLeft={<IconDownload size={18} />}>Download PDF</InkButton>
              <InkButton variant="disabled">Coming soon</InkButton>
              <InkButton variant="primary" loading>Processing</InkButton>
            </div>
          </section>

          <section style={{ marginBottom: '24px', display: 'grid', gap: '12px' }}>
            <h2>Search &amp; Filter Chips</h2>
            <div style={{ maxWidth: '420px' }}>
              <SearchField value={query} onChange={setQuery} />
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
              {(['All', 'Ramayana', 'Krishna'] as const).map((item) => (
                <FilterChip key={item} label={item} active={chip === item} onClick={() => setChip(item)} />
              ))}
            </div>
          </section>

          <section style={{ marginBottom: '24px' }}>
            <h2>Sketch Icons &amp; Wishlist Toggle</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '18px', color: 'var(--color-espresso)' }}>
              <IconHome size={26} />
              <IconHeart size={26} />
              <IconBookmark size={26} />
              <IconBookmark size={26} filled />
              <IconBookshelf size={26} />
              <IconClose size={26} />
              <IconArrowLeft size={26} />
              <IconArrowRight size={26} />
              <IconDownload size={26} />
              <WishlistToggle slug={BOOKS_CATALOGUE[0].slug} bookTitle={BOOKS_CATALOGUE[0].title} />
              <Price pricePaise={4900} availability="available" />
              <Price pricePaise={null} availability="coming_soon" />
            </div>
          </section>

          <section style={{ marginBottom: '24px' }}>
            <h2>TornEdge, Tape, Skeleton &amp; Accordion</h2>
            <div style={{ position: 'relative', padding: '18px', border: '1px solid var(--color-line)', borderRadius: '10px', marginBottom: '12px' }}>
              <Tape angle="flat" style={{ top: '-10px', left: '24px' }} />
              <Skeleton width="65%" height="18px" />
            </div>
            <TornEdge />
            <Accordion
              items={[
                { id: '1', title: 'About this book', content: <p>Sample accordion drawer content.</p> },
              ]}
            />
          </section>

          <section>
            <h2>Empty States</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
              <EmptyState variant="bookshelf" title="No books yet" description="Empty shelf state." />
              <EmptyState variant="search" title="No results" description="Zero results state." />
              <EmptyState variant="wishlist" title="Wishlist empty" description="Empty wishlist state." />
            </div>
          </section>
        </PaperSurface>
      </main>
      <Footer />
    </div>
  );
};
