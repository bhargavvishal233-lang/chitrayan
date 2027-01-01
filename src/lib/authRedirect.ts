export const AUTH_CALLBACK_PATH = '/auth/callback';
export const AUTH_ACTION_PATH = '/auth/action';
export const RESET_PASSWORD_PATH = '/auth/reset-password';

/**
 * Sanitizes redirect paths so post-authentication redirects stay strictly on
 * same-origin relative routes and prevent open redirects.
 */
export function sanitizeReturnTo(raw: string | null | undefined, fallback = '/my-books'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  if (/^\/[\s]*http/i.test(trimmed)) return fallback;
  if (trimmed.startsWith(AUTH_CALLBACK_PATH) || trimmed.startsWith(AUTH_ACTION_PATH)) {
    return fallback;
  }
  return trimmed;
}

export function buildActionContinueUrl(path: string): string {
  if (typeof window === 'undefined') return '';
  const safe = sanitizeReturnTo(path, '/my-books');
  return new URL(safe, window.location.origin).toString();
}
