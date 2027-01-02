import React, { createContext, useContext, useMemo, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useStore } from '../../state/storeContext';
import type { AdminOverviewSuccess } from '../../lib/backendApi';
import { BookMarkArt } from '../Logo';
import '../../pages/admin/AdminTheme.css';

export interface AdminSessionContextValue {
  quickIndex: AdminOverviewSuccess | null;
  idleRemainingSec: number;
  extendSession: () => void;
  clearAdminCache: () => void;
}

export const AdminSessionContext = createContext<AdminSessionContextValue>({
  quickIndex: null,
  idleRemainingSec: 15 * 60,
  extendSession: () => {},
  clearAdminCache: () => {},
});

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
  { to: '/admin/monetization', label: 'Access & Monetization', icon: '✦', minRole: 'owner' },
  { to: '/admin/users', label: 'Customers & Roles', icon: '👤', minRole: 'admin' },
  { to: '/admin/orders', label: 'Orders', icon: '🧾', minRole: 'admin' },
  { to: '/admin/payments', label: 'Payments', icon: '₹', minRole: 'admin' },
  { to: '/admin/coupons', label: 'Coupons', icon: '🏷', minRole: 'admin' },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: '⚑', minRole: 'admin' },
  { to: '/admin/settings', label: 'Settings & Owner', icon: '⚙', minRole: 'admin' },
];

export function roleRank(role: string): number {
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
  const { accountRole, readerName, readerEmail, signOut } = useStore();
  const { quickIndex, idleRemainingSec, extendSession, clearAdminCache } =
    useContext(AdminSessionContext);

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

  const callerRank = roleRank(accountRole);
  const insufficientForPage = callerRank < roleRank(requiredMinRole);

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
                clearAdminCache();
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
                  onClick={extendSession}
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
