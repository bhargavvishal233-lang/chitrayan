import React, { useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { formatInrFromPaise } from '../utils/currency';
import { useStore } from '../state/storeContext';
import { SiteHeader } from '../components/SiteHeader';
import { PaymentState } from '../components/PaymentState';
import { EmptyState } from '../components/EmptyState';
import { Footer } from '../components/Footer';
import { usePageMeta } from '../utils/usePageMeta';
import './StatePages.css';

export const OrderStatusPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { authReady, isSignedIn, getOrderById, reconcileCheckoutOrder } = useStore();
  const [checking, setChecking] = useState(false);

  const order = getOrderById(id);

  usePageMeta({
    title: order ? `Order ${order.receipt || order.id} — Chitrayan` : 'Order status — Chitrayan',
    description: 'Server-verified order and payment confirmation status.',
    noIndex: true,
  });

  if (authReady && !isSignedIn) {
    return <Navigate to={`/sign-in?returnTo=${encodeURIComponent(`/orders/${id ?? ''}`)}`} replace />;
  }

  if (!authReady) {
    return (
      <div className="state-page">
        <SiteHeader />
        <main id="main-content" className="app-main app-main--with-mobile-nav container-sketch state-page__main">
          <PaymentState
            state="loading"
            title="Loading order…"
            description="Checking your verified order record."
            primaryLabel="View orders"
            primaryTo="/orders"
          />
        </main>
        <Footer />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="state-page">
        <SiteHeader />
        <main id="main-content" className="app-main app-main--with-mobile-nav container-sketch state-page__main">
          <EmptyState
            variant="search"
            title="Order not found"
            description="We could not locate that order under your signed-in account."
            actionLabel="View orders"
            actionTo="/orders"
          />
        </main>
        <Footer />
      </div>
    );
  }

  const handleCheckStatus = async () => {
    setChecking(true);
    await reconcileCheckoutOrder(order.id);
    setChecking(false);
  };

  const displayRef = order.receipt || order.id;

  return (
    <div className="state-page">
      <SiteHeader />

      <main id="main-content" className="app-main app-main--with-mobile-nav container-sketch state-page__main">
        {order.status === 'confirmed' && (
          <PaymentState
            state="confirmed"
            title="Payment successful"
            description={`Your verified copy of ${order.bookTitle} (${formatInrFromPaise(order.amountPaise)}) is unlocked in your library.`}
            metaNote={`Order ${displayRef} · Razorpay`}
            primaryLabel="Start reading"
            primaryTo={`/read/${order.bookSlug}?page=1`}
            secondaryLabel="Open My Books"
            secondaryTo="/my-books"
          />
        )}

        {order.status === 'pending' && (
          <PaymentState
            state="pending"
            title="Payment pending"
            description={`Order ${displayRef} for ${order.bookTitle} is awaiting gateway confirmation. No duplicate order will be created.`}
            metaNote="Select Check status to reconcile directly with Razorpay"
            primaryLabel="Check status"
            onPrimaryClick={handleCheckStatus}
            primaryLoading={checking}
            secondaryLabel="View orders"
            secondaryTo="/orders"
          />
        )}

        {order.status === 'failed' && (
          <PaymentState
            state="failed"
            title="Payment failed"
            description={
              order.failureReason
                ? `Checkout failed for ${order.bookTitle}: ${order.failureReason}. No access was granted.`
                : `We could not confirm payment for ${order.bookTitle}. No money was charged and no access was granted.`
            }
            metaNote={`Order ${displayRef}`}
            primaryLabel="Try again"
            primaryTo={`/checkout/${order.bookSlug}`}
            secondaryLabel="Back to book"
            secondaryTo={`/books/${order.bookSlug}`}
          />
        )}

        {order.status === 'cancelled' && (
          <PaymentState
            state="cancelled"
            title="Payment cancelled"
            description="Checkout was cancelled before payment completed, so the story remains locked."
            metaNote={`Order ${displayRef}`}
            primaryLabel="Return to checkout"
            primaryTo={`/checkout/${order.bookSlug}`}
            secondaryLabel="Back to book"
            secondaryTo={`/books/${order.bookSlug}`}
          />
        )}

        {(order.status === 'refunded' || order.status === 'disputed') && (
          <PaymentState
            state="refunded"
            title={order.status === 'refunded' ? 'Order refunded' : 'Payment disputed'}
            description={`Order ${displayRef} was marked ${order.status} and reading entitlement for ${order.bookTitle} has been revoked.`}
            primaryLabel="Explore stories"
            primaryTo="/explore"
            secondaryLabel="View orders"
            secondaryTo="/orders"
          />
        )}
      </main>

      <Footer />
    </div>
  );
};
