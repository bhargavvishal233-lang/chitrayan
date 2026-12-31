import React from 'react';
import { SiteHeader } from '../components/SiteHeader';
import { EmptyState } from '../components/EmptyState';
import { Footer } from '../components/Footer';
import { usePageMeta } from '../utils/usePageMeta';

export const NotFoundPage: React.FC = () => {
  usePageMeta({
    title: 'Page not found — Chitrayan · चित्रायन',
    noIndex: true,
  });

  return (
    <div>
      <SiteHeader />
      <main id="main-content" className="app-main app-main--with-mobile-nav container-sketch" style={{ paddingBlock: '42px' }}>
        <EmptyState
          variant="search"
          title="Page not found"
          description="That page does not exist in this sketchbook. Return to Explore to browse our stories."
          actionLabel="Explore books"
          actionTo="/explore"
        />
      </main>
      <Footer />
    </div>
  );
};
