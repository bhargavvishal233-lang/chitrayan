import React from 'react';
import { InkButton } from './InkButton';
import { PaperSurface } from './PaperSurface';
import { BotanicalCorner, SaffronSwash } from './SketchIcons';
import './PaymentState.css';

export type PaymentVisualState =
  | 'sign_in'
  | 'confirmed'
  | 'pending'
  | 'failed'
  | 'cancelled'
  | 'refunded'
  | 'loading';

interface PaymentStateProps {
  state: PaymentVisualState;
  title: string;
  description?: string;
  primaryLabel: string;
  primaryTo?: string;
  onPrimaryClick?: () => void;
  primaryLoading?: boolean;
  secondaryLabel?: string;
  secondaryTo?: string;
  onSecondaryClick?: () => void;
  metaNote?: string;
  extraContent?: React.ReactNode;
}

const STATE_ART: Record<PaymentVisualState, { src: string; alt: string }> = {
  sign_in: {
    src: '/art/state-signin-book.webp',
    alt: 'Open glowing sketchbook resting on coastal rocks beneath warm sunrays',
  },
  confirmed: {
    src: '/art/state-success-bell.webp',
    alt: 'Traditional brass temple bell with green checkmark signifying order confirmation',
  },
  pending: {
    src: '/art/state-pending-hourglass.webp',
    alt: 'Wooden and brass hourglass with falling golden sand',
  },
  failed: {
    src: '/art/state-failed-quill.webp',
    alt: 'Broken quill nib beside an overturned ink pot',
  },
  cancelled: {
    src: '/art/state-failed-quill.webp',
    alt: 'Sketchbook quill and ink pot showing cancelled checkout',
  },
  refunded: {
    src: '/art/state-pending-hourglass.webp',
    alt: 'Sketchbook hourglass representing a refunded demo order',
  },
  loading: {
    src: '/art/state-pending-hourglass.webp',
    alt: 'Sketchbook hourglass while verifying status',
  },
};

export const PaymentState: React.FC<PaymentStateProps> = ({
  state,
  title,
  description,
  primaryLabel,
  primaryTo,
  onPrimaryClick,
  primaryLoading = false,
  secondaryLabel,
  secondaryTo,
  onSecondaryClick,
  metaNote,
  extraContent,
}) => {
  const art = STATE_ART[state];

  return (
    <PaperSurface variant="raised" className={`payment-state payment-state--${state}`}>
      <BotanicalCorner className="payment-state__corner" flipX />
      <div className="payment-state__grid">
        <div className="payment-state__art-wrap">
          <img
            src={art.src}
            alt={art.alt}
            className={`payment-state__art ${
              state === 'confirmed' ? 'payment-state__art--bell' : ''
            }`}
          />
        </div>

        <div className="payment-state__copy">
          <h1 className="payment-state__title">{title}</h1>
          <div className="payment-state__swash" aria-hidden="true">
            <SaffronSwash variant="short" />
          </div>

          {description && <p className="payment-state__desc">{description}</p>}
          {metaNote && <p className="payment-state__meta">{metaNote}</p>}
          {extraContent && <div className="payment-state__extra">{extraContent}</div>}

          <div className="payment-state__actions">
            {primaryTo ? (
              <InkButton to={primaryTo} variant="primary" size="lg">
                {primaryLabel}
              </InkButton>
            ) : (
              <InkButton
                type="button"
                variant="primary"
                size="lg"
                loading={primaryLoading}
                onClick={onPrimaryClick}
              >
                {primaryLabel}
              </InkButton>
            )}

            {secondaryLabel && secondaryTo && (
              <InkButton to={secondaryTo} variant="outline" size="md">
                {secondaryLabel}
              </InkButton>
            )}
            {secondaryLabel && !secondaryTo && onSecondaryClick && (
              <InkButton
                type="button"
                variant="outline"
                size="md"
                onClick={onSecondaryClick}
              >
                {secondaryLabel}
              </InkButton>
            )}
          </div>
        </div>
      </div>
    </PaperSurface>
  );
};
