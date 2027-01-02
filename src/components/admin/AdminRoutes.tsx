import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, Outlet, Route, Routes, useNavigate } from 'react-router-dom';
import { useStore } from '../../state/storeContext';
import { isStaffClientRole, type AdminOverviewSuccess } from '../../lib/backendApi';
import { adminFetchOverview, adminVerifySession } from '../../lib/adminApi';
import { EmptyState } from '../EmptyState';
import { PaperSurface } from '../PaperSurface';
import { SiteHeader } from '../SiteHeader';
import { AdminOverviewPage } from '../../pages/admin/AdminOverviewPage';
import { AdminBooksPage } from '../../pages/admin/AdminBooksPage';
import { AdminBookEditorPage } from '../../pages/admin/AdminBookEditorPage';
import { AdminStoryBuilderPage } from '../../pages/admin/AdminStoryBuilderPage';
import { AdminMediaPage } from '../../pages/admin/AdminMediaPage';
import { AdminUsersPage } from '../../pages/admin/AdminUsersPage';
import { AdminOrdersPage } from '../../pages/admin/AdminOrdersPage';
import { AdminCouponsPage } from '../../pages/admin/AdminCouponsPage';
import { AdminReviewsPage } from '../../pages/admin/AdminReviewsPage';
import { AdminContentPage } from '../../pages/admin/AdminContentPage';
import { AdminSettingsPage } from '../../pages/admin/AdminSettingsPage';
import { AdminLayout, AdminSessionContext, roleRank } from './AdminLayout';

