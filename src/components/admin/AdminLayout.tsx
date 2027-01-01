import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Navigate, useNavigate } from 'react-router-dom';
import { useStore } from '../../state/storeContext';
import { isStaffClientRole, type AdminOverviewSuccess } from '../../lib/backendApi';
import { adminFetchOverview } from '../../lib/adminApi';
import { EmptyState } from '../EmptyState';
import { PaperSurface } from '../PaperSurface';
import { BookMarkArt } from '../Logo';
import { SiteHeader } from '../SiteHeader';
import '../../pages/admin/AdminTheme.css';

interface NavEntry {
  to: string;
  label: string;
  icon: string;
  minRole: 'content_editor' | 'admin' | 'owner';
  end?: boolean;
}

const ADMIN_NAV: NavEntry[] = [
  { to: '/admin', label: 'Overview', icon: '◈', minRole: 'content_editor', end: true },
  { to: '/admin/books', label: 'Books Catalogue', icon: '📖', minRole: 'content_editor' },
  { to: '/admin/story', label: 'Story Builder', icon: '✒', minRole: 'content_editor' },
  { to: '/admin/media', label: 'Media Library', icon: '🖼', minRole: 'content_editor' },
  { to: '/admin/content', label: 'Website Content', icon: '✦', minRole: 'content_editor' },
  { to: '/admin/reviews', label: 'Reviews', icon: '★', minRole: 'content_editor' },
  { to: '/admin/analytics', label: 'Analytics', icon: '◔', minRole: 'content_editor' },
  { to: '/admin/users', label: 'Customers & Roles', icon: '👤', minRole: 'admin' },
  { to: '/admin/orders', label: 'Orders', icon: '🧾', minRole: 'admin' },
  { to: '/admin/payments', label: 'Payments', icon: '₹', minRole: 'admin' },
  { to: '/admin/coupons', label: 'Coupons', icon: '🏷', minRole: 'admin' },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: '⚑', minRole: 'admin' },
  { to: '/admin/settings', label: 'Settings & Owner', icon: '⚙', minRole: 'admin' },
];

function roleRank(role: string): number {
  if (role === 'owner') return 3;
  if (role === 'admin') return 2;
  if (role === 'content_editor') return 1;
  return 0;
}

