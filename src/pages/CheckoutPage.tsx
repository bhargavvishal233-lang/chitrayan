import React, { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { previewCouponCode, trackStoreAnalytics } from '../lib/adminApi';
import { useStore } from '../state/storeContext';
import { SiteHeader } from '../components/SiteHeader';
import { PaperReceipt } from '../components/PaperReceipt';
import { EmptyState } from '../components/EmptyState';
import { Footer } from '../components/Footer';
import { usePageMeta } from '../utils/usePageMeta';
import './CheckoutPage.css';

interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayCheckoutInstance {
  open: () => void;
  on: (event: string, handler: () => void) => void;
}

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayCheckoutInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

function loadRazorpayCheckoutScript(): Promise<RazorpayConstructor> {
  if (window.Razorpay) {
    return Promise.resolve(window.Razorpay);
  }
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
    );
    if (existing) {
      existing.addEventListener('load', () => {
        if (window.Razorpay) resolve(window.Razorpay);
        else reject(new Error('Razorpay Checkout SDK unavailable after load.'));
      });
      existing.addEventListener('error', () => reject(new Error('Failed loading Razorpay SDK.')));
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => {
      if (window.Razorpay) resolve(window.Razorpay);
      else reject(new Error('Razorpay Checkout SDK failed to initialize.'));
    };
    script.onerror = () => reject(new Error('Unable to load Razorpay Checkout script.'));
    document.head.appendChild(script);
  });
}