const AdminRouteGuard: React.FC = () => {
  const navigate = useNavigate();
  const {
    authReady,
    isLoadingAccount,
    isSignedIn,
    userId,
    accountRole,
    emailVerified,
    readerEmail,
    withAdminAuth,
    resendVerificationEmail,
    refreshEmailVerification,
    signOut,
    showToast,
  } = useStore();

  const withAdminAuthRef = useRef(withAdminAuth);
  withAdminAuthRef.current = withAdminAuth;

  const [verifiedUid, setVerifiedUid] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [quickIndex, setQuickIndex] = useState<AdminOverviewSuccess | null>(null);
  const [lastActivityMs, setLastActivityMs] = useState(() => Date.now());
  const [idleRemainingSec, setIdleRemainingSec] = useState(15 * 60);

  useEffect(() => {
    setVerifiedUid(null);
    setServerError(null);
    setQuickIndex(null);

    if (!authReady || isLoadingAccount) return;
    if (!isSignedIn || !userId || !isStaffClientRole(accountRole) || !emailVerified) return;

    let cancelled = false;
    const ac = new AbortController();
    void withAdminAuthRef
      .current((token) => adminVerifySession(token, ac.signal))
      .then((res) => {
        if (cancelled) return;
        if (res.ok) {
          setVerifiedUid(userId);
          setLastActivityMs(Date.now());
          setIdleRemainingSec(15 * 60);
          // Populate search/notification quickIndex in background without blocking route render.
          void withAdminAuthRef
            .current((t) => adminFetchOverview(t, { range: '30d' }, ac.signal))
            .then((ov) => {
              if (!cancelled && ov.ok) setQuickIndex(ov);
            });
        } else {
          setServerError(res.message);
          setVerifiedUid('DENIED');
        }
      });

    return () => {
      cancelled = true;
      ac.abort();
    };
  }, [authReady, isLoadingAccount, isSignedIn, userId, accountRole, emailVerified]);

  // 15-minute admin inactivity timeout
  useEffect(() => {
    if (!verifiedUid || verifiedUid === 'DENIED') return;
    const IDLE_LIMIT_MS = 15 * 60 * 1000;
    const bump = () => setLastActivityMs(Date.now());
    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    for (const ev of events) {
      window.addEventListener(ev, bump, { passive: true });
    }
    const timer = window.setInterval(() => {
      const remMs = IDLE_LIMIT_MS - (Date.now() - lastActivityMs);
      const remSec = Math.max(0, Math.ceil(remMs / 1000));
      setIdleRemainingSec(remSec);
      if (remSec <= 0) {
        window.clearInterval(timer);
        setQuickIndex(null);
        setVerifiedUid(null);
        void signOut().finally(() => {
          navigate('/sign-in?reason=admin_idle_timeout', { replace: true });
        });
      }
    }, 10000);
    return () => {
      for (const ev of events) {
        window.removeEventListener(ev, bump);
      }
      window.clearInterval(timer);
    };
  }, [verifiedUid, lastActivityMs, signOut, navigate]);

  if (authReady && !isSignedIn) {
    return <Navigate to="/sign-in?returnTo=%2Fadmin" replace />;
  }

  if (!authReady || isLoadingAccount) {
    return (
      <div className="policy-page">
        <SiteHeader />
        <main id="main-content" className="app-main container-sketch policy-wrap">
          <PaperSurface variant="raised" showCorners className="policy-card">
            <p>Verifying administrator permissions…</p>
          </PaperSurface>
        </main>
      </div>
    );
  }

  if (!isStaffClientRole(accountRole)) {
    return (
      <div className="policy-page">
        <SiteHeader />
        <main id="main-content" className="app-main container-sketch policy-wrap">
          <EmptyState
            variant="bookshelf"
            title="Admin access denied"
            description="Your account holds standard reader privileges. Dashboard routes and APIs are restricted to verified Owner, Admin, and Content Editor accounts."
            actionLabel="Back to My Books"
            actionTo="/my-books"
          />
        </main>
      </div>
    );
  }

  if (!emailVerified) {
    return (
      <div className="policy-page">
        <SiteHeader />
        <main id="main-content" className="app-main container-sketch policy-wrap">
          <PaperSurface variant="raised" showCorners className="policy-card">
            <span className="policy-draft-badge">Email Verification Required</span>
            <h1 className="policy-card__title">Verify administrator email</h1>
            <p>
              Every staff endpoint enforces a verified email claim on your Firebase ID token.
              Check your inbox for <strong>{readerEmail}</strong>, then refresh below.
            </p>
            <div className="policy-card__actions">
              <button
                type="button"
                className="admin-btn admin-btn--primary"
                onClick={() => {
                  void refreshEmailVerification().then((verified) => {
                    showToast(
                      verified
                        ? 'Email verified and ID token refreshed.'
                        : 'Email not verified yet in Firebase Auth.',
                    );
                  });
                }}
              >
                I’ve verified — refresh
              </button>
              <button
                type="button"
                className="admin-btn"
                onClick={() => {
                  void resendVerificationEmail().then((res) => {
                    if (res.error) showToast(res.error);
                  });
                }}
              >
                Resend verification email
              </button>
            </div>
          </PaperSurface>
        </main>
      </div>
    );
  }

  if (verifiedUid === 'DENIED') {
    return (
      <div className="policy-page">
        <SiteHeader />
        <main id="main-content" className="app-main container-sketch policy-wrap">
          <EmptyState
            variant="bookshelf"
            title="Server authorization denied"
            description={
              serverError ||
              'Your Firebase session could not be verified for administrative access on the server.'
            }
            actionLabel="Sign in again"
            actionTo="/sign-in?returnTo=%2Fadmin"
          />
        </main>
      </div>
    );
  }

  if (verifiedUid !== userId) {
    return (
      <div className="policy-page">
        <SiteHeader />
        <main id="main-content" className="app-main container-sketch policy-wrap">
          <PaperSurface variant="raised" showCorners className="policy-card">
            <p>Confirming server-side Firebase Admin authorization…</p>
          </PaperSurface>
        </main>
      </div>
    );
  }

  return (
    <AdminSessionContext.Provider
      value={{
        quickIndex,
        idleRemainingSec,
        extendSession: () => {
          setLastActivityMs(Date.now());
          setIdleRemainingSec(15 * 60);
        },
        clearAdminCache: () => {
          setQuickIndex(null);
          setVerifiedUid(null);
        },
      }}
    >
      <Outlet />
    </AdminSessionContext.Provider>
  );
};

