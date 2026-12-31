import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  IconBookshelf,
  IconCompass,
  IconHeart,
  IconHome,
  SaffronSwash,
} from './SketchIcons';
import './MobileNav.css';

const MOBILE_ITEMS = [
  { to: '/', label: 'Home', end: true, Icon: IconHome },
  { to: '/explore', label: 'Explore', end: false, Icon: IconCompass },
  { to: '/wishlist', label: 'Wishlist', end: false, Icon: IconHeart },
  { to: '/my-books', label: 'My Books', end: false, Icon: IconBookshelf },
] as const;

export const MobileNav: React.FC = () => {
  return (
    <nav className="mobile-nav" aria-label="Bottom navigation">
      <div className="mobile-nav__edge" aria-hidden="true" />
      <ul className="mobile-nav__list">
        {MOBILE_ITEMS.map(({ to, label, end, Icon }) => (
          <li key={to} className="mobile-nav__item">
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                `mobile-nav__link ${isActive ? 'is-active' : ''}`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon size={21} className="mobile-nav__icon" />
                  <span className="mobile-nav__label">{label}</span>
                  {isActive && (
                    <span className="mobile-nav__underline" aria-hidden="true">
                      <SaffronSwash variant="underline" />
                    </span>
                  )}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
};
