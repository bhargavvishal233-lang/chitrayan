import React, { useState } from 'react';
import { IS_DEMO_MODE } from '../config/demo';
import { type DemoCheckoutOutcome, useStore } from '../state/storeContext';
import './DemoQaDock.css';

export const DemoQaDock: React.FC = () => {
  const [open, setOpen] = useState(false);
  const {
    isSignedIn,
    qaOutcome,
    keepPendingOnCheck,
    orders,
    setQaOutcome,
    setKeepPendingOnCheck,
    signInDemoReader,
    signOutDemoReader,
    refundOrder,
    seedSampleLibraryForQa,
    seedSampleWishlistForQa,
    resetAllDemoData,
  } = useStore();

  if (!IS_DEMO_MODE) return null;

  const latestConfirmedOrder = orders.find((o) => o.status === 'confirmed');

  return (
    <aside className="demo-qa-dock" aria-label="Demo QA controls">
      <button
        type="button"
        className="demo-qa-dock__toggle"
        aria-expanded={open}
        aria-label={`Demo QA controls (${qaOutcome})`}
        onClick={() => setOpen((prev) => !prev)}
      >
        DEMO QA
      </button>

      {open && (
        <div className="demo-qa-dock__panel">
          <div className="demo-qa-dock__header">
            <strong>Demo QA Controls</strong>
            <span className="demo-qa-dock__badge">Non-production</span>
          </div>

          <label className="demo-qa-dock__field">
            <span>Next checkout scenario</span>
            <select
              value={qaOutcome}
              onChange={(e) => setQaOutcome(e.target.value as DemoCheckoutOutcome)}
            >
              <option value="confirmed">Confirmed (Instant)</option>
              <option value="pending">Pending verification</option>
              <option value="failed">Failed payment</option>
              <option value="cancelled">Cancelled by reader</option>
              <option value="loading">Loading delay → Confirmed</option>
            </select>
          </label>

          <label className="demo-qa-dock__check">
            <input
              type="checkbox"
              checked={keepPendingOnCheck}
              onChange={(e) => setKeepPendingOnCheck(e.target.checked)}
            />
            <span>Keep pending on status check</span>
          </label>

          <div className="demo-qa-dock__buttons">
            <button
              type="button"
              onClick={() => (isSignedIn ? signOutDemoReader() : signInDemoReader())}
            >
              {isSignedIn ? 'Sign out demo reader' : 'Sign in demo reader'}
            </button>
            <button type="button" onClick={seedSampleLibraryForQa}>
              Seed library (3/10)
            </button>
            <button type="button" onClick={seedSampleWishlistForQa}>
              Seed wishlist
            </button>
            {latestConfirmedOrder && (
              <button
                type="button"
                onClick={() => refundOrder(latestConfirmedOrder.id)}
              >
                Refund {latestConfirmedOrder.id}
              </button>
            )}
            <button
              type="button"
              className="demo-qa-dock__reset"
              onClick={resetAllDemoData}
            >
              Reset all demo data
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
