import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { IS_DEMO_MODE } from '../config/demo';
import {
  buildGoogleOAuthRedirectUrl,
  completeGoogleOAuthRedirectIfPresent,
  formatGoogleOAuthError,
  isGoogleOAuthConfigured,
  preloadGoogleIdentityScript,
  requestGoogleOAuthProfile,
} from '../auth/googleOAuth';
import { isSafeReturnPath, useStore } from '../state/storeContext';
import { SiteHeader } from '../components/SiteHeader';
import { PaymentState } from '../components/PaymentState';
import { IconGoogle } from '../components/SketchIcons';
import { Footer } from '../components/Footer';
import { usePageMeta } from '../utils/usePageMeta';
import './StatePages.css';

export const SignInPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const {
    isSignedIn,
    authProvider,
    readerName,
    readerEmail,
    readerAvatarUrl,
    signInDemoReader,
    signInWithGoogle,
    signOutDemoReader,
  } = useStore();
  const returnTo = isSafeReturnPath(searchParams.get('returnTo'));

  const googleConfigured = isGoogleOAuthConfigured();
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleNotice, setGoogleNotice] = useState<{
    kind: 'error' | 'config';
    message: string;
  } | null>(null);

  usePageMeta({
    title: 'Sign in — Chitrayan · चित्रायन',
    description: 'Sign in with Google OAuth 2.0 or Demo Reader to continue checkout and access My Books.',
    noIndex: true,
  });

  useEffect(() => {
    const hasCallbackParams =
      Boolean(location.hash && (location.hash.includes('access_token=') || location.hash.includes('error='))) ||
      searchParams.has('error');

    if (hasCallbackParams || location.pathname === '/auth/callback') {
      setGoogleLoading(true);
      completeGoogleOAuthRedirectIfPresent(
        location.hash || window.location.hash,
        location.search || window.location.search,
      )
        .then((result) => {
          if (!result) return;
          signInWithGoogle(result.profile);
          navigate(isSafeReturnPath(result.returnTo), { replace: true });
        })
        .catch((err) => {
          setGoogleNotice({
            kind: 'error',
            message: formatGoogleOAuthError(err),
          });
        })
        .finally(() => {
          setGoogleLoading(false);
        });
      return;
    }

    if (googleConfigured && !isSignedIn) {
      preloadGoogleIdentityScript().catch(() => {
        // Non-blocking preload; errors surface if user initiates sign-in
      });
    }
  }, [googleConfigured, isSignedIn, location.hash, location.search, location.pathname, searchParams, signInWithGoogle, navigate]);

  const handleContinueDemo = () => {
    signInDemoReader();
    navigate(returnTo, { replace: true });
  };

  const handleGoogleRedirect = () => {
    if (googleLoading) return;
    setGoogleNotice(null);
    if (!googleConfigured) {
      setGoogleNotice({
        kind: 'config',
        message:
          'Google OAuth 2.0 Client ID (VITE_GOOGLE_CLIENT_ID) is not configured yet. Add your Google Web Client ID in .env.local or Vercel Environment Variables first.',
      });
      return;
    }
    const url = buildGoogleOAuthRedirectUrl(returnTo);
    window.location.assign(url);
  };

  const handleGoogleSignIn = async () => {
    if (googleLoading) return;
    setGoogleNotice(null);

    if (!googleConfigured) {
      setGoogleNotice({
        kind: 'config',
        message:
          'Google OAuth 2.0 Client ID (VITE_GOOGLE_CLIENT_ID) is not configured yet. Add your Google Web Client ID in .env.local for http://localhost:4173 and rebuild, or use Demo Reader below.',
      });
      return;
    }

    setGoogleLoading(true);
    try {
      const profile = await requestGoogleOAuthProfile();
      signInWithGoogle(profile);
      navigate(returnTo, { replace: true });
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err ? String(err.code) : '';
      if (code === 'popup_blocked') {
        handleGoogleRedirect();
        return;
      }
      setGoogleNotice({
        kind: code === 'missing_client_id' ? 'config' : 'error',
        message: formatGoogleOAuthError(err),
      });
    } finally {
      setGoogleLoading(false);
    }
  };

  const googleOAuthBlock = (
    <div className="oauth-signin-stack">
      <button
        type="button"
        className="google-oauth-btn"
        onClick={handleGoogleSignIn}
        disabled={googleLoading}
        aria-busy={googleLoading}
      >
        {googleLoading ? (
          <span className="ink-btn__spinner" aria-hidden="true" />
        ) : (
          <IconGoogle size={20} className="google-oauth-btn__icon" />
        )}
        <span className="google-oauth-btn__label">
          {googleLoading ? 'Connecting to Google…' : 'Continue with Google'}
        </span>
        <span className="google-oauth-btn__tag">OAuth 2.0</span>
      </button>

      {googleNotice && (
        <div
          className={`oauth-notice oauth-notice--${googleNotice.kind}`}
          role={googleNotice.kind === 'error' ? 'alert' : 'status'}
        >
          <p>{googleNotice.message}</p>
        </div>
      )}

      {IS_DEMO_MODE && (
        <div className="oauth-divider" aria-hidden="true">
          <span>or</span>
        </div>
      )}
    </div>
  );

  const googleAccountChip =
    isSignedIn && authProvider === 'google' ? (
      <div className="google-account-card">
        {readerAvatarUrl ? (
          <img
            src={readerAvatarUrl}
            alt=""
            className="google-account-card__avatar"
            referrerPolicy="no-referrer"
          />
        ) : (
          <span className="google-account-card__initial" aria-hidden="true">
            {readerName.slice(0, 1).toUpperCase()}
          </span>
        )}
        <div className="google-account-card__info">
          <strong>{readerName}</strong>
          {readerEmail && <span>{readerEmail}</span>}
        </div>
        <span className="google-account-card__badge">Google OAuth 2.0</span>
      </div>
    ) : null;

  return (
    <div className="state-page">
      <SiteHeader />

      <main id="main-content" className="app-main app-main--with-mobile-nav container-sketch state-page__main">
        {!IS_DEMO_MODE && !googleConfigured ? (
          <PaymentState
            state="sign_in"
            title="Sign in"
            description="Authentication is enabled in the production backend integration (Stage 6)."
            primaryLabel="Return to Explore"
            primaryTo="/explore"
          />
        ) : isSignedIn ? (
          <PaymentState
            state="sign_in"
            title={authProvider === 'google' ? 'Signed in' : 'Demo Reader'}
            description={
              authProvider === 'google'
                ? `Welcome, ${readerName}. Your bookmarks and reading progress stay tied to your Google profile on this browser.`
                : 'You are signed in on this browser with your local demo library and reading notes.'
            }
            metaNote={
              authProvider === 'google'
                ? 'Google OAuth 2.0 session on this device'
                : 'Local demo · One shared reader on this device'
            }
            extraContent={
              (googleAccountChip || googleNotice) ? (
                <div className="oauth-signin-stack">
                  {googleAccountChip}
                  {googleNotice && (
                    <div
                      className={`oauth-notice oauth-notice--${googleNotice.kind}`}
                      role={googleNotice.kind === 'error' ? 'alert' : 'status'}
                    >
                      <p>{googleNotice.message}</p>
                    </div>
                  )}
                </div>
              ) : null
            }
            primaryLabel="Continue"
            primaryTo={returnTo}
            secondaryLabel="Sign out"
            onSecondaryClick={() => {
              signOutDemoReader();
              navigate('/', { replace: true });
            }}
          />
        ) : !IS_DEMO_MODE ? (
          <PaymentState
            state="sign_in"
            title="Sign in"
            description="Sign in with your Google account via OAuth 2.0 to continue to Chitrayan."
            metaNote="Google OAuth 2.0 · No external credentials stored locally"
            extraContent={googleOAuthBlock}
            primaryLabel="Browse stories"
            primaryTo="/explore"
          />
        ) : (
          <PaymentState
            state="sign_in"
            title="Sign in"
            description="Sign in with your Google account (OAuth 2.0) or use our local demo reader on this device."
            metaNote={
              googleConfigured
                ? 'Google OAuth 2.0 ready · Or continue with local demo session'
                : 'Local demo · One shared reader on this device'
            }
            extraContent={googleOAuthBlock}
            primaryLabel="Continue as demo reader"
            onPrimaryClick={handleContinueDemo}
            secondaryLabel="Browse stories"
            secondaryTo="/explore"
          />
        )}
      </main>

      <Footer />
    </div>
  );
};
