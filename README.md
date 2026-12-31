# Chitrayan · चित्रायन — Illustrated Hindi e-Book Storefront & Backend

Responsive React + TypeScript storefront built in an ancient Indian illustrator's sketchbook aesthetic, backed by Supabase PostgreSQL + Auth + private Storage, Vercel Serverless Functions, and Razorpay Test Mode payments.

## Setup & Commands

```bash
npm install
npm run dev         # Start Vite dev server at http://localhost:5173
npx vercel dev      # Recommended: run Vite + /api Vercel serverless functions locally
npm run typecheck   # Run strict TypeScript check (src + api)
npm run test        # Run Vitest API, migration, auth, and storefront isolation tests
npm run build       # Typecheck and build production bundle without source maps
npm run preview     # Preview built site locally at http://localhost:4173
```

## Architecture Overview

- **Database & Auth (`supabase/migrations/`)**:
  - `202612310001_chitrayan_schema.sql`: Profiles (`reader` / `admin`), Catalogue (`books`), public free previews (`book_preview_pages`, pages 1–3), private protected pages (`book_protected_pages`, pages 4–10), server-managed `orders`, `payment_events`, `entitlements`, user-owned `wishlists`, `reading_progress`, `bookmarks`, private `rate_limits`, and transactional RPCs.
  - `202612310002_rls_and_grants.sql`: Enforces Row Level Security across every table bound strictly to `(select auth.uid())`, blocks client writes to `orders`/`entitlements`/`payment_events`, blocks role self-escalation, and creates private Storage bucket `book-assets`.
  - `202612310003_seed_catalogue_and_pages.sql`: Seeds catalogue books, preview pages 1–3, and protected story spreads 4–10.
  - Reversible down scripts live under `supabase/rollbacks/`.
- **Vercel Serverless API (`api/`)**:
  - `GET /api/health`
  - `POST /api/checkout/create-order`
  - `POST /api/checkout/verify`
  - `POST /api/checkout/cancel`
  - `POST /api/checkout/reconcile`
  - `POST /api/webhooks/razorpay` (verifies raw HTTP body bytes HMAC-SHA256)
  - `GET /api/reader/pages` (returns pages 1–10 and short-lived signed Storage URLs only for verified active entitlements)
  - `GET /api/admin/overview` (RBAC-protected admin diagnostics)
- **Google OAuth 2.0 via Supabase**:
  - Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local` (never commit real secrets).
  - Register `https://<project-ref>.supabase.co/auth/v1/callback` in Google Cloud Console Authorized Redirect URIs, and register `/auth/callback` site redirect URLs in Supabase Auth settings.
- **Razorpay Test Mode**:
  - Configure `RAZORPAY_KEY_ID` (`rzp_test_...`), `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` strictly in server-side Vercel environment variables. Checkout stays safely disabled (`503`) until configured.
- **Private Book Assets**:
  - Upload protected page illustrations and PDFs to the private `book-assets` bucket via `node scripts/seed-private-storage.mjs`.
