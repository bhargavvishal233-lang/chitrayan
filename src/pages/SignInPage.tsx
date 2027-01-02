import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { isSafeReturnPath, useStore } from '../state/storeContext';
import { SiteHeader } from '../components/SiteHeader';
import { PaymentState } from '../components/PaymentState';
import { Dialog } from '../components/Dialog';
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
    emailVerified,
    accountRole,
    isStaff,
    firebaseConfigured,
    firebaseConfigError,
    signInWithGoogle,
    signInWithPassword,
    signUpWithEmail,
    resendVerificationEmail,
    refreshEmailVerification,
    requestPasswordReset,
    confirmOobPasswordReset,
    verifyOobEmailCode,
    updateSignedInPassword,
    completeRedirectIfPresent,
    deleteAccount,
    signOut,
    freeLaunchMode,
  } = useStore();

  const returnTo = isSafeReturnPath(
    searchParams.get('returnTo') || searchParams.get('next'),
    '/my-books',
  );

  const actionMode = searchParams.get('mode');
  const oobCode = searchParams.get('oobCode');
  const isCallbackRoute = location.pathname === '/auth/callback';
  const isResetRoute =
    location.pathname === '/auth/reset-password' ||
    (location.pathname === '/auth/action' && actionMode === 'resetPassword');
  const isVerifyActionRoute =
    location.pathname === '/auth/action' && actionMode === 'verifyEmail';

  const initialMode: EmailAuthMode =
    actionMode === 'signup' ? 'signup' : actionMode === 'forgot' ? 'forgot' : 'signin';
  const [mode, setMode] = useState<EmailAuthMode>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const [busy, setBusy] = useState(false);
  const idleReason = searchParams.get('reason');
  const [notice, setNotice] = useState<{
    kind: 'error' | 'config' | 'success';
    message: string;
  } | null>(() =>
    idleReason === 'admin_idle_timeout'
      ? {
          kind: 'error',
          message: 'Admin studio locked after 15 minutes of inactivity. Please sign in again.',
        }
      : null,
  );

  usePageMeta({
    title: isResetRoute ? 'Reset password — Chitrayan · चित्रायन' : 'Sign in — Chitrayan · चित्रायन',
    description:
      'Sign in with Google or email to unlock your personal Chitrayan library, reading progress, and bookmarks.',
    noIndex: true,
  });

  // Handle Google redirect fallback result or Firebase Auth Email Action verification code cleanly.
  useEffect(() => {
    if (!firebaseConfigured) return;

    if (isVerifyActionRoute && oobCode) {
      let active = true;
      setBusy(true);
      verifyOobEmailCode(oobCode)
        .then((res) => {
          if (!active) return;
          if (res.error) {
            setNotice({ kind: 'error', message: res.error });
          } else {
            setNotice({
              kind: 'success',
              message: 'Your email address has been verified cleanly.',
            });
          }
        })
        .finally(() => {
          if (active) setBusy(false);
        });
      return () => {
        active = false;
      };
    }

    let active = true;
    completeRedirectIfPresent().then((res) => {
      if (!active) return;
      if (res.error) {
        setNotice({ kind: 'error', message: res.error });
      } else if (res.returnTo) {
        navigate(res.returnTo, { replace: true });
      }
    });
    return () => {
      active = false;
    };
  }, [firebaseConfigured, isVerifyActionRoute, oobCode, verifyOobEmailCode, completeRedirectIfPresent, navigate]);

  const handleGoogleSignIn = async () => {
    if (busy) return;
    setNotice(null);
    if (!firebaseConfigured) {
      setNotice({
        kind: 'config',
        message:
          firebaseConfigError ||
          'Firebase authentication is not configured yet. Sign-in is temporarily disabled.',
      });
      return;
    }

    setBusy(true);
    const res = await signInWithGoogle(returnTo);
    if (res.redirected) {
      return;
    }
    setBusy(false);
    if (res.error) {
      setNotice({ kind: 'error', message: res.error });
      return;
    }
    navigate(returnTo, { replace: true });
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setNotice(null);

    if (!firebaseConfigured) {
      setNotice({
        kind: 'config',
        message:
          firebaseConfigError ||
          'Firebase authentication is not configured yet. Sign-in is temporarily disabled.',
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
    navigate(returnTo, { replace: true });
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
    const res = oobCode
      ? await confirmOobPasswordReset(oobCode, newPassword)
      : await updateSignedInPassword(newPassword);
    setBusy(false);
    if (res.error) {
      setNotice({ kind: 'error', message: res.error });
      return;
    }
    navigate(oobCode ? '/sign-in' : '/my-books', { replace: true });
  };

  const handleConfirmDeleteAccount = async () => {
    setBusy(true);
    const res = await deleteAccount();
    setBusy(false);
    setDeleteDialogOpen(false);
    if (res.error) {
      setNotice({ kind: 'error', message: res.error });
      return;
    }
    navigate('/', { replace: true });
  };

  const authInteractiveBlock = (
    <div className="oauth-signin-stack">
      <button
        type="button"
        className="google-oauth-btn"
        onClick={handleGoogleSignIn}
        disabled={busy || !firebaseConfigured}
        aria-busy={busy}
      >
        <IconGoogle size={20} className="google-oauth-btn__icon" />
        <span className="google-oauth-btn__label">
          {busy ? 'Please wait…' : 'Continue with Google'}
        </span>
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
              disabled={!firebaseConfigured || busy}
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
            disabled={!firebaseConfigured || busy}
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
              disabled={!firebaseConfigured || busy}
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
          variant={firebaseConfigured ? 'primary' : 'disabled'}
          size="md"
          fullWidth
          loading={busy}
          disabled={!firebaseConfigured}
        >
          {mode === 'forgot'
            ? 'Send reset email'
            : mode === 'signup'
              ? 'Create account'
              : 'Sign in with email'}
        </InkButton>
      </form>

      {!firebaseConfigured && (
        <div className="oauth-notice oauth-notice--config" role="status">
          <p>{firebaseConfigError}</p>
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
        {accountRole === 'owner'
          ? 'Owner'
          : accountRole === 'admin'
            ? 'Admin'
            : accountRole === 'content_editor'
              ? 'Editor'
              : 'Reader'}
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
            description="Verifying your Firebase Authentication session."
            primaryLabel="Browse stories"
            primaryTo="/explore"
          />
        ) : isResetRoute ? (
          <PaymentState
            state="sign_in"
            title="Set new password"
            description={
              oobCode || isSignedIn
                ? 'Choose a strong password (minimum 8 characters) for your Chitrayan account.'
                : 'Open the password reset link sent to your inbox to set a new password.'
            }
            extraContent={
              oobCode || isSignedIn ? (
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
            description="Verifying your Firebase authentication session."
            primaryLabel="Explore stories"
            primaryTo="/explore"
          />
        ) : isSignedIn ? (
          <PaymentState
            state="sign_in"
            title="Signed in"
            description={`Welcome back, ${readerName}. Your purchases, wishlist, bookmarks, and reading progress stay isolated to your Firebase UID.`}
            metaNote={
              accountRole === 'owner'
                ? 'Authenticated session · Store Owner role verified'
                : isStaff
                  ? 'Authenticated session · Administrator role verified'
                  : 'Authenticated session · Isolated per user UID'
            }
            extraContent={
              <div className="oauth-signin-stack">
                {accountSummaryChip}

                {!emailVerified && (
                  <div className="oauth-notice" role="status">
                    <p>
                      Email not verified yet. Verify your email address for full recovery &amp;
                      security protection.
                    </p>
                    <div className="auth-form__row" style={{ marginTop: '6px' }}>
                      <button
                        type="button"
                        className="auth-text-link"
                        onClick={() => {
                          void resendVerificationEmail().then((r) => {
                            if (r.error) setNotice({ kind: 'error', message: r.error });
                          });
                        }}
                      >
                        Resend verification email
                      </button>
                      <button
                        type="button"
                        className="auth-text-link"
                        onClick={() => {
                          void refreshEmailVerification();
                        }}
                      >
                        I’ve verified — refresh
                      </button>
                    </div>
                  </div>
                )}

                <div className="auth-form__row">
                  {isStaff ? (
                    <Link to="/admin" className="auth-text-link">
                      Open Admin Dashboard
                    </Link>
                  ) : (
                    <Link to="/orders" className="auth-text-link">
                      Orders &amp; receipts
                    </Link>
                  )}
                  <button
                    type="button"
                    className="auth-text-link"
                    onClick={() => setDeleteDialogOpen(true)}
                  >
                    Delete account
                  </button>
                </div>

                {notice && (
                  <div
                    className={`oauth-notice oauth-notice--${notice.kind}`}
                    role={notice.kind === 'error' ? 'alert' : 'status'}
                  >
                    <p>{notice.message}</p>
                  </div>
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
            title={mode === 'signup' ? 'Create free account' : 'Sign in'}
            description={
              freeLaunchMode
                ? 'Sign in or create a free account with Google or email to unlock all 27 illustrated pages and save your personal library and progress.'
                : 'Sign in with your Google account or email so your library, wishlist, and reading progress stay uniquely yours.'
            }
            metaNote={
              firebaseConfigured
                ? undefined
                : 'Backend configuration pending (`VITE_FIREBASE_*`).'
            }
            extraContent={authInteractiveBlock}
            primaryLabel="Browse stories"
            primaryTo="/explore"
          />
        )}
      </main>

      <Footer />

      <Dialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        title="Delete Chitrayan account?"
        maxWidth="460px"
      >
        <div className="download-unavailable-dialog">
          <p>
            Deleting your account permanently removes your profile, wishlist, bookmarks,
            reading progress, and active reading access. Financial order records remain
            anonymized for audit compliance.
          </p>
          <div className="download-unavailable-dialog__actions">
            <InkButton
              type="button"
              variant="primary"
              loading={busy}
              onClick={handleConfirmDeleteAccount}
            >
              Confirm delete account
            </InkButton>
            <InkButton
              type="button"
              variant="outline"
              onClick={() => setDeleteDialogOpen(false)}
            >
              Keep account
            </InkButton>
          </div>
        </div>
      </Dialog>
    </div>
  );
};
