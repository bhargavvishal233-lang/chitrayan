import React from 'react';
import './FilterChip.css';

interface FilterChipProps {
  label: string;
  active: boolean;
  onClick: () => void;
}

export const FilterChip: React.FC<FilterChipProps> = ({
  label,
  active,
  onClick,
}) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    className={`filter-chip ${active ? 'is-active' : ''}`}
  >
    {label}
  </button>
);
