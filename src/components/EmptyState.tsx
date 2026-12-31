import React from 'react';
import { InkButton } from './InkButton';
import { SaffronSwash } from './SketchIcons';
import './EmptyState.css';

export type EmptyVariant = 'bookshelf' | 'search' | 'wishlist';

interface EmptyStateProps {
  variant: EmptyVariant;
  title: string;
  description: string;
  actionLabel?: string;
  actionTo?: string;
  onAction?: () => void;
}

const VARIANT_IMAGES: Record<EmptyVariant, { src: string; alt: string }> = {
  bookshelf: {
    src: '/art/empty-bookshelf.webp',
    alt: 'Ornate wooden bookshelf waiting for your illustrated storybooks',
  },
  search: {
    src: '/art/empty-magnifying-glass.webp',
    alt: 'Brass magnifying glass resting beside leaf sprigs',
  },
  wishlist: {
    src: '/art/empty-sleeping-monkey.webp',
    alt: 'Sleeping little monkey resting peacefully on a rock',
  },
};

export const EmptyState: React.FC<EmptyStateProps> = ({
  variant,
  title,
  description,
  actionLabel,
  actionTo,
  onAction,
}) => {
  const art = VARIANT_IMAGES[variant];

  return (
    <div className="empty-state" role="status">
      <img
        src={art.src}
        alt={art.alt}
        className="empty-state__art"
        loading="lazy"
      />
      <h2 className="empty-state__title">{title}</h2>
      <div className="empty-state__swash" aria-hidden="true">
        <SaffronSwash variant="short" />
      </div>
      <p className="empty-state__desc">{description}</p>
      {actionLabel && actionTo && (
        <InkButton to={actionTo} variant="primary">
          {actionLabel}
        </InkButton>
      )}
      {actionLabel && !actionTo && onAction && (
        <InkButton type="button" variant="outline" onClick={onAction}>
          {actionLabel}
        </InkButton>
      )}
    </div>
  );
};