export const CheckoutPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    authReady,
    isSignedIn,
    readerName,
    readerEmail,
    firebaseConfigured,
    backendHealth,
    freeLaunchMode,
    getBookBySlug,
    isBookOwned,
    isBookFreeToRead,
    canReadBookNow,
    getActivePendingOrderForBook,
    isProcessingCheckout,
    startCheckoutOrder,
    verifyCheckoutPayment,
    cancelCheckoutOrder,
    reconcileCheckoutOrder,
    withAdminAuth,
    showToast,
  } = useStore();

  const book = getBookBySlug(slug);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [launchingModal, setLaunchingModal] = useState(false);
  const [submittedOrderId, setSubmittedOrderId] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountPaise: number;
    finalAmountPaise: number;
  } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  usePageMeta({
    title: book ? `Checkout · ${book.title} — Chitrayan` : 'Checkout — Chitrayan',
    description: 'Secure Razorpay checkout for Chitrayan illustrated digital storybooks.',
    noIndex: true,
  });

  const activePending = book ? getActivePendingOrderForBook(book.slug) : undefined;
  const alreadyOwned = book ? isBookOwned(book.slug) : false;
  const freeMode = freeLaunchMode || (book ? isBookFreeToRead(book) : false);

  useEffect(() => {
    if (book && book.availability === 'available' && backendHealth.ok && !freeMode) {
      trackStoreAnalytics('checkout_start', book.slug);
    }
    if (book && book.availability === 'available' && isSignedIn && alreadyOwned && !freeMode) {
      showToast('You already own this eBook. Opening your library.');
    }
  }, [book, backendHealth.ok, freeMode, isSignedIn, alreadyOwned, showToast]);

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

  if (!authReady) {
    return (
      <div className="checkout-page">
        <SiteHeader mode="checkout" backTo={`/books/${book.slug}`} backLabel="Back to book" />
        <main id="main-content" className="app-main container-sketch">
          <EmptyState
            variant="bookshelf"
            title="Preparing checkout…"
            description="Checking your account session and ownership status."
          />
          <Footer />
        </main>
      </div>
    );
  }

  if (freeMode) {
    const canReadNow = canReadBookNow(book);
    return (
      <div className="checkout-page">
        <SiteHeader mode="checkout" backTo={`/books/${book.slug}`} backLabel="Back to book" />
        <main id="main-content" className="app-main container-sketch">
          <EmptyState
            variant="bookshelf"
            title="This story is free to read"
            description={
              canReadNow
                ? `"${book.title}" is available free right now. No payment is required.`
                : `"${book.title}" is free to read during our launch window. Sign in free to continue past the sample pages.`
            }
            actionLabel={canReadNow ? 'Start Reading' : 'Sign in to Continue'}
            actionTo={
              canReadNow
                ? `/read/${book.slug}?page=1`
                : `/sign-in?returnTo=${encodeURIComponent(`/read/${book.slug}`)}`
            }
          />
          <Footer />
        </main>
      </div>
    );
  }

  if (!isSignedIn) {
    const returnTo = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/sign-in?returnTo=${returnTo}`} replace />;
  }

  if (alreadyOwned && !submittedOrderId && !isProcessingCheckout && !launchingModal) {
    return <Navigate to="/my-books" replace />;
  }

  if (activePending && !launchingModal && !submittedOrderId) {
    return <Navigate to={`/orders/${activePending.id}`} replace />;
  }

  const paymentConfigured =
    firebaseConfigured && backendHealth.firebaseConfigured && backendHealth.razorpayConfigured;

  const gatewayNotice = !firebaseConfigured || !backendHealth.firebaseConfigured
    ? 'Firebase backend configuration is pending. Checkout is disabled and no ownership can be granted.'
    : !backendHealth.razorpayConfigured
      ? 'Razorpay Test Mode credentials are not configured yet. Payments are disabled and no ownership is granted.'
      : 'Razorpay Test Mode · Server-verified checkout';

  const handleApplyCoupon = async () => {
    const trimmed = couponInput.trim().toUpperCase();
    if (!trimmed) return;
    setCouponError(null);
    setApplyingCoupon(true);
    const res = await withAdminAuth((token) => previewCouponCode(token, book.slug, trimmed));
    setApplyingCoupon(false);
    if (!res.ok) {
      setAppliedCoupon(null);
      setCouponError(res.message);
      return;
    }
    setAppliedCoupon({
      code: res.evaluation.code,
      discountPaise: res.evaluation.discountPaise,
      finalAmountPaise: res.evaluation.finalAmountPaise,
    });
  };

  const handleStartPayment = async () => {
    setStatusBanner(null);
    setLaunchingModal(true);

    const created = await startCheckoutOrder(book.slug, appliedCoupon?.code);
    if (!created.ok) {
      setLaunchingModal(false);
      setStatusBanner(created.message);
      return;
    }

    try {
      const RazorpaySdk = await loadRazorpayCheckoutScript();
      const instance = new RazorpaySdk({
        key: created.keyId,
        amount: created.order.amountPaise,
        currency: created.order.currency,
        name: 'Chitrayan · चित्रायन',
        description: created.order.bookTitle,
        order_id: created.order.providerOrderId,
        prefill: {
          name: readerName,
          email: readerEmail ?? undefined,
        },
        theme: {
          color: '#91401B',
        },
        handler: async (resp: RazorpaySuccessResponse) => {
          setSubmittedOrderId(created.order.id);
          const verified = await verifyCheckoutPayment({
            orderId: created.order.id,
            razorpay_order_id: resp.razorpay_order_id,
            razorpay_payment_id: resp.razorpay_payment_id,
            razorpay_signature: resp.razorpay_signature,
          });
          setLaunchingModal(false);
          if (!verified.ok) {
            setStatusBanner(verified.message);
            navigate(`/orders/${created.order.id}`);
            return;
          }
          navigate(`/orders/${created.order.id}`);
        },
        modal: {
          ondismiss: async () => {
            setLaunchingModal(false);
            await cancelCheckoutOrder(created.order.id, 'Checkout modal closed before payment');
            setStatusBanner('Checkout cancelled — no money was charged and no access was granted.');
          },
        },
      });

      instance.on('payment.failed', async () => {
        setLaunchingModal(false);
        await reconcileCheckoutOrder(created.order.id);
        navigate(`/orders/${created.order.id}`);
      });

      instance.open();
    } catch (err) {
      setLaunchingModal(false);
      setStatusBanner(
        err instanceof Error
          ? err.message
          : 'Unable to open Razorpay Checkout in this browser.',
      );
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
              src={book.heroImage || '/art/scene-flight.webp'}
              alt="Hanuman soaring across the ocean toward the golden spires of Lanka"
              className="checkout-art-col__img"
            />
          </div>

          <div className="checkout-receipt-col">
            {statusBanner && (
              <div className="checkout-cancelled-note" role="status">
                {statusBanner}
              </div>
            )}
            <PaperReceipt
              book={book}
              isProcessing={isProcessingCheckout || launchingModal}
              paymentEnabled={paymentConfigured}
              onStartPayment={handleStartPayment}
              gatewayNotice={gatewayNotice}
              couponInput={couponInput}
              onCouponInputChange={(val) => {
                setCouponInput(val);
                setCouponError(null);
              }}
              onApplyCoupon={handleApplyCoupon}
              onClearCoupon={() => {
                setAppliedCoupon(null);
                setCouponInput('');
                setCouponError(null);
              }}
              appliedCoupon={appliedCoupon}
              couponError={couponError}
              applyingCoupon={applyingCoupon}
            />
          </div>
        </section>
      </main>
    </div>
  );
};
