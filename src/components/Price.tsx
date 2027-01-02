import React from 'react';
import { formatInrFromPaise } from '../utils/currency';
import './Price.css';

interface PriceProps {
  pricePaise: number | null;
  availability: 'available' | 'coming_soon';
  size?: 'pill' | 'inline' | 'large';
  freeToRead?: boolean;
}

export const Price: React.FC<PriceProps> = ({
  pricePaise,
  availability,
  size = 'pill',
  freeToRead = false,
}) => {
  if (availability !== 'available') {
    return (
      <span className={`price-badge price-badge--coming price-badge--${size}`}>
        Coming soon
      </span>
    );
  }

  if (freeToRead) {
    return (
      <span
        className={`price-badge price-badge--free price-badge--${size}`}
        aria-label="Free to read"
      >
        <svg
          viewBox="0 0 18 18"
          width="13"
          height="13"
          aria-hidden="true"
          className="price-badge__mark"
        >
          <path
            d="M9 2c2.2 3.2 3.4 5.4 3.4 7.7 0 2.5-1.5 4.4-3.4 5.3-1.9-.9-3.4-2.8-3.4-5.3C5.6 7.4 6.8 5.2 9 2z"
            fill="currentColor"
            fillOpacity="0.2"
            stroke="currentColor"
            strokeWidth="1.25"
          />
        </svg>
        FREE TO READ
      </span>
    );
  }

  if (pricePaise === null) {
    return (
      <span className={`price-badge price-badge--coming price-badge--${size}`}>
        Coming soon
      </span>
    );
  }

  return (
    <span className={`price-badge price-badge--available price-badge--${size}`}>
      {formatInrFromPaise(pricePaise)}
    </span>
  );
};
