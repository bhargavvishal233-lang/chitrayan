import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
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
  const { getOrderById, checkPendingOrderStatus } = useStore();
  const [checking, setChecking] = useState(false);

  const order = getOrderById(id);

  usePageMeta({
    title: order ? `Order ${order.id} — Chitrayan` : 'Order status — Chitrayan',
    description: 'Order verification status for Chitrayan demo purchase.',
    noIndex: true,
  });

  if (!order) {
    return (
      <div className="state-page">
        <SiteHeader />
        <main id="main-content" className="app-main app-main--with-mobile-nav container-sketch state-page__main">
          <EmptyState
            variant="search"
            title="Order not found"
            description="We could not find that demo order reference in your current session."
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
    await checkPendingOrderStatus(order.id);
    setChecking(false);
  };

  return (
    <div className="state-page">
      <SiteHeader />

      <main id="main-content" className="app-main app-main--with-mobile-nav container-sketch state-page__main">
        {order.status === 'confirmed' && (
          <PaymentState
            state="confirmed"
            title="Payment successful"
            description={`Your demo copy of ${order.bookTitle} (${formatInrFromPaise(order.amountPaise)}) is ready in your library.`}
            metaNote={`Order ${order.id} · ${order.providerLabel}`}
            primaryLabel="Open My Books"
            primaryTo="/my-books"
            secondaryLabel="View order details"
            secondaryTo="/orders"
          />
        )}

        {order.status === 'pending' && (
          <PaymentState
            state="pending"
            title="Payment pending"
            description={`Order ${order.id} for ${order.bookTitle} is waiting for confirmation. No duplicate charge will be made.`}
            metaNote="Demo verification · Tap Check status to poll simulated status"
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
            description={`We could not complete demo checkout for ${order.bookTitle}. No money was charged and no access was granted.`}
            metaNote={`Order ${order.id}`}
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
            description="No charge was made and the story remains locked."
            metaNote={`Order ${order.id}`}
            primaryLabel="Return to checkout"
            primaryTo={`/checkout/${order.bookSlug}`}
            secondaryLabel="Back to book"
            secondaryTo={`/books/${order.bookSlug}`}
          />
        )}

        {order.status === 'refunded' && (
          <PaymentState
            state="refunded"
            title="Order refunded"
            description={`Demo order ${order.id} was refunded and reading access for ${order.bookTitle} has been revoked.`}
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
