import React from 'react';
import { Link } from 'react-router-dom';
import './Logo.css';

interface LogoProps {
  compact?: boolean;
  to?: string;
  animateOnce?: boolean;
}

export function BookMarkArt({
  className = '',
  idSuffix = 'book',
  animateOnce = true,
}: {
  className?: string;
  idSuffix?: string;
  animateOnce?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 72 48"
      fill="none"
      className={`chitrayan-logo__mark ${animateOnce ? 'chitrayan-logo__mark--animate' : ''} ${className}`}
      aria-hidden="true"
      data-art-id={idSuffix}
    >
      {/* Sunburst strokes fanning from open book */}
      <path
        className="chitrayan-logo__rays"
        d="M36 14V4M29 15L23 6.5M43 15L49 6.5M23 17.5L14 11.5M49 17.5L58 11.5"
        stroke="#69503C"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Open book pages & cover */}
      <path
        className="chitrayan-logo__stroke"
        d="M36 20.5C29.5 16.5 19.5 15.8 11 18.8V37.5C19.5 34.4 29.5 35.1 36 39.2C42.5 35.1 52.5 34.4 61 37.5V18.8C52.5 15.8 42.5 16.5 36 20.5Z"
        fill="#FFF8ED"
        stroke="#49240F"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M36 20.5V39.2M10 38.8L36 42.5L62 38.8M11 21.5L7 22.8V39.6L36 43.2L65 39.6V22.8L61 21.5"
        stroke="#49240F"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export const Logo: React.FC<LogoProps> = ({
  compact = false,
  to = '/',
  animateOnce = true,
}) => {
  return (
    <Link
      to={to}
      className={`chitrayan-logo ${compact ? 'chitrayan-logo--compact' : ''}`}
      aria-label="Chitrayan home"
    >
      <BookMarkArt animateOnce={animateOnce} />
      <span className="chitrayan-logo__wordmark">Chitrayan</span>
    </Link>
  );
};
