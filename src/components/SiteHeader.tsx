import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../state/storeContext';
import { Logo } from './Logo';
import { BotanicalCorner, IconArrowLeft, IconClose, IconMenu, SaffronSwash } from './SketchIcons';
import './SiteHeader.css';

interface SiteHeaderProps {
  mode?: 'default' | 'checkout' | 'detail';
  backTo?: string;
  backLabel?: string;
  rightSlot?: React.ReactNode;
}

const NAV_ITEMS = [
  { to: '/', label: 'Home', end: true },
  { to: '/explore', label: 'Explore', end: false },
  { to: '/wishlist', label: 'Wishlist', end: false },
  { to: '/my-books', label: 'My Books', end: false },
] as const;

const AccountProfileMenu: React.FC<{ accountTo: string }> = ({ accountTo }) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const {
    isSignedIn,
    readerName,
    readerEmail,
    readerAvatarUrl,
    emailVerified,
    accountRole,
    isStaff,
    freeLaunchMode,
    orders,
    signOut,
  } = useStore();

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!isSignedIn) {
    return (
      <Link to={accountTo} className="account-ink" title="Sign in">
        Sign in
      </Link>
    );
  }

  const canOpenAdminDashboard = isStaff && emailVerified;
  const roleLabel =
    accountRole === 'owner'
      ? 'Owner'
      : accountRole === 'admin'
        ? 'Admin'
        : accountRole === 'content_editor'
          ? 'Content Editor'
          : 'Reader';

  return (
    <div className="account-menu" ref={wrapRef}>
      <button
        type="button"
        className="account-ink account-menu__trigger"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Open profile menu"
        title={`Signed in as ${readerName}`}
        onClick={() => setOpen((prev) => !prev)}
      >
        {readerAvatarUrl ? (
          <img
            src={readerAvatarUrl}
            alt=""
            className="account-menu__avatar"
            referrerPolicy="no-referrer"
          />
        ) : null}
        <span>Account</span>
        <span className="account-menu__caret" aria-hidden="true">
          ▾
        </span>
      </button>

      {open && (
        <div className="account-dropdown" role="menu" aria-label="Account profile dropdown">
          <div className="account-dropdown__header">
            <div className="account-dropdown__identity">
              <strong className="account-dropdown__name">{readerName}</strong>
              {readerEmail && <span className="account-dropdown__email">{readerEmail}</span>}
            </div>
            {canOpenAdminDashboard && (
              <span className="account-dropdown__role">{roleLabel}</span>
            )}
          </div>

          <div className="account-dropdown__links">
            <Link
              to={accountTo}
              role="menuitem"
              className="account-dropdown__item"
              onClick={() => setOpen(false)}
            >
              Profile &amp; Account
            </Link>
            <Link
              to="/my-books"
              role="menuitem"
              className="account-dropdown__item"
              onClick={() => setOpen(false)}
            >
              My Books
            </Link>
            <Link
              to="/wishlist"
              role="menuitem"
              className="account-dropdown__item"
              onClick={() => setOpen(false)}
            >
              Wishlist
            </Link>
            {(!freeLaunchMode || orders.length > 0) && (
              <Link
                to="/orders"
                role="menuitem"
                className="account-dropdown__item"
                onClick={() => setOpen(false)}
              >
                Orders &amp; Receipts
              </Link>
            )}
          </div>

          {canOpenAdminDashboard && (
            <button
              type="button"
              className="account-dropdown__admin-btn"
              onClick={() => {
                setOpen(false);
                navigate('/admin');
              }}
            >
              Admin Dashboard
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            className="account-dropdown__signout"
            onClick={() => {
              setOpen(false);
              void signOut().then(() => navigate('/', { replace: true }));
            }}
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
};

export const SiteHeader: React.FC<SiteHeaderProps> = ({
  mode = 'default',
  backTo = '/explore',
  backLabel = 'Back to book',
  rightSlot,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const { isSignedIn, isStaff, emailVerified, freeLaunchMode, orders } = useStore();
  const canOpenAdminDashboard = isSignedIn && isStaff && emailVerified;
  const returnTo = encodeURIComponent(`${location.pathname}${location.search}`);
  const accountTo =
    location.pathname === '/sign-in'
      ? `/sign-in${location.search}`
      : `/sign-in?returnTo=${returnTo}`;
  const account = mode === 'default' ? <AccountProfileMenu accountTo={accountTo} /> : null;

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  if (mode === 'checkout') {
    return (
      <header className="site-header site-header--checkout">
        <div className="container-sketch site-header__inner">
          <BotanicalCorner className="site-header__corner-tl" />
          <div className="site-header__mobile-back-row">
            <Link to={backTo} className="site-header__back-icon" aria-label={backLabel}>
              <IconArrowLeft size={22} />
            </Link>
          </div>
          <Logo />
          <Link to={backTo} className="site-header__back-pill">
            <IconArrowLeft size={16} />
            <span>{backLabel}</span>
          </Link>
        </div>
        <div className="site-header__baseline" aria-hidden="true" />
      </header>
    );
  }

  return (
    <header className={`site-header site-header--${mode}`}>
      <div className="container-sketch site-header__inner">
        <BotanicalCorner className="site-header__corner-tl" />
        {/* Mobile leading control: Hamburger menu on default pages, Back arrow on detail */}
        <div className="site-header__mobile-lead">
          {mode === 'detail' ? (
            <Link to={backTo} className="site-header__icon-btn" aria-label={backLabel}>
              <IconArrowLeft size={22} />
            </Link>
          ) : (
            <button
              type="button"
              className="site-header__icon-btn"
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={menuOpen}
              aria-controls="mobile-header-drawer"
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              {menuOpen ? <IconClose size={22} /> : <IconMenu size={22} />}
            </button>
          )}
        </div>

        <div className="site-header__brand">
          <Logo />
        </div>

        {/* Desktop navigation links with 180ms saffron underline */}
        <nav className="site-header__nav" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `site-header__link ${isActive ? 'is-active' : ''}`
              }
            >
              {({ isActive }) => (
                <>
                  <span>{item.label}</span>
                  <span
                    className={`site-header__underline ${isActive ? 'is-visible' : ''}`}
                    aria-hidden="true"
                  >
                    <SaffronSwash variant="underline" />
                  </span>
                </>
              )}
            </NavLink>
          ))}
          {account}
        </nav>

        <div className="site-header__mobile-trail">
          {rightSlot ?? account ?? <span className="site-header__spacer" aria-hidden="true" />}
        </div>
      </div>

      {/* Mobile slide-down paper menu drawer */}
      {mode !== 'detail' && menuOpen && (
        <nav
          id="mobile-header-drawer"
          className="site-header__drawer"
          aria-label="Mobile menu"
        >
          <div className="site-header__drawer-links">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `site-header__drawer-link ${isActive ? 'is-active' : ''}`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
          <div className="site-header__drawer-secondary">
            {canOpenAdminDashboard && <Link to="/admin">Admin Dashboard</Link>}
            {(!freeLaunchMode || orders.length > 0) && <Link to="/orders">Orders</Link>}
            <Link to="/help">Help</Link>
            <Link to="/contact">Contact</Link>
          </div>
        </nav>
      )}
      <div className="site-header__baseline" aria-hidden="true" />
    </header>
  );
};
