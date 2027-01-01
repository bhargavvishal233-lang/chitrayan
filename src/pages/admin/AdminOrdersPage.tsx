import React, { useCallback, useEffect, useState } from 'react';
import { useStore } from '../../state/storeContext';
import {
  adminGetOrderDetail,
  adminGetOrders,
  adminOrderAction,
  exportRowsToCsv,
} from '../../lib/adminApi';
import { formatInrFromPaise } from '../../utils/currency';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { Dialog } from '../../components/Dialog';

interface AdminOrdersPageProps {
  mode?: 'orders' | 'payments';
}

export const AdminOrdersPage: React.FC<AdminOrdersPageProps> = ({ mode = 'orders' }) => {
  const { withAdminAuth, backendHealth, accountRole, showToast } = useStore();
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [q, setQ] = useState('');

  const [detailOrderId, setDetailOrderId] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<{
    order: Record<string, unknown>;
    customer: Record<string, unknown> | null;
    events: Array<Record<string, unknown>>;
  } | null>(null);

  const [refundOrder, setRefundOrder] = useState<{ id: string; bookTitle: string; amountPaise: number } | null>(null);
  const [refundReason, setRefundReason] = useState('Customer requested verified refund');

  const load = useCallback(async () => {
    setLoading(true);
    const res = await withAdminAuth((token) =>
      adminGetOrders(token, { status: statusFilter, q }),
    );
    setLoading(false);
    if (res.ok) {
      setOrders(res.orders);
    } else {
      showToast(res.message);
    }
  }, [withAdminAuth, statusFilter, q, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const inspectOrder = async (orderId: string) => {
    setDetailOrderId(orderId);
    setDetailData(null);
    const res = await withAdminAuth((token) => adminGetOrderDetail(token, orderId));
    if (res.ok) {
      setDetailData(res);
    } else {
      showToast(res.message);
    }
  };

  const handleReconcile = async (orderId: string) => {
    const res = await withAdminAuth((token) =>
      adminOrderAction(token, { action: 'reconcile', orderId }),
    );
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast(`Order ${orderId.slice(0, 8)} reconciled cleanly: ${res.status}`);
    await load();
  };

  const handleConfirmRefund = async () => {
    if (!refundOrder) return;
    const res = await withAdminAuth((token) =>
      adminOrderAction(token, { action: 'refund', orderId: refundOrder.id, reason: refundReason }),
    );
    setRefundOrder(null);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast('Verified Razorpay refund processed and book access revoked.');
    await load();
  };

  return (
    <AdminLayout
      title={mode === 'payments' ? 'Payments, Reconciliation & Refunds' : 'Orders & Transaction Reports'}
      subtitle="Server-verified payment records only — Razorpay checkout & refunds remain safely disabled until Test credentials are configured."
      requiredMinRole="admin"
      actions={
        <button
          type="button"
          className="admin-btn"
          onClick={() =>
            exportRowsToCsv(
              `chitrayan-orders-${new Date().toISOString().slice(0, 10)}.csv`,
              orders.map((o) => ({
                orderId: o.id,
                uid: o.uid,
                customerName: o.customerName,
                customerEmail: o.customerEmail,
                bookSlug: o.bookSlug,
                bookTitle: o.bookTitle,
                amountPaise: o.amountPaise,
                couponCode: o.couponCode || '',
                status: o.status,
                providerOrderId: o.providerOrderId || '',
                providerPaymentId: o.providerPaymentId || '',
                createdAt: o.createdAt,
                paidAt: o.paidAt || '',
                refundedAt: o.refundedAt || '',
              })),
            )
          }
        >
          Export Orders CSV
        </button>
      }
    >
      {!backendHealth.razorpayConfigured && (
        <div className="admin-panel" style={{ borderColor: 'var(--adm-primary)' }}>
          <div className="admin-toolbar">
            <div>
              <strong>Razorpay Test Mode Not Yet Configured</strong>
              <p className="admin-page-sub">
                Live capture checks and gateway refunds require `RAZORPAY_KEY_ID` &amp;
                `RAZORPAY_KEY_SECRET`. Arbitrary payment status overrides are disabled on the server.
              </p>
            </div>
            <span className="adm-status adm-status--warn">Safe Disabled Mode (503)</span>
          </div>
        </div>
      )}

      <div className="admin-panel">
        <div className="admin-toolbar">
          <div className="admin-chip-row">
            {(['all', 'paid', 'pending', 'failed', 'cancelled', 'refunded', 'disputed'] as const).map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  className={`admin-chip ${statusFilter === st ? 'is-active' : ''}`}
                  onClick={() => setStatusFilter(st)}
                >
                  {st}
                </button>
              ),
            )}
          </div>

          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Order ID, Razorpay ref, email…"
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
                  <th>Order ID</th>
                  <th>Customer</th>
                  <th>Book Purchased</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Razorpay Ref</th>
                  <th>Date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => {
                  const oid = String(o.id);
                  const st = String(o.status || 'pending');
                  return (
                    <tr key={oid}>
                      <td><code>{oid.slice(0, 12)}</code></td>
                      <td>
                        <strong>{String(o.customerName || 'Reader')}</strong>
                        <br />
                        <small>{String(o.customerEmail || o.uid || '')}</small>
                      </td>
                      <td>{String(o.bookTitle || o.bookSlug || '')}</td>
                      <td>
                        {formatInrFromPaise(Number(o.amountPaise || 0))}
                        {o.couponCode ? (
                          <div>
                            <small>Coupon: {String(o.couponCode)}</small>
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <span className={`adm-status adm-status--${st}`}>{st}</span>
                      </td>
                      <td>
                        <code>{String(o.providerPaymentId || o.providerOrderId || '—')}</code>
                      </td>
                      <td>{String(o.createdAt || '').slice(0, 16).replace('T', ' ')}</td>
                      <td>
                        <div className="admin-chip-row">
                          <button
                            type="button"
                            className="admin-mini-btn"
                            onClick={() => void inspectOrder(oid)}
                          >
                            Details
                          </button>
                          <button
                            type="button"
                            className="admin-mini-btn"
                            onClick={() => void handleReconcile(oid)}
                          >
                            Reconcile
                          </button>
                          {st === 'paid' && accountRole === 'owner' && (
                            <button
                              type="button"
                              className="admin-mini-btn"
                              onClick={() =>
                                setRefundOrder({
                                  id: oid,
                                  bookTitle: String(o.bookTitle || o.bookSlug),
                                  amountPaise: Number(o.amountPaise || 0),
                                })
                              }
                            >
                              Refund
                            </button>
                          )}
                          {st === 'paid' && accountRole !== 'owner' && (
                            <span className="adm-status adm-status--draft" title="Refunds require Store Owner authorization + fresh sign-in">
                              Owner-only refund
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {orders.length === 0 && (
                  <tr>
                    <td colSpan={8}>No orders match your filters yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Dialog
        open={detailOrderId !== null}
        onClose={() => setDetailOrderId(null)}
        title={`Order Details · ${detailOrderId?.slice(0, 12) || ''}`}
        maxWidth="640px"
      >
        {!detailData ? (
          <div className="admin-skeleton" />
        ) : (
          <div style={{ display: 'grid', gap: '10px', fontSize: '0.88rem' }}>
            <div>
              <strong>Customer:</strong> {String(detailData.customer?.displayName || 'Reader')} (
              {String(detailData.customer?.email || detailData.order.uid)})
            </div>
            <div>
              <strong>Book:</strong> {String(detailData.order.bookTitle)} ·{' '}
              <strong>Amount:</strong> {formatInrFromPaise(Number(detailData.order.amountPaise || 0))} ·{' '}
              <strong>Status:</strong> {String(detailData.order.status)}
            </div>
            <div>
              <strong>Payment Events ({detailData.events.length}):</strong>
              <ul>
                {detailData.events.map((ev) => (
                  <li key={String(ev.id)}>
                    <code>{String(ev.eventType)}</code> ({String(ev.source)} · {String(ev.createdAt)})
                  </li>
                ))}
                {detailData.events.length === 0 && <li>No webhook or verification events recorded.</li>}
              </ul>
            </div>
          </div>
        )}
      </Dialog>

      <Dialog
        open={refundOrder !== null}
        onClose={() => setRefundOrder(null)}
        title={`Verified Refund · ${refundOrder?.bookTitle || ''}`}
        maxWidth="460px"
      >
        {refundOrder && (
          <div style={{ display: 'grid', gap: '12px' }}>
            <p>
              Issue gateway refund for{' '}
              <strong>{formatInrFromPaise(refundOrder.amountPaise)}</strong> and immediately revoke
              entitlement?
            </p>
            <div className="admin-input-group">
              <label htmlFor="ref-reason">Refund reason</label>
              <input
                id="ref-reason"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
              />
            </div>
            <div className="admin-chip-row">
              <button type="button" className="admin-btn admin-btn--danger" onClick={handleConfirmRefund}>
                Execute Verified Refund
              </button>
              <button type="button" className="admin-btn" onClick={() => setRefundOrder(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </AdminLayout>
  );
};
