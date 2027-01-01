import React, { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { StoreProvider } from './state/storeContext';
import { MobileNav } from './components/MobileNav';
import { Toast } from './components/Toast';
import { HomePage } from './pages/HomePage';
import { ExplorePage } from './pages/ExplorePage';
import { BookDetailPage } from './pages/BookDetailPage';
import { FreePreviewPage } from './pages/FreePreviewPage';
import { WishlistPage } from './pages/WishlistPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { SignInPage } from './pages/SignInPage';
import { OrderStatusPage } from './pages/OrderStatusPage';
import { MyBooksPage } from './pages/MyBooksPage';
import { ReaderPage } from './pages/ReaderPage';
import { OrdersPage } from './pages/OrdersPage';
import {
  ContactPage,
  HelpPage,
  PrivacyPage,
  RefundsPage,
  TermsPage,
} from './pages/PolicySupportPages';
import { NotFoundPage } from './pages/NotFoundPage';

const AdminRoutes = React.lazy(() => import('./components/admin/AdminRoutes'));

const ScrollManager: React.FC = () => {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);

  return null;
};

export const AppRoutes: React.FC = () => {
  const { pathname } = useLocation();
  const hideBottomNav =
    pathname.startsWith('/read/') ||
    pathname.startsWith('/checkout/') ||
    pathname.startsWith('/admin');

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <ScrollManager />

      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/explore" element={<ExplorePage />} />
        <Route path="/books/:slug" element={<BookDetailPage />} />
        <Route path="/books/:slug/preview" element={<FreePreviewPage />} />
        <Route path="/wishlist" element={<WishlistPage />} />
        <Route path="/checkout/:slug" element={<CheckoutPage />} />
        <Route path="/sign-in" element={<SignInPage />} />
        <Route path="/auth/callback" element={<SignInPage />} />
        <Route path="/auth/action" element={<SignInPage />} />
        <Route path="/auth/reset-password" element={<SignInPage />} />
        <Route path="/orders" element={<OrdersPage />} />
        <Route path="/orders/:id" element={<OrderStatusPage />} />
        <Route path="/my-books" element={<MyBooksPage />} />
        <Route path="/read/:slug" element={<ReaderPage />} />
        <Route
          path="/admin/*"
          element={
            <React.Suspense
              fallback={
                <div
                  className="container-sketch"
                  style={{
                    padding: '48px 16px',
                    fontFamily: 'Lora, Georgia, serif',
                    color: '#321B10',
                  }}
                >
                  Opening Chitrayan studio…
                </div>
              }
            >
              <AdminRoutes />
            </React.Suspense>
          }
        />
        <Route path="/help" element={<HelpPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/refunds" element={<RefundsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>

      {!hideBottomNav && <MobileNav />}
      <Toast />
    </>
  );
};

export const App: React.FC = () => {
  return (
    <StoreProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </StoreProvider>
  );
};

export default App;
