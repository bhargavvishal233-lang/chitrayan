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
  onStartPayment: () => void;
  paymentEnabled: boolean;
  gatewayNotice?: string;
  couponInput?: string;
  onCouponInputChange?: (val: string) => void;
  onApplyCoupon?: () => void;
  onClearCoupon?: () => void;
  appliedCoupon?: {
    code: string;
    discountPaise: number;
    finalAmountPaise: number;
  } | null;
  couponError?: string | null;
  applyingCoupon?: boolean;
}

export const PaperReceipt: React.FC<PaperReceiptProps> = ({
  book,
  isProcessing,
  onStartPayment,
  paymentEnabled,
  gatewayNotice = 'Razorpay Test Mode · Server-verified checkout',
  couponInput = '',
  onCouponInputChange,
  onApplyCoupon,
  onClearCoupon,
  appliedCoupon = null,
  couponError = null,
  applyingCoupon = false,
}) => {
  const originalPaise = book.pricePaise;
  const effectivePaise =
    appliedCoupon && originalPaise !== null ? appliedCoupon.finalAmountPaise : originalPaise;
  const originalFormatted =
    originalPaise !== null ? formatInrFromPaise(originalPaise) : 'Unavailable';
  const totalFormatted =
    effectivePaise !== null ? formatInrFromPaise(effectivePaise) : 'Unavailable';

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
          <span>{originalFormatted}</span>
        </div>

        {onApplyCoupon && onCouponInputChange && (
          <div className="paper-receipt__coupon">
            {appliedCoupon ? (
              <div className="paper-receipt__coupon-applied">
                <span>
                  Coupon <strong>{appliedCoupon.code}</strong> (−
                  {formatInrFromPaise(appliedCoupon.discountPaise)})
                </span>
                <button
                  type="button"
                  className="paper-receipt__coupon-btn"
                  onClick={onClearCoupon}
                >
                  Remove
                </button>
              </div>
            ) : (
              <div className="paper-receipt__coupon-row">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => onCouponInputChange(e.target.value.toUpperCase())}
                  placeholder="Promo / coupon code"
                  aria-label="Coupon code"
                  className="paper-receipt__coupon-input"
                  disabled={!paymentEnabled || isProcessing || applyingCoupon}
                />
                <button
                  type="button"
                  className="paper-receipt__coupon-btn"
                  onClick={onApplyCoupon}
                  disabled={!paymentEnabled || !couponInput.trim() || isProcessing || applyingCoupon}
                >
                  {applyingCoupon ? 'Checking…' : 'Apply'}
                </button>
              </div>
            )}
            {couponError && (
              <p className="paper-receipt__coupon-error" role="alert">
                {couponError}
              </p>
            )}
          </div>
        )}

        <div className="paper-receipt__total-row">
          <span className="paper-receipt__total-label">Total</span>
          <span className="paper-receipt__total-amount">{totalFormatted}</span>
        </div>

        <div className="paper-receipt__cta">
          <InkButton
            type="button"
            variant={paymentEnabled ? 'primary' : 'disabled'}
            size="lg"
            fullWidth
            disabled={!paymentEnabled}
            loading={isProcessing}
            onClick={onStartPayment}
            iconLeft={<IconLock size={18} />}
          >
            {isProcessing
              ? 'Connecting to Razorpay…'
              : paymentEnabled
                ? `Pay securely ${totalFormatted}`
                : 'Payments paused (setup pending)'}
          </InkButton>
        </div>

        <div className="paper-receipt__security" role="note">
          <span className="paper-receipt__security-line" aria-hidden="true" />
          <span className="paper-receipt__security-text">
            <IconLock size={14} /> {gatewayNotice}
          </span>
          <span className="paper-receipt__security-line" aria-hidden="true" />
        </div>

        <p className="paper-receipt__delivery">
          Unlocked automatically after payment verification in <strong>My Books</strong>.
        </p>
      </PaperSurface>
      <Tape angle="right" className="paper-receipt__tape-bottom" />
    </div>
  );
};
