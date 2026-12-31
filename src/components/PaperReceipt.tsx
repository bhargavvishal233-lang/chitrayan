import React from 'react';
import type { BookItem } from '../data/books';
import { formatInrFromPaise } from '../utils/currency';
import { BookCover } from './BookCover';
import { InkButton } from './InkButton';
import { PaperSurface, Tape } from './PaperSurface';
import { BotanicalCorner, IconLock, SaffronSwash } from './SketchIcons';
import './PaperReceipt.css';

interface PaperReceiptProps {
  book: BookItem;
  isProcessing: boolean;
  onSimulatePayment: () => void;
  demoNotice?: string;
}

export const PaperReceipt: React.FC<PaperReceiptProps> = ({
  book,
  isProcessing,
  onSimulatePayment,
  demoNotice = 'Demo checkout · No money will be charged',
}) => {
  const totalFormatted =
    book.pricePaise !== null ? formatInrFromPaise(book.pricePaise) : 'Unavailable';

  return (
    <div className="paper-receipt-wrap">
      <Tape angle="flat" className="paper-receipt__tape-top" />
      <PaperSurface variant="raised" className="paper-receipt">
        <BotanicalCorner className="paper-receipt__corner-tr" flipX />
        <BotanicalCorner className="paper-receipt__corner-br" flipX flipY />

        <div className="paper-receipt__head">
          <h1 className="paper-receipt__title">Checkout</h1>
          <div className="paper-receipt__swash" aria-hidden="true">
            <SaffronSwash variant="short" />
          </div>
        </div>

        <div className="paper-receipt__item">
          <BookCover book={book} size="mini" />
          <div className="paper-receipt__item-info">
            <h2 className="paper-receipt__book-title">{book.title}</h2>
            <p className="paper-receipt__format">{book.checkoutFormatLabel}</p>
          </div>
        </div>

        <div className="paper-receipt__dots" aria-hidden="true" />

        <div className="paper-receipt__summary-head">Order summary</div>

        <div className="paper-receipt__line-item">
          <span>{book.title}</span>
          <span>{totalFormatted}</span>
        </div>

        <div className="paper-receipt__total-row">
          <span className="paper-receipt__total-label">Total</span>
          <span className="paper-receipt__total-amount">{totalFormatted}</span>
        </div>

        <div className="paper-receipt__cta">
          <InkButton
            type="button"
            variant="primary"
            size="lg"
            fullWidth
            loading={isProcessing}
            onClick={onSimulatePayment}
            iconLeft={<IconLock size={18} />}
          >
            {isProcessing
              ? 'Processing demo payment…'
              : `Simulate payment ${totalFormatted}`}
          </InkButton>
        </div>

        <div className="paper-receipt__security" role="note">
          <span className="paper-receipt__security-line" aria-hidden="true" />
          <span className="paper-receipt__security-text">
            <IconLock size={14} /> {demoNotice}
          </span>
          <span className="paper-receipt__security-line" aria-hidden="true" />
        </div>

        <p className="paper-receipt__delivery">
          Your eBook will appear in <strong>My Books</strong>.
        </p>
      </PaperSurface>
      <Tape angle="right" className="paper-receipt__tape-bottom" />
    </div>
  );
};
