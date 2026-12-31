export const AUTH_CALLBACK_PATH = '/auth/callback';
export const RESET_PASSWORD_PATH = '/auth/reset-password';

/**
 * Sanitizes redirect paths so post-authentication redirects remain strictly same-origin
 * relative paths and never open-redirect to third-party origins or protocol-relative URLs.
 */
export function sanitizeReturnTo(raw: string | null | undefined, fallback = '/my-books'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  if (/^\/[\s]*http/i.test(trimmed)) return fallback;
  if (trimmed.startsWith(AUTH_CALLBACK_PATH)) return fallback;
  return trimmed;
}

export function buildOAuthCallbackUrl(returnTo?: string): string {
  if (typeof window === 'undefined') return '';
  const safeNext = sanitizeReturnTo(returnTo, '/my-books');
  const url = new URL(AUTH_CALLBACK_PATH, window.location.origin);
  url.searchParams.set('next', safeNext);
  return url.toString();
}

export function buildPasswordResetRedirectUrl(): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(AUTH_CALLBACK_PATH, window.location.origin);
  url.searchParams.set('next', RESET_PASSWORD_PATH);
  return url.toString();
}
