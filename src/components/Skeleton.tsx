import React from 'react';
import './Skeleton.css';

interface SkeletonProps {
  width?: string;
  height?: string;
  borderRadius?: string;
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({
  width = '100%',
  height = '20px',
  borderRadius = '10px',
  className = '',
}) => (
  <span
    aria-hidden="true"
    className={`sketch-skeleton ${className}`}
    style={{ width, height, borderRadius }}
  />
);
