import React from 'react';
import { Link, Navigate } from 'react-router-dom';
import { formatInrFromPaise } from '../utils/currency';
import { type OrderRecord, useStore } from '../state/storeContext';
import { SiteHeader } from '../components/SiteHeader';
import { PaperSurface } from '../components/PaperSurface';
import { BookCover } from '../components/BookCover';
import { InkButton } from '../components/InkButton';
import { Accordion, type AccordionItem } from '../components/Accordion';
import { EmptyState } from '../components/EmptyState';
import { Footer } from '../components/Footer';
import {
  BotanicalCorner,
  IconBookSmall,
  IconCheckCircle,
  IconClose,
  IconCopy,
  SaffronSwash,
} from '../components/SketchIcons';
import { usePageMeta } from '../utils/usePageMeta';
import './OrdersPage.css';

function renderOrderBadge(status: OrderRecord['status']) {
  switch (status) {
    case 'confirmed':
      return (
        <span className="order-badge order-badge--confirmed">
          <IconCheckCircle size={16} />
          <span>Paid</span>
        </span>
      );
    case 'pending':
      return (
        <span className="order-badge order-badge--pending">
          <span aria-hidden="true">⏳</span>
          <span>Pending</span>
        </span>
      );
    case 'failed':
      return (
        <span className="order-badge order-badge--failed">
          <IconClose size={15} />
          <span>Failed</span>
        </span>
      );
    case 'refunded':
      return (
        <span className="order-badge order-badge--refunded">
          <span aria-hidden="true">↩</span>
          <span>Refunded</span>
        </span>
      );
    case 'disputed':
      return (
        <span className="order-badge order-badge--failed">
          <IconClose size={15} />
          <span>Disputed</span>
        </span>
      );
    default:
      return (
        <span className="order-badge order-badge--cancelled">
          <span>Cancelled</span>
        </span>
      );
  }
}

