import React from 'react';
import { InkButton } from './InkButton';
import { IconArrowLeft, IconArrowRight } from './SketchIcons';
import './PageControls.css';

interface PageControlsProps {
  currentPage: number;
  totalPages: number;
  onPrev: () => void;
  onNext: () => void;
  onSelectPage?: (page: number) => void;
  prevDisabled?: boolean;
  nextDisabled?: boolean;
  nextLabel?: string;
  showSlider?: boolean;
}

export const PageControls: React.FC<PageControlsProps> = ({
  currentPage,
  totalPages,
  onPrev,
  onNext,
  onSelectPage,
  prevDisabled = false,
  nextDisabled = false,
  nextLabel = 'Next',
  showSlider = true,
}) => {
  const pct =
    totalPages > 1 ? ((currentPage - 1) / (totalPages - 1)) * 100 : 100;

  return (
    <div className="page-controls" role="navigation" aria-label="Page navigation">
      <InkButton
        type="button"
        variant="outline"
        size="sm"
        onClick={onPrev}
        disabled={prevDisabled}
        iconLeft={<IconArrowLeft size={16} />}
      >
        Previous
      </InkButton>

      {showSlider && onSelectPage && (
        <div className="page-controls__slider-wrap">
          <label htmlFor="reader-page-slider" className="sr-only">
            Jump to page
          </label>
          <input
            id="reader-page-slider"
            type="range"
            min={1}
            max={totalPages}
            value={currentPage}
            onChange={(e) => onSelectPage(Number(e.target.value))}
            className="page-controls__slider"
            style={{
              background: `linear-gradient(90deg, var(--color-ochre) ${pct}%, var(--color-paper-raised) ${pct}%)`,
            }}
          />
        </div>
      )}

      <span className="page-controls__count" aria-live="polite">
        {currentPage} / {totalPages}
      </span>

      <InkButton
        type="button"
        variant="primary"
        size="sm"
        onClick={onNext}
        disabled={nextDisabled}
        iconRight={nextLabel === 'Finish' ? undefined : <IconArrowRight size={16} />}
      >
        {nextLabel}
      </InkButton>
    </div>
  );
};