interface AdminLayoutProps {
  title: string;
  subtitle?: string;
  requiredMinRole?: 'content_editor' | 'admin' | 'owner';
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  title,
  subtitle,
  requiredMinRole = 'content_editor',
  actions,
  children,
}) => {
  const navigate = useNavigate();
  const {
    authReady,
    isLoadingAccount,
    isSignedIn,
    userId,
    accountRole,
    emailVerified,
    readerName,
    readerEmail,
    withAdminAuth,
    resendVerificationEmail,
    refreshEmailVerification,
    signOut,
    showToast,
  } = useStore();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [darkTheme, setDarkTheme] = useState(() => {
    try {
      return localStorage.getItem('chitrayan.admin.theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [searchText, setSearchText] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [quickIndex, setQuickIndex] = useState<AdminOverviewSuccess | null>(null);
  const [serverAuthState, setServerAuthState] = useState<'idle' | 'checking' | 'authorized' | 'denied'>('idle');
  const [serverAuthError, setServerAuthError] = useState<string | null>(null);
  const [lastActivityMs, setLastActivityMs] = useState(() => Date.now());
  const [idleRemainingSec, setIdleRemainingSec] = useState(15 * 60);

  // Clear cached admin data on logout or account switch; confirm server-side authorization BEFORE mounting children.
  useEffect(() => {
    setQuickIndex(null);
    setSearchText('');
    setNotifOpen(false);

    if (!authReady || isLoadingAccount) {
      setServerAuthState('checking');
      setServerAuthError(null);
      return;
    }
    if (!isSignedIn || !isStaffClientRole(accountRole) || !emailVerified) {
      setServerAuthState('idle');
      setServerAuthError(null);
      return;
    }

    const ac = new AbortController();
    setServerAuthState('checking');
    setServerAuthError(null);
    void withAdminAuth((token) => adminFetchOverview(token, { range: '30d' }, ac.signal)).then(
      (res) => {
        if (ac.signal.aborted) return;
        if (res.ok) {
          setQuickIndex(res);
          setServerAuthState('authorized');
        } else {
          setQuickIndex(null);
          setServerAuthState('denied');
          setServerAuthError(res.message);
        }
      },
    );
    return () => ac.abort();
  }, [authReady, isLoadingAccount, isSignedIn, userId, accountRole, emailVerified, withAdminAuth]);

  // 15-minute admin inactivity timeout with early warning banner & clean signOut on expiry
  useEffect(() => {
    if (serverAuthState !== 'authorized') return;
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
  }, [serverAuthState, lastActivityMs, signOut, navigate]);

  const toggleTheme = () => {
    setDarkTheme((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('chitrayan.admin.theme', next ? 'dark' : 'light');
      } catch {}
      return next;
    });
  };

  const searchHits = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q || !quickIndex) return [];
    const hits: Array<{ id: string; label: string; kind: string; to: string }> = [];
    for (const b of quickIndex.books) {
      const titleVal = String(b.title || '');
      const slugVal = String(b.slug || b.id || '');
      if (`${titleVal} ${slugVal}`.toLowerCase().includes(q)) {
        hits.push({
          id: `b-${slugVal}`,
          label: titleVal,
          kind: 'Book',
          to: `/admin/books/${encodeURIComponent(slugVal)}/edit`,
        });
      }
    }
    for (const u of quickIndex.users) {
      const name = String(u.displayName || '');
      const email = String(u.email || '');
      const uid = String(u.uid || u.id || '');
      if (`${name} ${email} ${uid}`.toLowerCase().includes(q)) {
        hits.push({
          id: `u-${uid}`,
          label: `${name} (${email || uid.slice(0, 8)})`,
          kind: 'User',
          to: '/admin/users',
        });
      }
    }
    for (const o of quickIndex.orders) {
      const id = String(o.id || '');
      const bookTitle = String(o.bookTitle || '');
      if (`${id} ${bookTitle} ${String(o.status || '')}`.toLowerCase().includes(q)) {
        hits.push({
          id: `o-${id}`,
          label: `Order ${id.slice(0, 8)} · ${bookTitle}`,
          kind: 'Order',
          to: '/admin/orders',
        });
      }
    }
    return hits.slice(0, 8);
  }, [searchText, quickIndex]);

  const notifications = useMemo(() => {
    const notes: Array<{ id: string; text: string; to: string }> = [];
    if (!quickIndex) return notes;
    if (quickIndex.stats.pendingOrdersCount > 0) {
      notes.push({
        id: 'pending-orders',
        text: `${quickIndex.stats.pendingOrdersCount} order(s) currently pending Razorpay confirmation.`,
        to: '/admin/orders',
      });
    }
    if (quickIndex.stats.disputedOrdersCount > 0) {
      notes.push({
        id: 'disputes',
        text: `${quickIndex.stats.disputedOrdersCount} disputed order(s) require attention.`,
        to: '/admin/payments',
      });
    }
    if (notes.length === 0) {
      notes.push({
        id: 'clean',
        text: 'All operational queues clean — zero unresolved disputes or failures.',
        to: '/admin',
      });
    }
    return notes;
  }, [quickIndex]);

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

  const callerRank = roleRank(accountRole);
  const insufficientForPage = callerRank < roleRank(requiredMinRole);

  if (serverAuthState !== 'authorized') {
    return (
      <div className="policy-page">
        <SiteHeader />
        <main id="main-content" className="app-main container-sketch policy-wrap">
          {serverAuthState === 'denied' ? (
            <EmptyState
              variant="bookshelf"
              title="Server authorization denied"
              description={
                serverAuthError ||
                'Your Firebase session could not be verified for administrative access on the server.'
              }
              actionLabel="Sign in again"
              actionTo="/sign-in?returnTo=%2Fadmin"
            />
          ) : (
            <PaperSurface variant="raised" showCorners className="policy-card">
              <p>Confirming server-side Firebase Admin authorization…</p>
            </PaperSurface>
          )}
        </main>
      </div>
    );
  }

  return (
    <div
      className={`admin-shell ${collapsed ? 'is-collapsed' : ''}`}
      data-admin-theme={darkTheme ? 'dark' : 'light'}
    >
      <aside
        className={`admin-sidebar ${mobileNavOpen ? 'admin-sidebar--mobile-open' : ''}`}
        aria-label="Admin navigation sidebar"
      >
        <div className="admin-sidebar__brand">
          <Link to="/admin" className="admin-sidebar__brand-link" onClick={() => setMobileNavOpen(false)}>
            <BookMarkArt />
            {!collapsed && <span>Chitrayan Studio</span>}
          </Link>
          <button
            type="button"
            className="admin-sidebar__collapse-btn"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setCollapsed((p) => !p)}
          >
            {collapsed ? '»' : '«'}
          </button>
        </div>

        <nav className="admin-sidebar__nav">
          {ADMIN_NAV.map((item) => {
            const allowed = callerRank >= roleRank(item.minRole);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileNavOpen(false)}
                className={({ isActive }) =>
                  `admin-nav-item ${isActive ? 'is-active' : ''} ${!allowed ? 'is-locked' : ''}`
                }
                title={!allowed ? `${item.label} (Requires ${item.minRole})` : item.label}
              >
                <span className="admin-nav-icon" aria-hidden="true">
                  {item.icon}
                </span>
                {!collapsed && <span>{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="admin-sidebar__footer">
          <Link to="/" className="admin-nav-item">
            <span className="admin-nav-icon" aria-hidden="true">↗</span>
            {!collapsed && <span>View Storefront</span>}
          </Link>
          {mobileNavOpen && (
            <button
              type="button"
              className="admin-btn admin-btn--danger"
              onClick={() => setMobileNavOpen(false)}
            >
              Close menu
            </button>
          )}
        </div>
      </aside>

      <div className="admin-workspace">
        <header className="admin-topbar">
          <div className="admin-topbar__left">
            <button
              type="button"
              className="admin-mobile-menu-btn"
              aria-label="Open admin sidebar menu"
              onClick={() => setMobileNavOpen((p) => !p)}
            >
              ☰
            </button>
            <div className="admin-search-box">
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search books, users, UIDs, or orders…"
                aria-label="Global admin search"
              />
              {searchHits.length > 0 && (
                <div className="admin-search-results" role="listbox">
                  {searchHits.map((hit) => (
                    <button
                      key={hit.id}
                      type="button"
                      className="admin-search-hit"
                      onClick={() => {
                        setSearchText('');
                        navigate(hit.to);
                      }}
                    >
                      <span>{hit.label}</span>
                      <span className="adm-status adm-status--draft">{hit.kind}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="admin-topbar__right">
            <button
              type="button"
              className="admin-icon-pill"
              onClick={toggleTheme}
              aria-label="Toggle admin dark mode"
            >
              {darkTheme ? '☀ Parchment' : '☾ Night Ink'}
            </button>

            <button
              type="button"
              className="admin-icon-pill"
              onClick={() => setNotifOpen((p) => !p)}
              aria-expanded={notifOpen}
              aria-label="Notification center"
            >
              <span>Alerts</span>
              <span className="admin-notif-dot">{notifications.length}</span>
            </button>

            <Link to="/sign-in?returnTo=%2Fadmin" className="admin-icon-pill" title={readerEmail || ''}>
              <span>{readerName}</span>
              <span
                className={`admin-role-badge ${accountRole === 'owner' ? 'admin-role-badge--owner' : ''}`}
              >
                {accountRole.replace('_', ' ')}
              </span>
            </Link>

            <button
              type="button"
              className="admin-icon-pill"
              onClick={() => {
                setQuickIndex(null);
                void signOut().then(() => navigate('/sign-in', { replace: true }));
              }}
              aria-label="Lock and sign out of admin studio"
            >
              Sign out
            </button>

            {notifOpen && (
              <div className="admin-notif-popover" role="region" aria-label="Notifications">
                <strong>Admin Notification Center</strong>
                {notifications.map((n) => (
                  <Link
                    key={n.id}
                    to={n.to}
                    onClick={() => setNotifOpen(false)}
                    style={{ fontSize: '0.84rem', textDecoration: 'none', color: 'inherit' }}
                  >
                    • {n.text}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </header>

        <main id="main-content" className="admin-main">
          {idleRemainingSec <= 120 && (
            <div className="admin-panel" role="alert" style={{ borderColor: 'var(--adm-primary)' }}>
              <div className="admin-toolbar">
                <span>
                  Admin inactivity timeout in <strong>{idleRemainingSec}s</strong> — interact or click below to stay signed in.
                </span>
                <button
                  type="button"
                  className="admin-btn admin-btn--primary"
                  onClick={() => {
                    setLastActivityMs(Date.now());
                    setIdleRemainingSec(15 * 60);
                  }}
                >
                  Extend Admin Session
                </button>
              </div>
            </div>
          )}
          <div className="admin-page-header">
            <div>
              <h1 className="admin-page-title">{title}</h1>
              {subtitle && <p className="admin-page-sub">{subtitle}</p>}
            </div>
            {actions && <div className="admin-chip-row">{actions}</div>}
          </div>

          {insufficientForPage ? (
            <div className="admin-panel">
              <span className="adm-status adm-status--bad">Restricted Permission Tier</span>
              <h2>Role restriction: {requiredMinRole.replace('_', ' ')} access required</h2>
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
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
};