export const OrdersPage: React.FC = () => {
  const { authReady, isLoadingAccount, isSignedIn, orders, getBookBySlug, showToast } = useStore();

  usePageMeta({
    title: 'Orders & Help — Chitrayan · चित्रायन',
    description: 'View your Chitrayan order history, download guidance, and support policies.',
    noIndex: true,
  });

  if (!authReady || isLoadingAccount) {
    return (
      <div className="orders-page">
        <SiteHeader />
        <main id="main-content" className="app-main app-main--with-mobile-nav container-sketch orders-wrap">
          <EmptyState
            variant="bookshelf"
            title="Loading your orders…"
            description="Checking your account session and verified payment history."
          />
          <Footer />
        </main>
      </div>
    );
  }

  if (authReady && !isSignedIn) {
    return <Navigate to="/sign-in?returnTo=%2Forders" replace />;
  }

  const handleCopyOrderId = async (orderRef: string) => {
    try {
      await navigator.clipboard.writeText(orderRef);
      showToast(`Copied order reference ${orderRef}`);
    } catch {
      showToast(`Order reference: ${orderRef}`);
    }
  };

  const helpItems: AccordionItem[] = [
    {
      id: 'where-is-book',
      title: 'Where is my book?',
      content: (
        <p>
          Find your unlocked purchase in <Link to="/my-books">My Books</Link>. Select{' '}
          <strong>Start reading</strong> or <strong>Resume reading</strong> to open the
          story spread directly in your browser.
        </p>
      ),
    },
    {
      id: 'finding-downloads',
      title: 'Finding downloads',
      content: (
        <p>
          Protected PDF editions stay outside public client bundles and are delivered via
          signed short-lived server endpoints only when your signed-in account holds an
          active purchase entitlement.
        </p>
      ),
    },
    {
      id: 'pending-payments',
      title: 'Pending payments',
      content: (
        <p>
          If an order is marked <strong>Pending</strong>, select{' '}
          <strong>Check status</strong> rather than placing a second payment so you are
          never charged twice.
        </p>
      ),
    },
    {
      id: 'duplicate-charges',
      title: 'Duplicate purchases',
      content: (
        <p>
          Chitrayan prevents duplicate checkouts for books you already own or orders
          awaiting confirmation. If you need help reviewing a duplicate reference, reach
          out with your order ID only.
        </p>
      ),
    },
    {
      id: 'refunds',
      title: 'Refunds',
      content: (
        <p>
          When a refund or chargeback webhook is processed, the corresponding reading
          entitlement is revoked automatically. Details are available on the{' '}
          <Link to="/refunds">Refunds policy page</Link>.
        </p>
      ),
    },
    {
      id: 'privacy',
      title: 'Privacy',
      content: (
        <p>
          Orders, wishlists, bookmarks, and reading progress are stored privately per
          authenticated Firebase UID under strict Firestore Security Rules. Read more on
          the <Link to="/privacy">Privacy page</Link>.
        </p>
      ),
    },
    {
      id: 'terms',
      title: 'Terms of use',
      content: (
        <p>
          All Chitrayan artwork and Hindi stories are for personal reading. Review the
          terms on the <Link to="/terms">Terms page</Link>.
        </p>
      ),
    },
  ];

  const latestOrderId = orders[0]?.receipt || orders[0]?.id;

  return (
    <div className="orders-page">
      <SiteHeader />

      <main id="main-content" className="app-main app-main--with-mobile-nav">
        <div className="container-sketch orders-wrap">
          <div className="my-books-tabs">
            <span className="my-books-tabs__rule" aria-hidden="true" />
            <div className="my-books-tabs__group" role="tablist" aria-label="My Books sections">
              <Link to="/my-books" role="tab" aria-selected="false" className="my-books-tab">
                Library
              </Link>
              <Link
                to="/orders"
                role="tab"
                aria-selected="true"
                className="my-books-tab is-active"
              >
                Orders
              </Link>
            </div>
            <span className="my-books-tabs__rule" aria-hidden="true" />
          </div>

          <div className="orders-layout">
            <PaperSurface as="section" variant="raised" className="orders-panel">
              <BotanicalCorner className="orders-panel__corner-tl" />
              <div className="orders-panel__head">
                <h1 className="orders-panel__title">Orders</h1>
                <div className="orders-panel__swash" aria-hidden="true">
                  <SaffronSwash variant="short" />
                </div>
              </div>

              {orders.length > 0 ? (
                <div className="orders-list">
                  {orders.map((order) => {
                    const book = getBookBySlug(order.bookSlug);
                    const displayRef = order.receipt || order.id;
                    const dateLabel = new Date(order.createdAtIso).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    });

                    return (
                      <article key={order.id} className="order-card">
                        <BotanicalCorner className="order-card__corner" flipX />
                        {book && (
                          <div className="order-card__cover">
                            <BookCover book={book} size="mini" />
                          </div>
                        )}

                        <div className="order-card__details">
                          <h2 className="order-card__book">{order.bookTitle}</h2>
                          <div className="order-card__swash" aria-hidden="true">
                            <SaffronSwash variant="short" />
                          </div>

                          <div className="order-card__meta-row">
                            <strong className="order-card__price">
                              {formatInrFromPaise(order.amountPaise)}
                            </strong>
                            <span className="order-card__sep" aria-hidden="true" />
                            {renderOrderBadge(order.status)}
                          </div>

                          <div className="order-card__id-row">
                            <span>
                              Order {displayRef} · {dateLabel}
                            </span>
                            <button
                              type="button"
                              className="order-card__copy-btn"
                              onClick={() => handleCopyOrderId(displayRef)}
                              aria-label={`Copy order ID ${displayRef}`}
                            >
                              <IconCopy size={14} />
                              <span>Copy ID</span>
                            </button>
                          </div>

                          <div className="order-card__cta">
                            {order.status === 'confirmed' && (
                              <InkButton
                                to={`/read/${order.bookSlug}`}
                                variant="primary"
                                size="sm"
                                iconLeft={<IconBookSmall size={17} />}
                              >
                                Open book
                              </InkButton>
                            )}
                            {order.status === 'pending' && (
                              <InkButton
                                to={`/orders/${order.id}`}
                                variant="primary"
                                size="sm"
                              >
                                Check status
                              </InkButton>
                            )}
                            {order.status === 'failed' && (
                              <InkButton
                                to={`/checkout/${order.bookSlug}`}
                                variant="outline"
                                size="sm"
                              >
                                Try again
                              </InkButton>
                            )}
                            {(order.status === 'refunded' ||
                              order.status === 'disputed' ||
                              order.status === 'cancelled') && (
                              <InkButton
                                to={`/books/${order.bookSlug}`}
                                variant="outline"
                                size="sm"
                              >
                                View book
                              </InkButton>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <EmptyState
                  variant="bookshelf"
                  title="No orders yet"
                  description="Your order history for this account is empty. Explore stories to preview or unlock an edition."
                  actionLabel="Explore books"
                  actionTo="/explore"
                />
              )}
            </PaperSurface>

            <PaperSurface as="aside" variant="raised" className="help-panel">
              <BotanicalCorner className="help-panel__corner" flipX />
              <div className="help-panel__head">
                <h2 className="help-panel__title">Help &amp; policies</h2>
                <div className="help-panel__swash" aria-hidden="true">
                  <SaffronSwash variant="short" />
                </div>
              </div>

              <Accordion items={helpItems} defaultOpenId="where-is-book" />

              <div className="help-panel__contact">
                <Link
                  to={
                    latestOrderId
                      ? `/contact?orderId=${encodeURIComponent(latestOrderId)}`
                      : '/contact'
                  }
                  className="help-panel__contact-link"
                >
                  <span>Contact support</span>
                  <SaffronSwash variant="underline" className="help-panel__contact-swash" />
                </Link>
              </div>
            </PaperSurface>
          </div>
        </div>

        <Footer showHorizon horizonVariant="river" />
      </main>
    </div>
  );
};
