import React, { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { getBookBySlug } from '../data/books';
import { IS_DEMO_MODE } from '../config/demo';
import { useStore } from '../state/storeContext';
import { SiteHeader } from '../components/SiteHeader';
import { PaperReceipt } from '../components/PaperReceipt';
import { EmptyState } from '../components/EmptyState';
import { Footer } from '../components/Footer';
import { usePageMeta } from '../utils/usePageMeta';
import './CheckoutPage.css';

export const CheckoutPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const book = getBookBySlug(slug);
  const {
    isSignedIn,
    isBookOwned,
    getActivePendingOrderForBook,
    isProcessingCheckout,
    simulateCheckout,
    showToast,
  } = useStore();
  const [cancelledBanner, setCancelledBanner] = useState(false);
  const [submittedOrderId, setSubmittedOrderId] = useState<string | null>(null);

  usePageMeta({
    title: book ? `Checkout · ${book.title} — Chitrayan` : 'Checkout — Chitrayan',
    description: 'Demo checkout for Chitrayan digital Hindi storybooks.',
    noIndex: true,
  });

  const activePending = book ? getActivePendingOrderForBook(book.slug) : undefined;
  const alreadyOwned = book ? isBookOwned(book.slug) : false;

  useEffect(() => {
    if (book && book.availability === 'available' && isSignedIn && alreadyOwned) {
      showToast('You already own this eBook. Opening your library.');
    }
  }, [book, isSignedIn, alreadyOwned, showToast]);

  // Unknown book
  if (!book) {
    return (
      <div className="checkout-page">
        <SiteHeader mode="checkout" backTo="/explore" backLabel="Explore books" />
        <main id="main-content" className="app-main container-sketch">
          <EmptyState
            variant="search"
            title="Book not found"
            description="We could not locate that eBook for checkout."
            actionLabel="Explore books"
            actionTo="/explore"
          />
          <Footer />
        </main>
      </div>
    );
  }

  // Recheck availability even on direct checkout URL
  if (book.availability !== 'available' || book.pricePaise === null) {
    return (
      <div className="checkout-page">
        <SiteHeader
          mode="checkout"
          backTo={`/books/${book.slug}`}
          backLabel="Back to book"
        />
        <main id="main-content" className="app-main container-sketch">
          <EmptyState
            variant="bookshelf"
            title="Not available yet"
            description={`"${book.title}" is a forthcoming title. Checkout is not available yet.`}
            actionLabel="Back to book"
            actionTo={`/books/${book.slug}`}
          />
          <Footer />
        </main>
      </div>
    );
  }

  // Production build guard when backend checkout isn't wired (Stage 6)
  if (!IS_DEMO_MODE) {
    return (
      <div className="checkout-page">
        <SiteHeader
          mode="checkout"
          backTo={`/books/${book.slug}`}
          backLabel="Back to book"
        />
        <main id="main-content" className="app-main container-sketch">
          <EmptyState
            variant="bookshelf"
            title="Checkout offline"
            description="Live payment gateway integration is reserved for production Stage 6."
            actionLabel="Back to book"
            actionTo={`/books/${book.slug}`}
          />
          <Footer />
        </main>
      </div>
    );
  }

  // Guest must sign in first, then return to this exact book checkout
  if (!isSignedIn) {
    const returnTo = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/sign-in?returnTo=${returnTo}`} replace />;
  }

  // Already owned opens library instead of charging again (unless we just completed checkout here)
  if (alreadyOwned && !submittedOrderId && !isProcessingCheckout) {
    return <Navigate to="/my-books" replace />;
  }

  // Pending order opens status instead of second charge
  if (activePending) {
    return <Navigate to={`/orders/${activePending.id}`} replace />;
  }

  const handleSimulatePayment = async () => {
    setCancelledBanner(false);
    const result = await simulateCheckout(book.slug);
    if (result.status === 'cancelled') {
      setCancelledBanner(true);
      return;
    }
    if (result.orderId) {
      setSubmittedOrderId(result.orderId);
      navigate(`/orders/${result.orderId}`);
    }
  };

  return (
    <div className="checkout-page">
      <SiteHeader
        mode="checkout"
        backTo={`/books/${book.slug}`}
        backLabel="Back to book"
      />

      <main id="main-content" className="app-main">
        <section className="container-sketch checkout-grid">
          <div className="checkout-art-col">
            <img
              src="/art/checkout-hanuman-lanka.webp"
              alt="Hanuman leaping over turquoise ocean waves toward the golden spires of Lanka"
              className="checkout-art-col__img"
            />
          </div>

          <div className="checkout-receipt-col">
            {cancelledBanner && (
              <div className="checkout-cancelled-note" role="status">
                Checkout cancelled — no money was charged and no order was placed.
              </div>
            )}
            <PaperReceipt
              book={book}
              isProcessing={isProcessingCheckout}
              onSimulatePayment={handleSimulatePayment}
            />
          </div>
        </section>
      </main>
    </div>
  );
};
