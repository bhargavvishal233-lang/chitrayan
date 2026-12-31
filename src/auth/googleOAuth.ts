/**
 * Google OAuth 2.0 (Google Identity Services) helper for Chitrayan.
 * Uses the browser Token Client flow with `openid email profile` scopes
 * and keeps any granted access token strictly in memory (never localStorage).
 */

export interface GoogleUserProfile {
  sub: string;
  name: string;
  email: string;
  picture?: string;
  emailVerified?: boolean;
}

export interface GoogleOAuthConfigError {
  code: 'missing_client_id' | 'script_failed' | 'popup_closed' | 'popup_blocked' | 'oauth_error' | 'userinfo_failed';
  message: string;
}

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GisError {
  type?: 'popup_failed_to_open' | 'popup_closed' | string;
  message?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GisNamespace {
  accounts?: {
    oauth2?: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        callback: (response: GisTokenResponse) => void;
        error_callback?: (error: GisError) => void;
      }) => GisTokenClient;
      revoke: (accessToken: string, done?: () => void) => void;
    };
    id?: {
      disableAutoSelect: () => void;
    };
  };
}

declare global {
  interface Window {
    google?: GisNamespace;
  }
}

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';
const OAUTH_PENDING_KEY = 'chitrayan.google.oauth.pending.v1';
export const GOOGLE_OAUTH_CALLBACK_PATH = '/auth/callback';

let scriptLoadPromise: Promise<void> | null = null;
let inMemoryAccessToken: string | null = null;
let activeRedirectPromise: Promise<{ profile: GoogleUserProfile; returnTo: string } | null> | null = null;

