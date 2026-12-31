# Chitrayan · चित्रायन — Illustrated Hindi e-Book Storefront & Firebase Backend

Responsive React + TypeScript storefront built in an ancient Indian illustrator's sketchbook aesthetic, powered by Firebase Authentication, Cloud Firestore, Vercel Serverless Functions, and Razorpay Test Mode.

## Setup & Commands

```bash
npm install
npm run dev            # Start Vite dev server at http://localhost:5173
npx vercel dev         # Recommended: run Vite + /api Vercel serverless functions locally
npm run typecheck      # Run strict TypeScript check (src + api)
npm run test           # Run Vitest unit, API, security, and two-account isolation tests
npm run test:rules     # Run Firestore Security Rules suite inside Firebase Emulator Suite (requires Java JRE 21+)
npm run seed:firestore # Seed catalogue, preview pages 1-3, and protected pages 4-10 into Firestore
npm run build          # Typecheck and build production bundle without source maps
npm run preview        # Preview built site locally at http://localhost:4173
```

## Architecture Overview (Spark Free Tier + Vercel Server-Side Delivery)

- **Firebase Authentication (`src/lib/firebaseClient.ts`, `src/pages/SignInPage.tsx`)**:
  - Google Sign-In (`signInWithPopup` + redirect fallback), Email/Password registration, email verification (`sendEmailVerification` / `applyActionCode`), forgot/reset password (`/auth/action` + `/auth/reset-password`), persistent sessions, token-revocation/expiry handling, and authenticated self-service account deletion (`POST /api/account/delete`).
- **Cloud Firestore Schema & Rules (`firestore.rules`, `firestore.indexes.json`)**:
  - Collections: `users/{uid}`, `books/{bookId}`, `books/{bookId}/previewPages/{pageId}`, `protectedBooks/{bookId}/pages/{pageId}`, `orders/{orderId}`, `paymentEvents/{eventId}`, `users/{uid}/entitlements/{bookId}`, `users/{uid}/wishlist/{bookId}`, `users/{uid}/readingProgress/{bookId}`, `users/{uid}/bookmarks/{bookmarkId}`, `auditLogs/{logId}`, `rateLimits/{key}`.
  - Strictly enforces Spark-plan safety with zero paid Firebase Storage or Cloud Functions billing required.
- **Vercel Serverless API (`api/`)**:
  - `GET /api/health`
  - `POST /api/auth/session` & `POST /api/account/delete`
  - `POST /api/checkout/create-order`, `POST /api/checkout/verify`, `POST /api/checkout/cancel`, `POST /api/checkout/reconcile`
  - `POST /api/webhooks/razorpay` (verifies raw HTTP body bytes HMAC-SHA256)
  - `GET /api/reader/pages` & `GET /api/reader/asset` (short-lived 60s HMAC-signed protected asset delivery from `server-assets/protected-books/`, keeping protected illustrations and chapters outside `public/` and `dist/`)
  - `GET /api/admin/overview`, `POST /api/admin/books`, `POST /api/admin/chapters`, `PATCH /api/admin/users`
