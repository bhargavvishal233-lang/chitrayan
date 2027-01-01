import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../../state/storeContext';
import type { AdminOverviewSuccess } from '../../lib/backendApi';
import { adminFetchOverview, type DateRangePreset } from '../../lib/adminApi';
import { formatInrFromPaise } from '../../utils/currency';
import { AdminLayout } from '../../components/admin/AdminLayout';
import {
  ConversionFunnelChart,
  HorizontalMetricBars,
  RevenueSeriesChart,
} from '../../components/admin/AdminCharts';

interface AdminOverviewPageProps {
  mode?: 'overview' | 'analytics';
}

export const AdminOverviewPage: React.FC<AdminOverviewPageProps> = ({ mode = 'overview' }) => {
  const { withAdminAuth } = useStore();
  const [range, setRange] = useState<DateRangePreset>('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [data, setData] = useState<AdminOverviewSuccess | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setErrorMsg(null);
      const res = await withAdminAuth((token) =>
        adminFetchOverview(token, { range, from: customFrom, to: customTo }, signal),
      );
      if (signal?.aborted) return;
      setLoading(false);
      if (res.ok) {
        setData(res);
      } else {
        setErrorMsg(res.message);
      }
    },
    [withAdminAuth, range, customFrom, customTo],
  );

  useEffect(() => {
    const ac = new AbortController();
    void load(ac.signal);
    return () => ac.abort();
  }, [load]);

  const stats = data?.stats;
  const charts = data?.charts;
  const booksTitleMap = new Map(
    (data?.books || []).map((b) => [String(b.slug || b.id), String(b.title || b.id)]),
  );

  const dateFilterControls = (
    <div className="admin-chip-row" role="group" aria-label="Analytics date filter">
      {(
        [
          ['today', 'Today'],
          ['7d', 'Last 7 days'],
          ['30d', 'Last 30 days'],
          ['90d', 'Last 90 days'],
          ['all', 'All time'],
          ['custom', 'Custom'],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          className={`admin-chip ${range === id ? 'is-active' : ''}`}
          onClick={() => setRange(id)}
        >
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <AdminLayout
      title={mode === 'analytics' ? 'Conversion & Reading Analytics' : 'Store Operations Overview'}
      subtitle="Live Firestore metrics & aggregated daily events — zero mock or placeholder figures."
      actions={dateFilterControls}
    >
      {range === 'custom' && (
        <div className="admin-panel">
          <div className="admin-form-inputs">
            <div className="admin-input-group">
              <label htmlFor="adm-from">From date</label>
              <input
                id="adm-from"
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
              />
            </div>
            <div className="admin-input-group">
              <label htmlFor="adm-to">To date</label>
              <input
                id="adm-to"
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <button type="button" className="admin-btn admin-btn--primary" onClick={() => void load()}>
                Apply custom range
              </button>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="admin-kpi-grid" aria-label="Loading analytics skeletons">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="admin-skeleton" />
          ))}
        </div>
      ) : errorMsg ? (
        <div className="admin-panel" role="alert">
          <strong>Unable to load live metrics</strong>
          <p className="admin-page-sub">{errorMsg}</p>
          <div>
            <button type="button" className="admin-btn admin-btn--primary" onClick={() => void load()}>
              Retry loading overview
            </button>
          </div>
        </div>
      ) : stats && charts ? (
        <>
          <section className="admin-kpi-grid" aria-label="Key store metrics">
            <div className="admin-kpi-card">
              <span className="admin-kpi-card__label">Total Registered Users</span>
              <span className="admin-kpi-card__value">{stats.usersCount}</span>
              <span className="admin-kpi-card__hint">Active readers: {stats.activeReadersCount ?? 0}</span>
            </div>
            <div className="admin-kpi-card">
              <span className="admin-kpi-card__label">Published Books</span>
              <span className="admin-kpi-card__value">
                {stats.publishedBooksCount ?? stats.booksCount} / {stats.booksCount}
              </span>
              <span className="admin-kpi-card__hint">Live in public catalogue</span>
            </div>
            <div className="admin-kpi-card">
              <span className="admin-kpi-card__label">Successful Orders</span>
              <span className="admin-kpi-card__value">{stats.paidOrdersCount}</span>
              <span className="admin-kpi-card__hint">Pending payments: {stats.pendingOrdersCount}</span>
            </div>
            <div className="admin-kpi-card">
              <span className="admin-kpi-card__label">Gross Revenue</span>
              <span className="admin-kpi-card__value">
                {formatInrFromPaise(stats.grossRevenuePaise)}
              </span>
              <span className="admin-kpi-card__hint">Selected date window</span>
            </div>
            <div className="admin-kpi-card">
              <span className="admin-kpi-card__label">Net Revenue (After Refunds)</span>
              <span className="admin-kpi-card__value">
                {formatInrFromPaise(stats.netRevenuePaise)}
              </span>
              <span className="admin-kpi-card__hint">
                Refunded: {formatInrFromPaise(stats.refundedAmountPaise)}
              </span>
            </div>
            <div className="admin-kpi-card">
              <span className="admin-kpi-card__label">Today’s Revenue</span>
              <span className="admin-kpi-card__value">
                {formatInrFromPaise(stats.todayRevenuePaise ?? 0)}
              </span>
              <span className="admin-kpi-card__hint">
                This month: {formatInrFromPaise(stats.monthlyRevenuePaise ?? 0)}
              </span>
            </div>
            <div className="admin-kpi-card">
              <span className="admin-kpi-card__label">Total Wishlists</span>
              <span className="admin-kpi-card__value">{stats.totalWishlists ?? 0}</span>
              <span className="admin-kpi-card__hint">Bookmarks: {stats.totalBookmarksSaved}</span>
            </div>
            <div className="admin-kpi-card">
              <span className="admin-kpi-card__label">Completion Rate</span>
              <span className="admin-kpi-card__value">{stats.readingCompletionRatePct ?? 0}%</span>
              <span className="admin-kpi-card__hint">Readers reaching final page</span>
            </div>
          </section>

          <section className="admin-two-col">
            <RevenueSeriesChart
              daily={charts.dailySales}
              weekly={charts.weeklySales}
              monthly={charts.monthlyRevenue}
            />
            <ConversionFunnelChart funnel={charts.funnel} />
          </section>

          <section className="admin-two-col">
            <HorizontalMetricBars
              title="Best-Selling Books"
              items={charts.bestSellingBooks.map((b) => ({
                id: b.bookId,
                label: b.title,
                value: b.revenuePaise || b.ordersCount,
                displayValue: `${formatInrFromPaise(b.revenuePaise)} · ${b.ordersCount} orders`,
              }))}
              emptyMessage="No completed paid orders recorded in this period."
            />

            <HorizontalMetricBars
              title="Reader Growth (Registrations)"
              items={charts.readerGrowth.slice(-10).map((g) => ({
                id: g.day,
                label: g.day,
                value: g.count,
                displayValue: `${g.count} sign-up(s)`,
                accent: '#A64B2A',
              }))}
              emptyMessage="No new user registrations recorded in this date window."
            />
          </section>

          <section className="admin-two-col">
            <HorizontalMetricBars
              title="Reading Completion & Popularity"
              items={(data.readingAnalytics || []).map((r) => ({
                id: r.bookId,
                label: booksTitleMap.get(r.bookId) || r.bookId,
                value: r.activeReaders,
                displayValue: `${r.activeReaders} reader(s) · avg p.${r.averagePage} · ${r.completionRatePct ?? 0}% done`,
                accent: '#4F6E2A',
              }))}
              emptyMessage="No entitled reading progress saved yet."
            />

            <div className="admin-panel">
              <div className="admin-chart-head">
                <h3>Recently Registered Users</h3>
                <Link to="/admin/users" className="admin-mini-btn">
                  All users
                </Link>
              </div>
              <div className="admin-grid-table-wrap">
                <table className="admin-grid-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Role</th>
                      <th>Registered</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.recentUsers || []).map((u) => (
                      <tr key={String(u.uid || u.id)}>
                        <td>
                          <strong>{String(u.displayName || 'Reader')}</strong>
                          <br />
                          <small>{String(u.email || '')}</small>
                        </td>
                        <td>
                          <span className="adm-status adm-status--draft">{String(u.role || 'reader')}</span>
                        </td>
                        <td>{String(u.createdAt || '').slice(0, 10) || '—'}</td>
                      </tr>
                    ))}
                    {(data.recentUsers || []).length === 0 && (
                      <tr>
                        <td colSpan={3}>
                          {data.viewerRole === 'content_editor'
                            ? 'Customer accounts hidden for Content Editor role.'
                            : 'No registered users yet.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {data.viewerRole !== 'content_editor' && (
            <section className="admin-panel">
              <div className="admin-chart-head">
                <h3>Recent Transactions</h3>
                <Link to="/admin/orders" className="admin-mini-btn">
                  Full order ledger
                </Link>
              </div>
              <div className="admin-grid-table-wrap">
                <table className="admin-grid-table">
                  <thead>
                    <tr>
                      <th>Order ID</th>
                      <th>Book</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.orders.slice(0, 8).map((o) => {
                      const st = String(o.status || 'pending');
                      return (
                        <tr key={String(o.id)}>
                          <td><code>{String(o.id).slice(0, 12)}</code></td>
                          <td>{String(o.bookTitle || o.bookSlug || '')}</td>
                          <td>{formatInrFromPaise(Number(o.amountPaise || 0))}</td>
                          <td><span className={`adm-status adm-status--${st}`}>{st}</span></td>
                          <td>{String(o.createdAt || '').slice(0, 19).replace('T', ' ')}</td>
                        </tr>
                      );
                    })}
                    {data.orders.length === 0 && (
                      <tr>
                        <td colSpan={5}>No orders recorded yet.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      ) : null}
    </AdminLayout>
  );
};
