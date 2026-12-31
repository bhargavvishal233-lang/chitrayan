/**
 * Public non-secret storefront configuration.
 */
export const STORE_CONFIG = {
  brandName: 'Chitrayan',
  brandHindi: 'चित्रायन',
  supportEmail:
    (import.meta.env.VITE_SUPPORT_EMAIL as string | undefined) || 'support@chitrayan.example',
  supportUrl: (import.meta.env.VITE_SUPPORT_URL as string | undefined) || '',
  currency: 'INR',
  locale: 'en-IN',
} as const;
