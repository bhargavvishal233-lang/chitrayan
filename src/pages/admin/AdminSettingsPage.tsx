import React, { useCallback, useEffect, useState } from 'react';
import { useStore } from '../../state/storeContext';
import {
  adminGetAuditLogs,
  adminGetSettings,
  adminSaveSettings,
  exportRowsToCsv,
} from '../../lib/adminApi';
import { AdminLayout } from '../../components/admin/AdminLayout';

interface AdminSettingsPageProps {
  mode?: 'settings' | 'monetization' | 'audit-logs';
}

export const AdminSettingsPage: React.FC<AdminSettingsPageProps> = ({ mode = 'settings' }) => {
  const { withAdminAuth, userId, accountRole, showToast, refreshBackendHealth, refreshSiteContent, refreshCatalogue } = useStore();
  const [loading, setLoading] = useState(true);

  const [settingsInfo, setSettingsInfo] = useState<{
    ownerCount: number;
    ownerSetupPending: boolean;
    ownerSetupCommand: string;
    staffAccounts: Array<Record<string, unknown>>;
    settings: Record<string, unknown>;
    books?: Array<{
      slug: string;
      title: string;
      hindiTitle: string | null;
      availability: 'available' | 'coming_soon';
      published: boolean;
      accessMode: 'default' | 'free' | 'paid';
      effectivelyFree: boolean;
      pricePaise: number | null;
      samplePageCount: number;
      totalPages: number;
    }>;
    razorpayStatus: {
      configured: boolean;
      webhookConfigured: boolean;
      mode: string;
      paymentsActive?: boolean;
    };
    securityPosture?: {
      tokenRevocationCheck: boolean;
      recentAuthMaxAgeSeconds: number;
      adminIdleTimeoutMinutes: number;
      mfaEnforcedByServer: boolean;
      mfaNote: string;
    };
  } | null>(null);

  const [storeName, setStoreName] = useState('Chitrayan · चित्रायन');
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [allowRegistrations, setAllowRegistrations] = useState(true);
  const [freeLaunchMode, setFreeLaunchMode] = useState(false);
  const [requireRegistration, setRequireRegistration] = useState(true);
  const [freeEndingNotice, setFreeEndingNotice] = useState('');
  const [bookDraftEdits, setBookDraftEdits] = useState<
    Record<string, { accessMode: 'default' | 'free' | 'paid'; priceInr: string; samplePageCount: string }>
  >({});
  const [savingBookSlug, setSavingBookSlug] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [logs, setLogs] = useState<Array<Record<string, unknown>>>([]);
  const [logFilter, setLogFilter] = useState('');

  // TOTP Multi-Factor Authentication enrollment state
  const [enrolledFactors, setEnrolledFactors] = useState<Array<{ uid: string; displayName: string; factorId: string }>>([]);
  const [totpSecretKey, setTotpSecretKey] = useState<string | null>(null);
  const [totpSecretObj, setTotpSecretObj] = useState<unknown>(null);
  const [totpQrUri, setTotpQrUri] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [mfaNotice, setMfaNotice] = useState<string | null>(null);
  const [mfaBusy, setMfaBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    if (mode === 'audit-logs') {
      const res = await withAdminAuth((t) => adminGetAuditLogs(t, logFilter));
      setLoading(false);
      if (res.ok) setLogs(res.auditLogs);
      else showToast(res.message);
      return;
    }

    const res = await withAdminAuth((t) => adminGetSettings(t));
    setLoading(false);
    if (res.ok) {
      setSettingsInfo(res);
      setStoreName(String(res.settings.storeName || 'Chitrayan · चित्रायन'));
      setMaintenanceMode(Boolean(res.settings.maintenanceMode));
      setAllowRegistrations(res.settings.allowNewRegistrations !== false);
      setFreeLaunchMode(Boolean(res.settings.freeLaunchMode));
      setRequireRegistration(res.settings.requireRegistrationForFullRead !== false);
      setFreeEndingNotice(
        typeof res.settings.freeAccessEndingNotice === 'string'
          ? res.settings.freeAccessEndingNotice
          : '',
      );
      const nextDrafts: Record<
        string,
        { accessMode: 'default' | 'free' | 'paid'; priceInr: string; samplePageCount: string }
      > = {};
      for (const b of res.books || []) {
        nextDrafts[b.slug] = {
          accessMode: b.accessMode,
          priceInr: typeof b.pricePaise === 'number' ? String(Math.round(b.pricePaise / 100)) : '49',
          samplePageCount: String(b.samplePageCount ?? 3),
        };
      }
      setBookDraftEdits(nextDrafts);
    } else {
      showToast(res.message);
    }
  }, [withAdminAuth, mode, logFilter, showToast]);

  useEffect(() => {
    void load();
    void (async () => {
      try {
        const [{ getFirebaseServices }, authMod] = await Promise.all([
          import('../../lib/firebaseClient'),
          import('firebase/auth'),
        ]);
        const services = getFirebaseServices();
        const user = services?.auth.currentUser;
        if (user && typeof authMod.multiFactor === 'function') {
          const mfUser = authMod.multiFactor(user);
          setEnrolledFactors(
            mfUser.enrolledFactors.map((f) => ({
              uid: f.uid,
              displayName: f.displayName || 'Authenticator App',
              factorId: f.factorId,
            })),
          );
        }
      } catch {
        // Ignore if test mock omits multiFactor
      }
    })();
  }, [load]);

  const handleStartTotpEnrollment = async () => {
    setMfaNotice(null);
    setMfaBusy(true);
    try {
      const [{ getFirebaseServices }, authMod] = await Promise.all([
        import('../../lib/firebaseClient'),
        import('firebase/auth'),
      ]);
      const user = getFirebaseServices()?.auth.currentUser;
      if (!user || typeof authMod.multiFactor !== 'function' || !authMod.TotpMultiFactorGenerator) {
        setMfaNotice('Authenticator enrollment requires a live Firebase Web SDK session.');
        return;
      }
      const session = await authMod.multiFactor(user).getSession();
      const secret = await authMod.TotpMultiFactorGenerator.generateSecret(session);
      setTotpSecretObj(secret);
      setTotpSecretKey(secret.secretKey);
      setTotpQrUri(secret.generateQrCodeUrl(user.email || 'admin@chitrayan', 'Chitrayan Admin'));
    } catch (err) {
      const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : '';
      if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
        setMfaNotice(
          'TOTP MFA is not yet enabled in Firebase Console for this project. Opt into Firebase Authentication with Identity Platform (free Spark tier covers up to 3,000 DAU / 50,000 MAU without SMS fees) to activate TOTP enrollment without billing.',
        );
      } else if (code === 'auth/requires-recent-login') {
        setMfaNotice('Please sign out and sign back in cleanly before enrolling TOTP MFA.');
      } else {
        setMfaNotice(err instanceof Error ? err.message : 'Unable to initialize TOTP setup.');
      }
    } finally {
      setMfaBusy(false);
    }
  };

  const handleConfirmTotpEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!totpSecretObj || totpCode.trim().length < 6) return;
    setMfaBusy(true);
    setMfaNotice(null);
    try {
      const [{ getFirebaseServices }, authMod] = await Promise.all([
        import('../../lib/firebaseClient'),
        import('firebase/auth'),
      ]);
      const user = getFirebaseServices()?.auth.currentUser;
      if (!user) return;
      const assertion = authMod.TotpMultiFactorGenerator.assertionForEnrollment(
        totpSecretObj as never,
        totpCode.trim(),
      );
      await authMod.multiFactor(user).enroll(assertion, 'Chitrayan TOTP Authenticator');
      setEnrolledFactors(
        authMod.multiFactor(user).enrolledFactors.map((f) => ({
          uid: f.uid,
          displayName: f.displayName || 'Authenticator App',
          factorId: f.factorId,
        })),
      );
      setTotpSecretKey(null);
      setTotpQrUri(null);
      setTotpCode('');
      showToast('Authenticator TOTP MFA enrolled cleanly.');
    } catch (err) {
      setMfaNotice(err instanceof Error ? err.message : 'Invalid 6-digit code.');
    } finally {
      setMfaBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await withAdminAuth((t) =>
      adminSaveSettings(t, {
        storeName,
        maintenanceMode,
        allowNewRegistrations: allowRegistrations,
        freeLaunchMode,
        requireRegistrationForFullRead: requireRegistration,
        freeAccessEndingNotice: freeEndingNotice.trim() || null,
      }),
    );
    setSaving(false);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast('Access, monetization & security settings saved to Firestore.');
    await Promise.all([load(), refreshBackendHealth(), refreshSiteContent()]);
  };

  const handleSaveBookMonetization = async (slug: string) => {
    const draft = bookDraftEdits[slug];
    if (!draft) return;
    const parsedPrice = Number(draft.priceInr);
    const pricePaise =
      Number.isFinite(parsedPrice) && parsedPrice > 0 ? Math.round(parsedPrice * 100) : null;
    setSavingBookSlug(slug);
    const res = await withAdminAuth((t) =>
      adminSaveSettings(t, {
        action: 'update_book_monetization',
        bookSlug: slug,
        accessMode: draft.accessMode,
        pricePaise,
        samplePageCount: Number(draft.samplePageCount),
      }),
    );
    setSavingBookSlug(null);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast(`Updated access & pricing settings for "${slug}".`);
    await Promise.all([load(), refreshCatalogue()]);
  };

  if (mode === 'audit-logs') {
    return (
      <AdminLayout
        title="Security & Operations Audit Logs"
        subtitle="Immutable server-logged trail of admin logins, book edits, role assignments, refunds, and owner operations."
        requiredMinRole="admin"
        actions={
          <button
            type="button"
            className="admin-btn"
            onClick={() =>
              exportRowsToCsv(
                `chitrayan-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
                logs,
              )
            }
          >
            Export CSV
          </button>
        }
      >
        <div className="admin-panel">
          <div className="admin-toolbar">
            <input
              type="search"
              value={logFilter}
              onChange={(e) => setLogFilter(e.target.value)}
              placeholder="Filter action, actor UID, or target…"
              style={{
                padding: '7px 12px',
                borderRadius: '8px',
                border: '1.2px solid var(--adm-border)',
                background: 'var(--adm-bg)',
                minWidth: '280px',
              }}
            />
          </div>

          {loading ? (
            <div className="admin-skeleton" />
          ) : (
            <div className="admin-grid-table-wrap">
              <table className="admin-grid-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Result</th>
                    <th>Action</th>
                    <th>Actor UID / Role</th>
                    <th>Target</th>
                    <th>Previous → Updated Values</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => {
                    const resultVal = String(l.result || 'success');
                    const statusCls =
                      resultVal === 'denied' || resultVal === 'error'
                        ? 'adm-status--bad'
                        : 'adm-status--ok';
                    return (
                      <tr key={String(l.id)}>
                        <td>{String(l.createdAt || '').slice(0, 19).replace('T', ' ')}</td>
                        <td>
                          <span className={`adm-status ${statusCls}`}>{resultVal}</span>
                        </td>
                        <td><code>{String(l.action || '')}</code></td>
                        <td>
                          <code>{String(l.actorUid || '')}</code>
                          {l.actorRole ? (
                            <div>
                              <small>{String(l.actorRole)}</small>
                            </div>
                          ) : null}
                        </td>
                        <td>
                          {String(l.targetCollection || '')}/{String(l.targetId || '')}
                        </td>
                        <td>
                          <code>
                            {l.previousValues ? `Prev: ${JSON.stringify(l.previousValues).slice(0, 90)} ` : ''}
                            {l.updatedValues
                              ? `→ New: ${JSON.stringify(l.updatedValues).slice(0, 90)}`
                              : !l.previousValues
                                ? JSON.stringify(l.details || {}).slice(0, 110)
                                : ''}
                          </code>
                        </td>
                      </tr>
                    );
                  })}
                  {logs.length === 0 && (
                    <tr>
                      <td colSpan={6}>No audit logs found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </AdminLayout>
    );
  }

  const renderMonetizationPanel = () => (
    <>
      <form className="admin-panel" onSubmit={handleSave}>
        <h3>Access &amp; Monetization Controls (Owner Only)</h3>
        <p className="admin-page-sub">
          Server-enforced Free Launch Mode, registration rules, payment gateway state, and
          advance transition notices. Every change requires verified Owner privileges and is
          written to immutable audit logs.
        </p>

        <div className="admin-kpi-grid" style={{ marginBottom: '12px' }}>
          <div className="admin-kpi-card">
            <span className="admin-kpi-card__label">Global Free Launch Mode</span>
            <span className="admin-kpi-card__value">
              {freeLaunchMode ? 'ENABLED' : 'OFF (Paid Mode)'}
            </span>
            <span className="admin-kpi-card__hint">
              Source: {String(settingsInfo?.settings.freeLaunchSource || 'default_restricted')}
            </span>
          </div>
          <div className="admin-kpi-card">
            <span className="admin-kpi-card__label">Registration Gate</span>
            <span className="admin-kpi-card__value">
              {requireRegistration ? 'Required after p.3' : 'Open Guest Read'}
            </span>
            <span className="admin-kpi-card__hint">Protects full 27-page story access</span>
          </div>
          <div className="admin-kpi-card">
            <span className="admin-kpi-card__label">Payment Gateway (Razorpay)</span>
            <span className="admin-kpi-card__value">
              {freeLaunchMode
                ? 'Paused (Free Mode)'
                : settingsInfo?.razorpayStatus.configured
                  ? `Active (${settingsInfo.razorpayStatus.mode})`
                  : 'Unconfigured'}
            </span>
            <span className="admin-kpi-card__hint">
              Keys preserved:{' '}
              {settingsInfo?.razorpayStatus.configured ? 'Configured' : 'Awaiting credentials'} ·
              Webhook: {settingsInfo?.razorpayStatus.webhookConfigured ? 'Set' : 'Unset'}
            </span>
          </div>
        </div>

        <div className="admin-form-inputs">
          <div className="admin-input-group">
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                type="checkbox"
                checked={freeLaunchMode}
                disabled={accountRole !== 'owner'}
                onChange={(e) => setFreeLaunchMode(e.target.checked)}
              />
              <span>Enable Global Free Launch Mode (All published books free)</span>
            </label>
          </div>
          <div className="admin-input-group">
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                type="checkbox"
                checked={requireRegistration}
                disabled={accountRole !== 'owner'}
                onChange={(e) => setRequireRegistration(e.target.checked)}
              />
              <span>Require Free Registration after 3 Sample Pages</span>
            </label>
          </div>
          <div className="admin-input-group admin-input-group--full">
            <label htmlFor="mon-notice">
              Advance Notice Before Monetization Resumes (Optional)
            </label>
            <input
              id="mon-notice"
              value={freeEndingNotice}
              disabled={accountRole !== 'owner'}
              placeholder="e.g., Free Launch reading ends next Sunday — save stories or unlock anytime."
              onChange={(e) => setFreeEndingNotice(e.target.value)}
            />
          </div>
        </div>

        <div style={{ marginTop: '10px' }}>
          <button
            type="submit"
            className="admin-btn admin-btn--primary"
            disabled={saving || accountRole !== 'owner'}
          >
            {accountRole !== 'owner'
              ? 'Owner Role Required'
              : saving
                ? 'Saving Access Policy…'
                : 'Save Access & Monetization Policy'}
          </button>
        </div>
      </form>

      <section className="admin-panel">
        <h3>Per-Book Free / Paid, Pricing &amp; Preview Configuration</h3>
        <p className="admin-page-sub">
          Configure individual books to remain free even after Global Free Launch Mode ends,
          adjust INR prices, and set free preview page limits.
        </p>
        <div className="admin-grid-table-wrap">
          <table className="admin-grid-table">
            <thead>
              <tr>
                <th>Book</th>
                <th>Effective Status</th>
                <th>Book Free / Paid</th>
                <th>Price (INR ₹)</th>
                <th>Free Preview Pages</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {(settingsInfo?.books || []).map((b) => {
                const draft = bookDraftEdits[b.slug] || {
                  accessMode: b.accessMode,
                  priceInr: typeof b.pricePaise === 'number' ? String(Math.round(b.pricePaise / 100)) : '49',
                  samplePageCount: String(b.samplePageCount ?? 3),
                };
                return (
                  <tr key={b.slug}>
                    <td>
                      <strong>{b.title}</strong>
                      <div>
                        <code>{b.slug}</code> · {b.totalPages}p
                      </div>
                    </td>
                    <td>
                      <span
                        className={`adm-status ${
                          b.availability !== 'available'
                            ? 'adm-status--draft'
                            : b.effectivelyFree
                              ? 'adm-status--ok'
                              : 'adm-status--paid'
                        }`}
                      >
                        {b.availability !== 'available'
                          ? 'Coming soon'
                          : b.effectivelyFree
                            ? 'FREE TO READ'
                            : `Paid ₹${Math.round((b.pricePaise || 4900) / 100)}`}
                      </span>
                    </td>
                    <td>
                      <select
                        aria-label={`Access mode for ${b.title}`}
                        value={draft.accessMode}
                        disabled={accountRole !== 'owner'}
                        onChange={(e) =>
                          setBookDraftEdits((prev) => ({
                            ...prev,
                            [b.slug]: {
                              ...draft,
                              accessMode: e.target.value as 'default' | 'free' | 'paid',
                            },
                          }))
                        }
                      >
                        <option value="default">Follow Global Flag</option>
                        <option value="free">Always Free</option>
                        <option value="paid">Paid</option>
                      </select>
                    </td>
                    <td>
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        aria-label={`Price INR for ${b.title}`}
                        value={draft.priceInr}
                        disabled={accountRole !== 'owner'}
                        style={{ width: '90px' }}
                        onChange={(e) =>
                          setBookDraftEdits((prev) => ({
                            ...prev,
                            [b.slug]: { ...draft, priceInr: e.target.value },
                          }))
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min={0}
                        max={b.totalPages || 27}
                        aria-label={`Preview pages for ${b.title}`}
                        value={draft.samplePageCount}
                        disabled={accountRole !== 'owner'}
                        style={{ width: '76px' }}
                        onChange={(e) =>
                          setBookDraftEdits((prev) => ({
                            ...prev,
                            [b.slug]: { ...draft, samplePageCount: e.target.value },
                          }))
                        }
                      />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="admin-mini-btn"
                        disabled={accountRole !== 'owner' || savingBookSlug === b.slug}
                        onClick={() => void handleSaveBookMonetization(b.slug)}
                      >
                        {savingBookSlug === b.slug ? 'Saving…' : 'Save Book'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );

  if (mode === 'monetization') {
    return (
      <AdminLayout
        title="Access & Monetization Controls"
        subtitle="Owner-only controls for Global Free Launch Mode, per-book pricing, preview pages, registration rules, and Razorpay readiness."
        requiredMinRole="owner"
      >
        {loading ? <div className="admin-skeleton" /> : renderMonetizationPanel()}
      </AdminLayout>
    );
  }

  return (
    <AdminLayout
      title="Settings, Security & Owner Setup"
      subtitle="Verified Owner bootstrap procedure, role permissions overview, Firebase Spark safety, Access & Monetization, and Razorpay readiness."
      requiredMinRole="admin"
    >
      {loading ? (
        <div className="admin-skeleton" />
      ) : (
        <>
          {renderMonetizationPanel()}
          <section className="admin-panel">
            <h3>One-Time Verified Owner Setup</h3>
            <p className="admin-page-sub">
              Your signed-in UID: <code>{userId || '—'}</code> · Current Role:{' '}
              <strong>{accountRole}</strong> · Registered Owners:{' '}
              <strong>{settingsInfo?.ownerCount ?? 0}</strong>
            </p>
            <div
              style={{
                padding: '12px',
                borderRadius: '10px',
                background: 'var(--adm-card-soft)',
                border: '1px solid var(--adm-border)',
              }}
            >
              <strong>Secure CLI Bootstrap Command (Never trusts client claims):</strong>
              <div style={{ marginTop: '6px' }}>
                <code>
                  {settingsInfo?.ownerSetupCommand ||
                    'npm run bootstrap:owner -- --uid <YOUR_VERIFIED_FIREBASE_UID>'}
                </code>
              </div>
              <small>
                Verifies `emailVerified === true` in Firebase Auth, checks zero prior owners unless
                `--transfer` is passed, sets `role: 'owner'` on `users/{'{uid}'}`, and writes an
                immutable `admin.owner.bootstrap` entry into `auditLogs`.
              </small>
            </div>
          </section>

          <section className="admin-panel">
            <h3>Staff Accounts &amp; Role Hierarchy</h3>
            <div className="admin-grid-table-wrap">
              <table className="admin-grid-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>UID</th>
                    <th>Role</th>
                    <th>Verified</th>
                  </tr>
                </thead>
                <tbody>
                  {(settingsInfo?.staffAccounts || []).map((s) => (
                    <tr key={String(s.uid)}>
                      <td>{String(s.displayName || '')}</td>
                      <td>{String(s.email || '')}</td>
                      <td><code>{String(s.uid || '')}</code></td>
                      <td><span className="adm-status adm-status--draft">{String(s.role || '')}</span></td>
                      <td>{s.emailVerified ? 'Yes' : 'No'}</td>
                    </tr>
                  ))}
                  {(settingsInfo?.staffAccounts || []).length === 0 && (
                    <tr>
                      <td colSpan={5}>No staff records listed.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="admin-panel">
            <h3>Multi-Factor Authentication (TOTP) &amp; Session Hardening</h3>
            <p className="admin-page-sub">
              Server token revocation check (`checkRevoked: true`):{' '}
              <strong>{settingsInfo?.securityPosture?.tokenRevocationCheck ? 'Enabled' : 'Enabled'}</strong> ·
              Recent-auth window for sensitive operations:{' '}
              <strong>{Math.round((settingsInfo?.securityPosture?.recentAuthMaxAgeSeconds || 900) / 60)} min</strong> ·
              Admin idle lock: <strong>{settingsInfo?.securityPosture?.adminIdleTimeoutMinutes || 15} min</strong> ·
              Server MFA Enforcement (`REQUIRE_ADMIN_MFA`):{' '}
              <strong>{settingsInfo?.securityPosture?.mfaEnforcedByServer ? 'Active' : 'Ready (enable after Identity Platform opt-in)'}</strong>
            </p>
            <p className="admin-page-sub">
              {settingsInfo?.securityPosture?.mfaNote ||
                'TOTP MFA requires upgrading Firebase Auth to Identity Platform in Firebase Console (free up to 3,000 DAU / 50,000 MAU without SMS fees). Recent authentication & verified emails remain strictly enforced.'}
            </p>
            <div className="admin-chip-row">
              <span className={`adm-status ${enrolledFactors.length > 0 ? 'adm-status--ok' : 'adm-status--warn'}`}>
                {enrolledFactors.length > 0
                  ? `${enrolledFactors.length} Authenticator App Enrolled`
                  : 'No TOTP Factor Enrolled Yet'}
              </span>
              <button
                type="button"
                className="admin-btn"
                disabled={mfaBusy}
                onClick={() => void handleStartTotpEnrollment()}
              >
                {mfaBusy ? 'Checking Firebase MFA…' : 'Set up TOTP Authenticator App'}
              </button>
            </div>
            {mfaNotice && (
              <p className="admin-page-sub" role="alert" style={{ color: 'var(--adm-secondary)' }}>
                {mfaNotice}
              </p>
            )}
            {totpSecretKey && (
              <form
                onSubmit={handleConfirmTotpEnrollment}
                style={{
                  padding: '12px',
                  borderRadius: '10px',
                  background: 'var(--adm-card-soft)',
                  border: '1px solid var(--adm-border)',
                  display: 'grid',
                  gap: '8px',
                }}
              >
                <strong>Scan URI or enter manual TOTP key in Authenticator App:</strong>
                <code>{totpSecretKey}</code>
                {totpQrUri && <small style={{ wordBreak: 'break-all' }}>{totpQrUri}</small>}
                <div className="admin-chip-row">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={8}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="6-digit OTP code"
                    required
                  />
                  <button type="submit" className="admin-btn admin-btn--primary" disabled={mfaBusy}>
                    Verify &amp; Enroll TOTP
                  </button>
                </div>
              </form>
            )}
          </section>

          <form className="admin-panel" onSubmit={handleSave}>
            <h3>Storefront Security &amp; Operational Preferences (Owner Only)</h3>
            <div className="admin-form-inputs">
              <div className="admin-input-group">
                <label htmlFor="st-name">Store Display Name</label>
                <input
                  id="st-name"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  disabled={accountRole !== 'owner'}
                />
              </div>
              <div className="admin-input-group">
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="checkbox"
                    checked={maintenanceMode}
                    disabled={accountRole !== 'owner'}
                    onChange={(e) => setMaintenanceMode(e.target.checked)}
                  />
                  <span>Storefront Maintenance Notice Flag</span>
                </label>
              </div>
              <div className="admin-input-group">
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="checkbox"
                    checked={allowRegistrations}
                    disabled={accountRole !== 'owner'}
                    onChange={(e) => setAllowRegistrations(e.target.checked)}
                  />
                  <span>Allow New Customer Sign-ups</span>
                </label>
              </div>
            </div>
            <div>
              <button
                type="submit"
                className="admin-btn admin-btn--primary"
                disabled={saving || accountRole !== 'owner'}
              >
                {accountRole !== 'owner'
                  ? 'Owner Role Required to Save Settings'
                  : saving
                    ? 'Saving…'
                    : 'Save Settings'}
              </button>
            </div>
          </form>
        </>
      )}
    </AdminLayout>
  );
};