export function getGoogleRedirectUri(): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${GOOGLE_OAUTH_CALLBACK_PATH}`;
}

function generateOAuthStateToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getGoogleClientId(): string {
  return String(import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim();
}

export function isGoogleOAuthConfigured(clientId = getGoogleClientId()): boolean {
  return clientId.length > 0;
}

export function preloadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Google sign-in requires a browser environment.'));
  }

  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }

  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }

  const existing = document.querySelector<HTMLScriptElement>(
    `script[src="${GIS_SCRIPT_URL}"]`,
  );
  if (existing && window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }

  scriptLoadPromise = new Promise<void>((resolve, reject) => {
    const script = existing ?? document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;

    const onLoad = () => {
      cleanup();
      if (window.google?.accounts?.oauth2) {
        resolve();
      } else {
        scriptLoadPromise = null;
        reject({
          code: 'script_failed',
          message: 'Google Identity Services loaded without OAuth2 support.',
        } satisfies GoogleOAuthConfigError);
      }
    };

    const onError = () => {
      cleanup();
      scriptLoadPromise = null;
      reject({
        code: 'script_failed',
        message: 'Could not reach Google Identity Services. Check your network connection or ad-blocker.',
      } satisfies GoogleOAuthConfigError);
    };

    const cleanup = () => {
      script.removeEventListener('load', onLoad);
      script.removeEventListener('error', onError);
    };

    script.addEventListener('load', onLoad);
    script.addEventListener('error', onError);

    if (!existing) {
      document.head.appendChild(script);
    }
  });

  return scriptLoadPromise;
}

async function fetchGoogleUserInfo(accessToken: string): Promise<GoogleUserProfile> {
  const res = await fetch(GOOGLE_USERINFO_URL, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    throw {
      code: 'userinfo_failed',
      message: 'Could not verify your Google profile details. Please try again.',
    } satisfies GoogleOAuthConfigError;
  }

  const payload = (await res.json()) as {
    sub?: string;
    name?: string;
    email?: string;
    picture?: string;
    email_verified?: boolean;
  };

  if (!payload.sub || !payload.email) {
    throw {
      code: 'userinfo_failed',
      message: 'Google did not return an account identifier or email address.',
    } satisfies GoogleOAuthConfigError;
  }

  return {
    sub: payload.sub,
    name: (payload.name && payload.name.trim()) || payload.email.split('@')[0],
    email: payload.email,
    picture: payload.picture,
    emailVerified: payload.email_verified,
  };
}

/**
 * Starts the Google OAuth 2.0 interactive consent popup and returns
 * the verified Google user profile on success.
 */
export function requestGoogleOAuthProfile(
  clientId = getGoogleClientId(),
): Promise<GoogleUserProfile> {
  if (!isGoogleOAuthConfigured(clientId)) {
    return Promise.reject({
      code: 'missing_client_id',
      message: 'Google OAuth 2.0 Client ID (VITE_GOOGLE_CLIENT_ID) is not configured yet.',
    } satisfies GoogleOAuthConfigError);
  }

  const runTokenPopup = (): Promise<GoogleUserProfile> => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      return Promise.reject({
        code: 'script_failed',
        message: 'Google OAuth 2.0 client is unavailable in this browser.',
      } satisfies GoogleOAuthConfigError);
    }

    return new Promise<GoogleUserProfile>((resolve, reject) => {
      const tokenClient = oauth2.initTokenClient({
        client_id: clientId,
        scope: 'openid email profile',
        callback: (response) => {
          if (response.error || !response.access_token) {
            reject({
              code: 'oauth_error',
              message:
                response.error === 'access_denied'
                  ? 'Google sign-in permission was declined.'
                  : response.error_description || 'Google sign-in did not complete.',
            } satisfies GoogleOAuthConfigError);
            return;
          }

          inMemoryAccessToken = response.access_token;
          fetchGoogleUserInfo(response.access_token).then(resolve).catch(reject);
        },
        error_callback: (err) => {
          if (err.type === 'popup_failed_to_open') {
            reject({
              code: 'popup_blocked',
              message: 'Browser blocked the Google sign-in popup. Please allow popups and try again.',
            } satisfies GoogleOAuthConfigError);
            return;
          }
          if (err.type === 'popup_closed') {
            reject({
              code: 'popup_closed',
              message: 'Google sign-in window was closed before completing.',
            } satisfies GoogleOAuthConfigError);
            return;
          }
          reject({
            code: 'oauth_error',
            message: err.message || 'Google sign-in failed to open.',
          } satisfies GoogleOAuthConfigError);
        },
      });

      tokenClient.requestAccessToken({ prompt: 'select_account' });
    });
  };

  // Trigger synchronously in the user's click gesture when GIS is already preloaded.
  if (window.google?.accounts?.oauth2) {
    return runTokenPopup();
  }

  return preloadGoogleIdentityScript().then(runTokenPopup);
}

/**
 * Builds an OAuth 2.0 full-page authorization URL using `/auth/callback`
 * as `redirect_uri` and stores a single-use CSRF `state` token in `sessionStorage`.
 */
export function buildGoogleOAuthRedirectUrl(
  returnTo: string,
  clientId = getGoogleClientId(),
): string {
  if (!isGoogleOAuthConfigured(clientId)) {
    throw {
      code: 'missing_client_id',
      message: 'Google OAuth 2.0 Client ID (VITE_GOOGLE_CLIENT_ID) is not configured yet.',
    } satisfies GoogleOAuthConfigError;
  }

  const stateToken = generateOAuthStateToken();
  try {
    window.sessionStorage.setItem(
      OAUTH_PENDING_KEY,
      JSON.stringify({ state: stateToken, returnTo }),
    );
  } catch {
    // Restricted storage mode; state validation will gracefully notify user
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getGoogleRedirectUri(),
    response_type: 'token',
    scope: 'openid email profile',
    state: stateToken,
    prompt: 'select_account',
    include_granted_scopes: 'true',
  });

  return `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`;
}

export function completeGoogleOAuthRedirectIfPresent(
  rawHash = typeof window !== 'undefined' ? window.location.hash : '',
  rawSearch = typeof window !== 'undefined' ? window.location.search : '',
): Promise<{ profile: GoogleUserProfile; returnTo: string } | null> {
  const hashParams = new URLSearchParams(rawHash.startsWith('#') ? rawHash.slice(1) : rawHash);
  const searchParams = new URLSearchParams(rawSearch.startsWith('?') ? rawSearch.slice(1) : rawSearch);

  const accessToken = hashParams.get('access_token');
  const oauthError = hashParams.get('error') || searchParams.get('error');
  const returnedState = hashParams.get('state') || searchParams.get('state');

  if (!accessToken && !oauthError) {
    return activeRedirectPromise ?? Promise.resolve(null);
  }

  if (typeof window !== 'undefined' && window.location.hash) {
    try {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}`,
      );
    } catch {
      // Ignore history errors in restricted frames
    }
  }

  let storedState: string | null = null;
  let storedReturnTo = '/my-books';
  try {
    const rawPending = window.sessionStorage.getItem(OAUTH_PENDING_KEY);
    window.sessionStorage.removeItem(OAUTH_PENDING_KEY);
    if (rawPending) {
      const parsed = JSON.parse(rawPending) as { state?: string; returnTo?: string };
      storedState = typeof parsed.state === 'string' ? parsed.state : null;
      storedReturnTo = typeof parsed.returnTo === 'string' ? parsed.returnTo : '/my-books';
    }
  } catch {
    storedState = null;
  }

  if (oauthError) {
    return Promise.reject({
      code: 'oauth_error',
      message:
        oauthError === 'access_denied'
          ? 'Google sign-in permission was declined.'
          : `Google sign-in error: ${oauthError}`,
    } satisfies GoogleOAuthConfigError);
  }

  if (!storedState || !returnedState || storedState !== returnedState) {
    return Promise.reject({
      code: 'oauth_error',
      message: 'Google OAuth 2.0 state check failed or expired. Please try signing in again.',
    } satisfies GoogleOAuthConfigError);
  }

  inMemoryAccessToken = accessToken!;
  const pending = fetchGoogleUserInfo(accessToken!)
    .then((profile) => ({ profile, returnTo: storedReturnTo }))
    .finally(() => {
      activeRedirectPromise = null;
    });
  activeRedirectPromise = pending;
  return pending;
}

export function revokeGoogleOAuthSession(): void {
  const token = inMemoryAccessToken;
  inMemoryAccessToken = null;
  try {
    if (token && window.google?.accounts?.oauth2?.revoke) {
      window.google.accounts.oauth2.revoke(token, () => {});
    }
    window.google?.accounts?.id?.disableAutoSelect?.();
  } catch {
    // Best-effort token revocation
  }
}

export function formatGoogleOAuthError(err: unknown): string {
  if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string') {
    return err.message;
  }
  return 'Could not sign in with Google. Please try again.';
}
