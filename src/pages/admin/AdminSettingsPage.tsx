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
  mode?: 'settings' | 'audit-logs';
}

export const AdminSettingsPage: React.FC<AdminSettingsPageProps> = ({ mode = 'settings' }) => {
  const { withAdminAuth, userId, accountRole, showToast } = useStore();
  const [loading, setLoading] = useState(true);

  const [settingsInfo, setSettingsInfo] = useState<{
    ownerCount: number;
    ownerSetupPending: boolean;
    ownerSetupCommand: string;
    staffAccounts: Array<Record<string, unknown>>;
    settings: Record<string, unknown>;
    razorpayStatus: { configured: boolean; webhookConfigured: boolean; mode: string };
  } | null>(null);

  const [storeName, setStoreName] = useState('Chitrayan · चित्रायन');
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [allowRegistrations, setAllowRegistrations] = useState(true);
  const [saving, setSaving] = useState(false);

  const [logs, setLogs] = useState<Array<Record<string, unknown>>>([]);
  const [logFilter, setLogFilter] = useState('');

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
    } else {
      showToast(res.message);
    }
  }, [withAdminAuth, mode, logFilter, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await withAdminAuth((t) =>
      adminSaveSettings(t, {
        storeName,
        maintenanceMode,
        allowNewRegistrations: allowRegistrations,
      }),
    );
    setSaving(false);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast('Store & security settings saved.');
    await load();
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
                    <th>Action</th>
                    <th>Actor UID</th>
                    <th>Target</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={String(l.id)}>
                      <td>{String(l.createdAt || '').slice(0, 19).replace('T', ' ')}</td>
                      <td><code>{String(l.action || '')}</code></td>
                      <td><code>{String(l.actorUid || '')}</code></td>
                      <td>
                        {String(l.targetCollection || '')}/{String(l.targetId || '')}
                      </td>
                      <td>
                        <code>{JSON.stringify(l.details || {}).slice(0, 120)}</code>
                      </td>
                    </tr>
                  ))}
                  {logs.length === 0 && (
                    <tr>
                      <td colSpan={5}>No audit logs found.</td>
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

  return (
    <AdminLayout
      title="Settings, Security & Owner Setup"
      subtitle="Verified Owner bootstrap procedure, role permissions overview, Firebase Spark safety, and Razorpay readiness."
      requiredMinRole="admin"
    >
      {loading ? (
        <div className="admin-skeleton" />
      ) : (
        <>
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
