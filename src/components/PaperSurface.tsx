import React from 'react';
import { BotanicalCorner } from './SketchIcons';
import './PaperSurface.css';

interface PaperSurfaceProps {
  children: React.ReactNode;
  variant?: 'paper' | 'raised' | 'card' | 'taped';
  showCorners?: boolean;
  className?: string;
  style?: React.CSSProperties;
  as?: 'div' | 'section' | 'article' | 'aside';
}

export const PaperSurface: React.FC<PaperSurfaceProps> = ({
  children,
  variant = 'raised',
  showCorners = false,
  className = '',
  style,
  as: Tag = 'div',
}) => {
  return (
    <Tag className={`paper-surface paper-surface--${variant} ${className}`} style={style}>
      {showCorners && (
        <>
          <BotanicalCorner className="paper-surface__corner paper-surface__corner--tl" />
          <BotanicalCorner className="paper-surface__corner paper-surface__corner--br" flipX flipY />
        </>
      )}
      {children}
    </Tag>
  );
};

interface TornEdgeProps {
  className?: string;
  label?: string;
}

export const TornEdge: React.FC<TornEdgeProps> = ({ className = '', label }) => (
  <div className={`torn-edge ${className}`} aria-hidden="true" data-label={label}>
    <svg
      viewBox="0 0 1200 28"
      preserveAspectRatio="none"
      className="torn-edge__svg"
    >
      <path
        d="M0 10 L18 14 L34 8 L58 15 L84 9 L106 16 L132 10 L158 14 L182 8 L210 15 L240 11 L268 15 L292 8 L322 14 L348 10 L378 15 L406 8 L434 14 L462 11 L492 15 L520 8 L552 14 L580 9 L610 16 L638 10 L668 14 L696 8 L724 15 L754 10 L784 14 L812 9 L842 16 L870 10 L902 14 L932 8 L960 15 L990 10 L1020 14 L1048 9 L1080 15 L1110 10 L1140 15 L1170 9 L1200 13 L1200 28 L0 28 Z"
        fill="#FFF3E2"
      />
      <path
        d="M0 10 L18 14 L34 8 L58 15 L84 9 L106 16 L132 10 L158 14 L182 8 L210 15 L240 11 L268 15 L292 8 L322 14 L348 10 L378 15 L406 8 L434 14 L462 11 L492 15 L520 8 L552 14 L580 9 L610 16 L638 10 L668 14 L696 8 L724 15 L754 10 L784 14 L812 9 L842 16 L870 10 L902 14 L932 8 L960 15 L990 10 L1020 14 L1048 9 L1080 15 L1110 10 L1140 15 L1170 9 L1200 13"
        fill="none"
        stroke="rgba(185, 154, 118, 0.55)"
        strokeWidth="1.4"
      />
    </svg>
  </div>
);

interface TapeProps {
  className?: string;
  angle?: 'left' | 'right' | 'flat';
  style?: React.CSSProperties;
}

export const Tape: React.FC<TapeProps> = ({ className = '', angle = 'flat', style }) => (
  <span className={`sketch-tape sketch-tape--${angle} ${className}`} style={style} aria-hidden="true" />
);
