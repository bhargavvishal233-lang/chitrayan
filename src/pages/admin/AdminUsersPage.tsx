import React, { useCallback, useEffect, useState } from 'react';
import { useStore } from '../../state/storeContext';
import type { AccountRole } from '../../lib/backendApi';
import {
  adminGetUserDetail,
  adminGetUsers,
  adminUpdateUser,
  adminUserPostAction,
  exportRowsToCsv,
} from '../../lib/adminApi';
import { formatInrFromPaise } from '../../utils/currency';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { Dialog } from '../../components/Dialog';

export const AdminUsersPage: React.FC = () => {
  const { userId, accountRole, withAdminAuth, showToast } = useStore();
  const [users, setUsers] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [detailUid, setDetailUid] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<{
    user: Record<string, unknown>;
    entitlements: Array<Record<string, unknown>>;
    orders: Array<Record<string, unknown>>;
    readingProgress: Array<Record<string, unknown>>;
    bookmarksCount: number;
    wishlistCount: number;
  } | null>(null);

  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await withAdminAuth((token) =>
      adminGetUsers(token, { q, role: roleFilter, status: statusFilter }),
    );
    setLoading(false);
    if (res.ok) {
      setUsers(res.users);
    } else {
      showToast(res.message);
    }
  }, [withAdminAuth, q, roleFilter, statusFilter, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const openDetail = async (targetUid: string) => {
    setDetailUid(targetUid);
    setDetailData(null);
    const res = await withAdminAuth((token) => adminGetUserDetail(token, targetUid));
    if (res.ok) {
      setDetailData(res);
    } else {
      showToast(res.message);
    }
  };

  const handleToggleDisable = (targetUid: string, nextDisabled: boolean, email: string) => {
    setConfirmAction({
      title: nextDisabled ? 'Disable user account?' : 'Restore user account?',
      message: `${nextDisabled ? 'Disable' : 'Restore'} ${email || targetUid}? Firebase Auth sessions are revoked immediately when disabled.`,
      onConfirm: async () => {
        const res = await withAdminAuth((token) =>
          adminUpdateUser(token, { targetUid, disabled: nextDisabled }),
        );
        if (!res.ok) {
          showToast(res.message);
          return;
        }
        showToast(nextDisabled ? 'Account disabled.' : 'Account restored.');
        await load();
      },
    });
  };

  const handleRoleChange = (targetUid: string, nextRole: AccountRole, email: string) => {
    setConfirmAction({
      title: `Change role to "${nextRole.replace('_', ' ')}"?`,
      message: `Assign role "${nextRole}" to ${email || targetUid}? Only the Store Owner can modify administrator/staff roles.`,
      onConfirm: async () => {
        const res = await withAdminAuth((token) =>
          adminUpdateUser(token, { targetUid, role: nextRole }),
        );
        if (!res.ok) {
          showToast(res.message);
          return;
        }
        showToast(`Updated role for ${email || targetUid} to ${nextRole}.`);
        await load();
      },
    });
  };

  const handleSendPasswordReset = (targetUid: string, email: string) => {
    setConfirmAction({
      title: 'Send Firebase password reset?',
      message: `Trigger password reset email for ${email || targetUid}?`,
      onConfirm: async () => {
        const res = await withAdminAuth((token) =>
          adminUserPostAction(token, { action: 'send_password_reset', targetUid }),
        );
        if (!res.ok) {
          showToast(res.message);
          return;
        }
        showToast(res.message || 'Reset triggered.');
      },
    });
  };

  const handleRevokeSessions = (targetUid: string, email: string) => {
    setConfirmAction({
      title: 'Revoke all active sessions?',
      message: `Immediately revoke Firebase refresh tokens for ${email || targetUid}? Next API calls will require fresh login.`,
      onConfirm: async () => {
        const res = await withAdminAuth((token) =>
          adminUserPostAction(token, { action: 'revoke_sessions', targetUid }),
        );
        if (!res.ok) {
          showToast(res.message);
          return;
        }
        showToast(res.message || 'Sessions revoked immediately.');
      },
    });
  };

  return (
    <AdminLayout
      title="Customers & Staff Permissions"
      subtitle="Search registered users, inspect purchase/reading history, manage account status, and configure Owner-only staff roles."
      requiredMinRole="admin"
      actions={
        <button
          type="button"
          className="admin-btn"
          onClick={() =>
            exportRowsToCsv(
              `chitrayan-users-${new Date().toISOString().slice(0, 10)}.csv`,
              users.map((u) => ({
                uid: u.uid,
                name: u.displayName,
                email: u.email,
                verified: u.emailVerified,
                role: u.role,
                disabled: u.disabled,
                purchasedBooksCount: u.purchasedBooksCount,
                ordersCount: u.ordersCount,
                registeredAt: u.createdAt,
                lastLoginAt: u.lastLoginAt,
              })),
            )
          }
        >
          Export Users CSV
        </button>
      }
    >
      <div className="admin-panel">
        <div className="admin-toolbar">
          <div className="admin-chip-row">
            {(['all', 'owner', 'admin', 'content_editor', 'reader'] as const).map((r) => (
              <button
                key={r}
                type="button"
                className={`admin-chip ${roleFilter === r ? 'is-active' : ''}`}
                onClick={() => setRoleFilter(r)}
              >
                {r.replace('_', ' ')}
              </button>
            ))}
          </div>
          <div className="admin-chip-row">
            {(['all', 'active', 'disabled', 'verified', 'unverified'] as const).map((st) => (
              <button
                key={st}
                type="button"
                className={`admin-chip ${statusFilter === st ? 'is-active' : ''}`}
                onClick={() => setStatusFilter(st)}
              >
                {st}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search UID, name, email…"
            style={{
              padding: '7px 12px',
              borderRadius: '8px',
              border: '1.2px solid var(--adm-border)',
              background: 'var(--adm-bg)',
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
                  <th>User</th>
                  <th>UID</th>
                  <th>Verified</th>
                  <th>Library / Orders</th>
                  <th>Last Login</th>
                  <th>Role</th>
                  <th>Status &amp; Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const uid = String(u.uid || u.id);
                  const role = String(u.role || 'reader') as AccountRole;
                  const disabled = Boolean(u.disabled);
                  const email = String(u.email || '');
                  const isSelf = uid === userId;
                  return (
                    <tr key={uid}>
                      <td>
                        <strong>{String(u.displayName || 'Reader')}</strong>
                        <div>
                          <small>{email || '—'}</small>
                        </div>
                      </td>
                      <td>
                        <code title={uid}>{uid.slice(0, 12)}…</code>
                      </td>
                      <td>
                        <span className={`adm-status ${u.emailVerified ? 'adm-status--ok' : 'adm-status--warn'}`}>
                          {u.emailVerified ? 'Verified' : 'Unverified'}
                        </span>
                      </td>
                      <td>
                        {String(u.purchasedBooksCount || 0)} owned · {String(u.ordersCount || 0)} orders
                        <br />
                        <small>{String(u.activeReadingCount || 0)} active read(s)</small>
                      </td>
                      <td>{String(u.lastLoginAt || '').slice(0, 10) || '—'}</td>
                      <td>
                        {accountRole === 'owner' && !isSelf ? (
                          <select
                            aria-label={`Role for ${email || uid}`}
                            value={role}
                            onChange={(e) => handleRoleChange(uid, e.target.value as AccountRole, email)}
                          >
                            <option value="reader">reader</option>
                            <option value="content_editor">content_editor</option>
                            <option value="admin">admin</option>
                            <option value="owner">owner</option>
                          </select>
                        ) : (
                          <span className="adm-status adm-status--draft">{role}</span>
                        )}
                      </td>
                      <td>
                        <div className="admin-chip-row">
                          <button type="button" className="admin-mini-btn" onClick={() => void openDetail(uid)}>
                            Profile
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              className="admin-mini-btn"
                              onClick={() => handleToggleDisable(uid, !disabled, email)}
                            >
                              {disabled ? 'Restore' : 'Disable'}
                            </button>
                          )}
                          {email && (
                            <button
                              type="button"
                              className="admin-mini-btn"
                              onClick={() => handleSendPasswordReset(uid, email)}
                            >
                              Reset Password
                            </button>
                          )}
                          {!isSelf && (
                            <button
                              type="button"
                              className="admin-mini-btn"
                              onClick={() => handleRevokeSessions(uid, email)}
                            >
                              Revoke Sessions
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {users.length === 0 && (
                  <tr>
                    <td colSpan={7}>No registered users match your filters.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Dialog
        open={detailUid !== null}
        onClose={() => setDetailUid(null)}
        title={`User Profile · ${String(detailData?.user?.displayName || detailUid || '')}`}
        maxWidth="680px"
      >
        {!detailData ? (
          <div className="admin-skeleton" />
        ) : (
          <div style={{ display: 'grid', gap: '12px', fontSize: '0.88rem' }}>
            <div>
              <strong>UID:</strong> <code>{String(detailData.user.uid || detailUid)}</code> ·{' '}
              <strong>Email:</strong> {String(detailData.user.email || '—')} ·{' '}
              <strong>Wishlist:</strong> {detailData.wishlistCount} ·{' '}
              <strong>Bookmarks:</strong> {detailData.bookmarksCount}
            </div>
            <div>
              <strong>Owned Entitlements ({detailData.entitlements.length}):</strong>{' '}
              {detailData.entitlements
                .map((e) => `${String(e.bookSlug)} (${String(e.status)})`)
                .join(', ') || 'None'}
            </div>
            <div>
              <strong>Orders ({detailData.orders.length}):</strong>
              <ul>
                {detailData.orders.map((o) => (
                  <li key={String(o.id)}>
                    <code>{String(o.id).slice(0, 10)}</code> — {String(o.bookTitle)} (
                    {formatInrFromPaise(Number(o.amountPaise || 0))}, {String(o.status)})
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <strong>Reading Progress:</strong>{' '}
              {detailData.readingProgress
                .map((r) => `${String(r.bookSlug)}: page ${String(r.lastPage)}/${String(r.totalPages)}`)
                .join(', ') || 'No reading sessions yet'}
            </div>
          </div>
        )}
      </Dialog>

      <Dialog
        open={confirmAction !== null}
        onClose={() => setConfirmAction(null)}
        title={confirmAction?.title || 'Confirm action'}
        maxWidth="460px"
      >
        {confirmAction && (
          <div style={{ display: 'grid', gap: '14px' }}>
            <p>{confirmAction.message}</p>
            <div className="admin-chip-row">
              <button
                type="button"
                className="admin-btn admin-btn--primary"
                onClick={() => {
                  const fn = confirmAction.onConfirm;
                  setConfirmAction(null);
                  void fn();
                }}
              >
                Confirm
              </button>
              <button type="button" className="admin-btn" onClick={() => setConfirmAction(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </AdminLayout>
  );
};
