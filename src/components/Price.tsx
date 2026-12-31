import React from 'react';
import { formatInrFromPaise } from '../utils/currency';
import './Price.css';

interface PriceProps {
  pricePaise: number | null;
  availability: 'available' | 'coming_soon';
  size?: 'pill' | 'inline' | 'large';
}

export const Price: React.FC<PriceProps> = ({
  pricePaise,
  availability,
  size = 'pill',
}) => {
  if (availability !== 'available' || pricePaise === null) {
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