const RequireTier: React.FC<{
  minRole: 'content_editor' | 'admin' | 'owner';
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ minRole, title, subtitle, children }) => {
  const { accountRole } = useStore();
  if (roleRank(accountRole) < roleRank(minRole)) {
    return (
      <AdminLayout title={title} subtitle={subtitle} requiredMinRole={minRole}>
        <div className="admin-panel">
          <span className="adm-status adm-status--bad">Restricted Permission Tier</span>
          <h2>Role restriction: {minRole.replace('_', ' ')} access required</h2>
          <p className="admin-page-sub">
            Your current role (<strong>{accountRole.replace('_', ' ')}</strong>) is permitted to edit
            books, story spreads, website content, reviews, and media, while financial orders,
            customer accounts, coupons, and role management remain server-restricted to Full
            Admins and Store Owner.
          </p>
          <div>
            <Link to="/admin/books" className="admin-btn admin-btn--primary">
              Open Books Catalogue
            </Link>
          </div>
        </div>
      </AdminLayout>
    );
  }
  return <>{children}</>;
};

export const AdminRoutes: React.FC = () => (
  <Routes>
    <Route element={<AdminRouteGuard />}>
      <Route index element={<AdminOverviewPage mode="overview" />} />
      <Route path="books" element={<AdminBooksPage />} />
      <Route path="books/new" element={<AdminBookEditorPage />} />
      <Route path="books/:id/edit" element={<AdminBookEditorPage />} />
      <Route path="books/:id/story" element={<AdminStoryBuilderPage />} />
      <Route path="story" element={<AdminStoryBuilderPage />} />
      <Route path="media" element={<AdminMediaPage />} />
      <Route
        path="users"
        element={
          <RequireTier
            minRole="admin"
            title="Customers & Staff Permissions"
            subtitle="Server-restricted to verified Full Admins and Store Owner."
          >
            <AdminUsersPage />
          </RequireTier>
        }
      />
      <Route
        path="orders"
        element={
          <RequireTier
            minRole="admin"
            title="Orders & Transaction Reports"
            subtitle="Server-restricted to verified Full Admins and Store Owner."
          >
            <AdminOrdersPage mode="orders" />
          </RequireTier>
        }
      />
      <Route
        path="payments"
        element={
          <RequireTier
            minRole="admin"
            title="Payments, Reconciliation & Refunds"
            subtitle="Server-restricted to verified Full Admins and Store Owner."
          >
            <AdminOrdersPage mode="payments" />
          </RequireTier>
        }
      />
      <Route path="analytics" element={<AdminOverviewPage mode="analytics" />} />
      <Route
        path="monetization"
        element={
          <RequireTier
            minRole="owner"
            title="Access & Monetization Controls"
            subtitle="Owner-only controls for Global Free Launch Mode, per-book Free/Paid access, pricing, and preview limits."
          >
            <AdminSettingsPage mode="monetization" />
          </RequireTier>
        }
      />
      <Route
        path="coupons"
        element={
          <RequireTier
            minRole="admin"
            title="Discounts & Coupons"
            subtitle="Server-restricted to verified Full Admins and Store Owner."
          >
            <AdminCouponsPage />
          </RequireTier>
        }
      />
      <Route path="reviews" element={<AdminReviewsPage />} />
      <Route path="content" element={<AdminContentPage />} />
      <Route
        path="settings"
        element={
          <RequireTier
            minRole="admin"
            title="Settings, Security & Owner Setup"
            subtitle="Server-restricted to verified Full Admins and Store Owner."
          >
            <AdminSettingsPage mode="settings" />
          </RequireTier>
        }
      />
      <Route
        path="audit-logs"
        element={
          <RequireTier
            minRole="admin"
            title="Security & Operations Audit Logs"
            subtitle="Server-restricted to verified Full Admins and Store Owner."
          >
            <AdminSettingsPage mode="audit-logs" />
          </RequireTier>
        }
      />
      <Route path="*" element={<AdminOverviewPage mode="overview" />} />
    </Route>
  </Routes>
);

export default AdminRoutes;
