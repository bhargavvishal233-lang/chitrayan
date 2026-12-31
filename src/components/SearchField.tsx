import React from 'react';
import { IconClose, IconSearch } from './SketchIcons';
import './SearchField.css';

interface SearchFieldProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  label?: string;
}

export const SearchField: React.FC<SearchFieldProps> = ({
  value,
  onChange,
  placeholder = 'Search books',
  label = 'Search books',
}) => {
  return (
    <div className="search-field">
      <label htmlFor="explore-search-input" className="sr-only">
        {label}
      </label>
      <span className="search-field__icon" aria-hidden="true">
        <IconSearch size={20} />
      </span>
      <input
        id="explore-search-input"
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="search-field__input"
        autoComplete="off"
      />
      {value && (
        <button
          type="button"
          className="search-field__clear"
          onClick={() => onChange('')}
          aria-label="Clear search"
        >
          <IconClose size={18} />
        </button>
      )}
    </div>
  );
};
