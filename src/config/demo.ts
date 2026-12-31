/**
 * Build-time switch controlling Stage 1–5 local demo capabilities.
 * When `VITE_DEMO_MODE === 'false'` (production build), all demo QA controls,
 * simulated payment triggers, and demo fixture readers are excluded.
 */
export const IS_DEMO_MODE: boolean = import.meta.env.VITE_DEMO_MODE !== 'false';

export const STORE_CONFIG = {
  brandName: 'Chitrayan',
  brandHindi: 'चित्रायन',
  supportEmail: import.meta.env.VITE_SUPPORT_EMAIL || 'support@chitrayan.example',
  supportUrl: import.meta.env.VITE_SUPPORT_URL || '',
  currency: 'INR',
  locale: 'en-IN',
} as const;
