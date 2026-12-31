import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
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

export const SiteHeader: React.FC<SiteHeaderProps> = ({
  mode = 'default',
  backTo = '/explore',
  backLabel = 'Back to book',
  rightSlot,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const { isSignedIn, readerName } = useStore();
  const returnTo = encodeURIComponent(`${location.pathname}${location.search}`);
  const accountTo =
    location.pathname === '/sign-in'
      ? `/sign-in${location.search}`
      : `/sign-in?returnTo=${returnTo}`;
  const account =
    mode === 'default' ? (
      <Link
        to={accountTo}
        className="account-ink"
        title={isSignedIn ? `Signed in as ${readerName}` : 'Sign in'}
      >
        {isSignedIn ? 'Account' : 'Sign in'}
      </Link>
    ) : null;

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
            <Link to="/orders">Orders</Link>
            <Link to="/help">Help</Link>
            <Link to="/contact">Contact</Link>
          </div>
        </nav>
      )}
      <div className="site-header__baseline" aria-hidden="true" />
    </header>
  );
};
