import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import type { AdminOverviewSuccess } from '../lib/backendApi';
import { useStore } from '../state/storeContext';
import { SiteHeader } from '../components/SiteHeader';
import { PaperSurface } from '../components/PaperSurface';
import { EmptyState } from '../components/EmptyState';
import { Footer } from '../components/Footer';
import { SaffronSwash } from '../components/SketchIcons';
import { usePageMeta } from '../utils/usePageMeta';
import './PolicySupportPages.css';

export const AdminPage: React.FC = () => {
  const { authReady, isSignedIn, accountRole, loadAdminOverview } = useStore();
  const [overview, setOverview] = useState<AdminOverviewSuccess | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  usePageMeta({
    title: 'Admin Overview — Chitrayan',
    description: 'Server-verified administrator diagnostics for Chitrayan.',
    noIndex: true,
  });

  useEffect(() => {
    if (!authReady || !isSignedIn || accountRole !== 'admin') return;
    const ac = new AbortController();
    setLoading(true);
    setErrorMsg(null);
    loadAdminOverview(ac.signal)
      .then((res) => {
        if (ac.signal.aborted) return;
        if (res.ok) {
          setOverview(res);
        } else {
          setErrorMsg(res.message);
        }
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, [authReady, isSignedIn, accountRole, loadAdminOverview]);

  if (authReady && !isSignedIn) {
    return <Navigate to="/sign-in?returnTo=%2Fadmin" replace />;
  }

  return (
    <div className="policy-page">
      <SiteHeader />
      <main id="main-content" className="app-main app-main--with-mobile-nav container-sketch policy-wrap">
        {!authReady ? (
          <PaperSurface variant="raised" showCorners className="policy-card">
            <p>Verifying administrator permissions…</p>
          </PaperSurface>
        ) : accountRole !== 'admin' ? (
          <EmptyState
            variant="bookshelf"
            title="Admin access denied"
            description="Your account has standard reader permissions. Administrative tools require a server-assigned admin role."
            actionLabel="Back to My Books"
            actionTo="/my-books"
          />
        ) : (
          <PaperSurface variant="raised" showCorners className="policy-card">
            <span className="policy-draft-badge">Role-Based Admin View</span>
            <h1 className="policy-card__title">Store Operations</h1>
            <div className="policy-card__swash" aria-hidden="true">
              <SaffronSwash variant="short" />
            </div>

            {loading ? (
              <p>Loading server-verified operational counts…</p>
            ) : errorMsg ? (
              <p role="alert">{errorMsg}</p>
            ) : overview ? (
              <div className="policy-sections">
                <section>
                  <h2>Catalogue &amp; Entitlements</h2>
                  <p>
                    Published Books: <strong>{overview.stats.booksCount}</strong> · Paid Orders:{' '}
                    <strong>{overview.stats.paidOrdersCount}</strong> · Active Entitlements:{' '}
                    <strong>{overview.stats.activeEntitlementsCount}</strong>
                  </p>
                </section>
                <section>
                  <h2>Recent Payment Webhook Events ({overview.recentEvents.length})</h2>
                  {overview.recentEvents.length === 0 ? (
                    <p>No payment gateway events logged yet.</p>
                  ) : (
                    <ul>
                      {overview.recentEvents.map((ev) => (
                        <li key={ev.id}>
                          <code>{ev.event_type}</code> · {ev.status} · {ev.created_at}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            ) : null}
          </PaperSurface>
        )}
      </main>
      <Footer />
    </div>
  );
};
