import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { isSafeReturnPath, useStore } from '../state/storeContext';
import { SiteHeader } from '../components/SiteHeader';
import { PaymentState } from '../components/PaymentState';
import { InkButton } from '../components/InkButton';
import { IconGoogle } from '../components/SketchIcons';
import { Footer } from '../components/Footer';
import { usePageMeta } from '../utils/usePageMeta';
import './StatePages.css';

type EmailAuthMode = 'signin' | 'signup' | 'forgot';

export const SignInPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const {
    authReady,
    isSignedIn,
    readerName,
    readerEmail,
    readerAvatarUrl,
    accountRole,
    supabaseConfigured,
    supabaseConfigError,
    signInWithGoogle,
    signInWithPassword,
    signUpWithEmail,
    requestPasswordReset,
    updatePassword,
    completeAuthCallback,
    signOut,
  } = useStore();

  const returnTo = isSafeReturnPath(
    searchParams.get('returnTo') || searchParams.get('next'),
    '/my-books',
  );

  const isCallbackRoute = location.pathname === '/auth/callback';
  const isResetRoute = location.pathname === '/auth/reset-password';

  const [mode, setMode] = useState<EmailAuthMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{
    kind: 'error' | 'config' | 'success';
    message: string;
  } | null>(null);

  usePageMeta({
    title: isResetRoute ? 'Reset password — Chitrayan · चित्रायन' : 'Sign in — Chitrayan · चित्रायन',
    description: 'Sign in with Google or email to unlock your personal Chitrayan library and progress.',
    noIndex: true,
  });

  useEffect(() => {
    const hasCallbackParams =
      isCallbackRoute ||
      searchParams.has('code') ||
      searchParams.has('token_hash') ||
      searchParams.has('error') ||
      Boolean(location.hash && (location.hash.includes('error=') || location.hash.includes('access_token=')));

    if (!hasCallbackParams) return;

    let active = true;
    setBusy(true);
    setNotice(null);

    completeAuthCallback(
      location.search || window.location.search,
      location.hash || window.location.hash,
    )
      .then((res) => {
        if (!active) return;
        if (res.error) {
          setNotice({ kind: 'error', message: res.error });
          return;
        }
        if (res.isRecovery) {
          navigate('/auth/reset-password', { replace: true });
          return;
        }
        navigate(res.returnTo, { replace: true });
      })
      .finally(() => {
        if (active) setBusy(false);
      });

    return () => {
      active = false;
    };
  }, [
    isCallbackRoute,
    location.search,
    location.hash,
    searchParams,
    completeAuthCallback,
    navigate,
  ]);

  const handleGoogleSignIn = async () => {
    if (busy) return;
    setNotice(null);
    if (!supabaseConfigured) {
      setNotice({
        kind: 'config',
        message:
          supabaseConfigError ||
          'Supabase authentication is not configured yet. Sign-in is temporarily disabled.',
      });
      return;
    }

    setBusy(true);
    const res = await signInWithGoogle(returnTo);
    if (res.error) {
      setBusy(false);
      setNotice({ kind: 'error', message: res.error });
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setNotice(null);

    if (!supabaseConfigured) {
      setNotice({
        kind: 'config',
        message:
          supabaseConfigError ||
          'Supabase authentication is not configured yet. Sign-in is temporarily disabled.',
      });
      return;
    }

    if (mode === 'forgot') {
      if (!email.trim()) {
        setNotice({ kind: 'error', message: 'Enter your registered email address.' });
        return;
      }
      setBusy(true);
      const res = await requestPasswordReset(email);
      setBusy(false);
      if (res.error) {
        setNotice({ kind: 'error', message: res.error });
      } else {
        setNotice({
          kind: 'success',
          message: 'Password reset instructions have been sent if that account exists.',
        });
      }
      return;
    }

    if (!email.trim() || password.length < 8) {
      setNotice({
        kind: 'error',
        message: 'Enter a valid email address and password (minimum 8 characters).',
      });
      return;
    }

    setBusy(true);
    if (mode === 'signin') {
      const res = await signInWithPassword(email, password);
      setBusy(false);
      if (res.error) {
        setNotice({ kind: 'error', message: res.error });
        return;
      }
      navigate(returnTo, { replace: true });
      return;
    }

    const res = await signUpWithEmail({
      email,
      password,
      displayName,
      returnTo,
    });
    setBusy(false);
    if (res.error) {
      setNotice({ kind: 'error', message: res.error });
      return;
    }
    if (res.needsEmailVerification) {
      setNotice({
        kind: 'success',
        message:
          'Account created! Check your inbox to verify your email address before signing in.',
      });
      setPassword('');
      setMode('signin');
    } else {
      navigate(returnTo, { replace: true });
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setNotice(null);

    if (newPassword.length < 8) {
      setNotice({ kind: 'error', message: 'Choose a password with at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setNotice({ kind: 'error', message: 'Passwords do not match.' });
      return;
    }

    setBusy(true);
    const res = await updatePassword(newPassword);
    setBusy(false);
    if (res.error) {
      setNotice({ kind: 'error', message: res.error });
      return;
    }
    navigate('/my-books', { replace: true });
  };

  const authInteractiveBlock = (
    <div className="oauth-signin-stack">
      <button
        type="button"
        className="google-oauth-btn"
        onClick={handleGoogleSignIn}
        disabled={busy || !supabaseConfigured}
        aria-busy={busy}
      >
        <IconGoogle size={20} className="google-oauth-btn__icon" />
        <span className="google-oauth-btn__label">
          {busy ? 'Please wait…' : 'Continue with Google'}
        </span>
        <span className="google-oauth-btn__tag">OAuth 2.0</span>
      </button>

      <div className="oauth-divider" aria-hidden="true">
        <span>or with email</span>
      </div>

      {mode !== 'forgot' && (
        <div className="auth-tabs" role="tablist" aria-label="Account sign in mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signin'}
            className={`auth-tab ${mode === 'signin' ? 'is-active' : ''}`}
            onClick={() => {
              setMode('signin');
              setNotice(null);
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            className={`auth-tab ${mode === 'signup' ? 'is-active' : ''}`}
            onClick={() => {
              setMode('signup');
              setNotice(null);
            }}
          >
            Create account
          </button>
        </div>
      )}

      <form className="auth-form" onSubmit={handleEmailSubmit} noValidate>
        {mode === 'signup' && (
          <label className="auth-field">
            <span>Full name</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name"
              autoComplete="name"
              disabled={!supabaseConfigured || busy}
            />
          </label>
        )}

        <label className="auth-field">
          <span>Email address</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="reader@example.com"
            autoComplete="email"
            disabled={!supabaseConfigured || busy}
          />
        </label>

        {mode !== 'forgot' && (
          <label className="auth-field">
            <span>Password</span>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              disabled={!supabaseConfigured || busy}
            />
          </label>
        )}

        <div className="auth-form__row">
          {mode === 'signin' ? (
            <button
              type="button"
              className="auth-text-link"
              onClick={() => {
                setMode('forgot');
                setNotice(null);
              }}
            >
              Forgot password?
            </button>
          ) : (
            <button
              type="button"
              className="auth-text-link"
              onClick={() => {
                setMode('signin');
                setNotice(null);
              }}
            >
              Back to email sign in
            </button>
          )}
        </div>

        <InkButton
          type="submit"
          variant={supabaseConfigured ? 'primary' : 'disabled'}
          size="md"
          fullWidth
          loading={busy}
          disabled={!supabaseConfigured}
        >
          {mode === 'forgot'
            ? 'Send recovery link'
            : mode === 'signup'
              ? 'Create account'
              : 'Sign in with email'}
        </InkButton>
      </form>

      {!supabaseConfigured && (
        <div className="oauth-notice oauth-notice--config" role="status">
          <p>{supabaseConfigError}</p>
        </div>
      )}

      {notice && (
        <div
          className={`oauth-notice oauth-notice--${notice.kind}`}
          role={notice.kind === 'error' ? 'alert' : 'status'}
        >
          <p>{notice.message}</p>
        </div>
      )}
    </div>
  );

  const accountSummaryChip = isSignedIn ? (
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
      <span className="google-account-card__badge">
        {accountRole === 'admin' ? 'Admin' : 'Reader'}
      </span>
    </div>
  ) : null;

  return (
    <div className="state-page">
      <SiteHeader />

      <main id="main-content" className="app-main app-main--with-mobile-nav container-sketch state-page__main">
        {isCallbackRoute && busy ? (
          <PaymentState
            state="loading"
            title="Completing sign-in"
            description="Verifying your Chitrayan authentication session securely."
            primaryLabel="Browse stories"
            primaryTo="/explore"
          />
        ) : isResetRoute ? (
          <PaymentState
            state="sign_in"
            title="Set new password"
            description={
              isSignedIn
                ? 'Choose a strong password (minimum 8 characters) for your Chitrayan account.'
                : 'Open the recovery link sent to your email inbox to unlock password reset.'
            }
            extraContent={
              isSignedIn ? (
                <form className="auth-form" onSubmit={handleResetPasswordSubmit} noValidate>
                  <label className="auth-field">
                    <span>New password</span>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      autoComplete="new-password"
                    />
                  </label>
                  <label className="auth-field">
                    <span>Confirm password</span>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                    />
                  </label>
                  <InkButton type="submit" variant="primary" size="md" fullWidth loading={busy}>
                    Save new password
                  </InkButton>
                  {notice && (
                    <div
                      className={`oauth-notice oauth-notice--${notice.kind}`}
                      role={notice.kind === 'error' ? 'alert' : 'status'}
                    >
                      <p>{notice.message}</p>
                    </div>
                  )}
                </form>
              ) : null
            }
            primaryLabel={isSignedIn ? 'Open My Books' : 'Return to Sign in'}
            primaryTo={isSignedIn ? '/my-books' : '/sign-in'}
          />
        ) : !authReady ? (
          <PaymentState
            state="loading"
            title="Checking session"
            description="Verifying your account state."
            primaryLabel="Explore stories"
            primaryTo="/explore"
          />
        ) : isSignedIn ? (
          <PaymentState
            state="sign_in"
            title="Signed in"
            description={`Welcome back, ${readerName}. Your purchases, wishlist, bookmarks, and reading progress stay isolated to your account.`}
            metaNote={
              accountRole === 'admin'
                ? 'Authenticated session · Administrator role verified'
                : 'Authenticated session · Personal library isolated by account ID'
            }
            extraContent={
              <div className="oauth-signin-stack">
                {accountSummaryChip}
                {accountRole === 'admin' && (
                  <Link to="/admin" className="auth-text-link">
                    Open Admin Overview
                  </Link>
                )}
              </div>
            }
            primaryLabel="Continue"
            primaryTo={returnTo}
            secondaryLabel="Sign out"
            onSecondaryClick={() => {
              void signOut().then(() => navigate('/', { replace: true }));
            }}
          />
        ) : (
          <PaymentState
            state="sign_in"
            title="Sign in"
            description="Sign in with your Google account or email so your library, wishlist, and reading progress stay uniquely yours."
            metaNote={
              supabaseConfigured
                ? 'New accounts start with an empty library and free preview access to pages 1–3.'
                : 'Backend configuration pending (`VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY`).'
            }
            extraContent={authInteractiveBlock}
            primaryLabel="Browse stories"
            primaryTo="/explore"
          />
        )}
      </main>

      <Footer />
    </div>
  );
};
