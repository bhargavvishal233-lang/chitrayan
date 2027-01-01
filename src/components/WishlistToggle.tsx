import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { trackStoreAnalytics } from '../lib/adminApi';
import { useStore } from '../state/storeContext';
import { IconBookmark, IconHeart } from './SketchIcons';
import './WishlistToggle.css';

interface WishlistToggleProps {
  slug: string;
  bookTitle: string;
  variant?: 'icon' | 'inline-label' | 'heart-icon';
  className?: string;
}

export const WishlistToggle: React.FC<WishlistToggleProps> = ({
  slug,
  bookTitle,
  variant = 'icon',
  className = '',
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { authReady, isSignedIn, isWishlisted, toggleWishlist, showToast } = useStore();
  const saved = isWishlisted(slug);
  const [flicking, setFlicking] = useState(false);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();

    if (!authReady) {
      return;
    }

    if (!isSignedIn) {
      const returnTo = encodeURIComponent(`${location.pathname}${location.search}`);
      showToast('Sign in to save books to your wishlist');
      navigate(`/sign-in?returnTo=${returnTo}`);
      return;
    }

    setFlicking(true);
    if (!saved) {
      trackStoreAnalytics('wishlist_add', slug);
    }
    void toggleWishlist(slug);
    window.setTimeout(() => setFlicking(false), 320);
  };

  const label = saved
    ? `Remove ${bookTitle} from wishlist`
    : `Save ${bookTitle} to wishlist`;

  if (variant === 'inline-label') {
    return (
      <button
        type="button"
        onClick={handleClick}
        aria-pressed={saved}
        aria-label={label}
        className={`wishlist-toggle wishlist-toggle--inline ${saved ? 'is-saved' : ''} ${
          flicking ? 'is-flicking' : ''
        } ${className}`}
      >
        <IconBookmark size={20} filled={saved} className="wishlist-toggle__icon" />
        <span>{saved ? 'Saved in wishlist' : 'Save to wishlist'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={saved}
      aria-label={label}
      title={label}
      className={`wishlist-toggle wishlist-toggle--icon ${saved ? 'is-saved' : ''} ${
        flicking ? 'is-flicking' : ''
      } ${className}`}
    >
      {variant === 'heart-icon' ? (
        <IconHeart size={22} filled={saved} className="wishlist-toggle__icon" />
      ) : (
        <IconBookmark size={21} filled={saved} className="wishlist-toggle__icon" />
      )}
    </button>
  );
};
