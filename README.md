# Chitrayan · चित्रायन — Illustrated Hindi e-Book Storefront (Frontend Stage 1–5)

Responsive React + TypeScript storefront built in an ancient Indian illustrator's sketchbook aesthetic, matching the 14 approved design boards in `reference/`.

## Setup & Commands

```bash
npm install
npm run dev         # Start local dev server at http://127.0.0.1:5173
npm run typecheck   # Run strict TypeScript typecheck
npm run test        # Run Vitest unit & storefront journey tests
npm run build       # Build local review bundle (with demo state & QA controls)
npm run build:prod  # Build production bundle (VITE_DEMO_MODE=false strips QA dock & demo locked pages)
npm run preview     # Preview built site locally at http://127.0.0.1:4173
```

## Notes on Demo Scope & Google OAuth 2.0

- **Google OAuth 2.0 Sign-In**: Set `VITE_GOOGLE_CLIENT_ID` in `.env.local` (see `.env.example`). In Google Cloud Console, add `https://chitrayan-tau.vercel.app`, `http://localhost:4173`, and `http://localhost:5173` under **Authorized JavaScript origins**, and `/auth/callback` (e.g. `https://chitrayan-tau.vercel.app/auth/callback`, `http://localhost:4173/auth/callback`) under **Authorized redirect URIs**. Without a configured Client ID, Demo Reader sign-in works locally as fallback.
- **No live payments**: Demo checkout simulates order creation (`confirmed`, `pending`, `failed`, `cancelled`, `loading`, `refunded`) locally in `localStorage`.
- **Protected assets stay outside client bundles**: Source boards remain in `reference/` (unserved) and no full purchased PDF files are bundled in `public/` or `src/`.
- **Assets inventory**: See `ASSETS.md`.
