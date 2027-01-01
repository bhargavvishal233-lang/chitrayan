import React, { useState } from 'react';
import { formatInrFromPaise } from '../../utils/currency';

export interface TimeSeriesPoint {
  label: string;
  count: number;
  revenuePaise?: number;
}

export const RevenueSeriesChart: React.FC<{
  daily: Array<{ day: string; salesCount: number; revenuePaise: number }>;
  weekly: Array<{ week: string; salesCount: number; revenuePaise: number }>;
  monthly: Array<{ month: string; salesCount: number; revenuePaise: number }>;
}> = ({ daily, weekly, monthly }) => {
  const [granularity, setGranularity] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const points: TimeSeriesPoint[] =
    granularity === 'daily'
      ? (daily || []).map((d) => ({ label: d.day || '', count: d.salesCount || 0, revenuePaise: d.revenuePaise || 0 }))
      : granularity === 'weekly'
        ? (weekly || []).map((w) => ({ label: w.week || '', count: w.salesCount || 0, revenuePaise: w.revenuePaise || 0 }))
        : (monthly || []).map((m) => ({ label: m.month || '', count: m.salesCount || 0, revenuePaise: m.revenuePaise || 0 }));

  const maxRev = Math.max(100, ...points.map((p) => p.revenuePaise ?? 0));
  const hovered = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className="admin-chart-card">
      <div className="admin-chart-head">
        <h3>Sales &amp; Revenue Trend</h3>
        <div className="admin-chip-row" role="group" aria-label="Revenue chart granularity">
          {(['daily', 'weekly', 'monthly'] as const).map((g) => (
            <button
              key={g}
              type="button"
              className={`admin-chip ${granularity === g ? 'is-active' : ''}`}
              onClick={() => {
                setGranularity(g);
                setHoverIdx(null);
              }}
            >
              {g === 'daily' ? 'Daily' : g === 'weekly' ? 'Weekly' : 'Monthly'}
            </button>
          ))}
        </div>
      </div>

      {points.length === 0 ? (
        <p className="admin-page-sub">
          No paid transactions recorded in this date window yet (real Firestore data only).
        </p>
      ) : (
        <>
          <svg
            viewBox="0 0 560 180"
            style={{ width: '100%', height: 'auto' }}
            role="img"
            aria-label={`${granularity} sales revenue bar chart`}
          >
            <line x1="28" y1="150" x2="544" y2="150" stroke="currentColor" strokeOpacity="0.2" />
            {points.slice(-14).map((pt, idx, arr) => {
              const slotW = 500 / Math.max(arr.length, 1);
              const barW = Math.max(12, Math.min(36, slotW * 0.62));
              const x = 36 + idx * slotW + (slotW - barW) / 2;
              const barH = Math.max(4, Math.round(((pt.revenuePaise ?? 0) / maxRev) * 124));
              const y = 150 - barH;
              return (
                <g
                  key={pt.label}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                  style={{ cursor: 'pointer' }}
                >
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx={4}
                    fill={hoverIdx === idx ? '#A64B2A' : '#D58728'}
                  />
                  <text
                    x={x + barW / 2}
                    y={168}
                    textAnchor="middle"
                    fontSize="9"
                    fill="currentColor"
                    opacity="0.72"
                  >
                    {(pt.label || '').slice(-5)}
                  </text>
                </g>
              );
            })}
          </svg>
          <p className="admin-page-sub" aria-live="polite">
            {hovered
              ? `${hovered.label}: ${formatInrFromPaise(hovered.revenuePaise ?? 0)} across ${hovered.count} paid order(s)`
              : 'Hover a bar to inspect exact period revenue & order count.'}
          </p>
        </>
      )}
    </div>
  );
};

export const HorizontalMetricBars: React.FC<{
  title: string;
  items: Array<{ id: string; label: string; value: number; displayValue: string; accent?: string }>;
  emptyMessage: string;
}> = ({ title, items, emptyMessage }) => {
  const maxVal = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="admin-chart-card">
      <div className="admin-chart-head">
        <h3>{title}</h3>
      </div>
      {items.length === 0 ? (
        <p className="admin-page-sub">{emptyMessage}</p>
      ) : (
        <div style={{ display: 'grid', gap: '10px' }}>
          {items.map((item) => {
            const pct = Math.max(4, Math.round((item.value / maxVal) * 100));
            return (
              <div key={item.id} style={{ display: 'grid', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                  <span>{item.label}</span>
                  <strong>{item.displayValue}</strong>
                </div>
                <div
                  style={{
                    height: '9px',
                    borderRadius: '999px',
                    background: 'rgba(185, 154, 118, 0.25)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      borderRadius: '999px',
                      background: item.accent || '#D58728',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const ConversionFunnelChart: React.FC<{
  funnel: {
    bookViews: number;
    previewStarts: number;
    previewCompletes: number;
    wishlistAdds: number;
    checkoutStarts: number;
    purchases: number;
    completedReaders: number;
  };
}> = ({ funnel }) => {
  const stages = [
    { key: 'views', label: 'Visitors (Book Views)', count: funnel.bookViews, color: '#819CAF' },
    { key: 'previews', label: 'Preview Readers', count: funnel.previewStarts, color: '#D58728' },
    { key: 'wishlist', label: 'Wishlist Additions', count: funnel.wishlistAdds, color: '#B86919' },
    { key: 'checkout', label: 'Checkout Initiated', count: funnel.checkoutStarts, color: '#A64B2A' },
    { key: 'purchases', label: 'Successful Purchases', count: funnel.purchases, color: '#4F6E2A' },
    { key: 'completed', label: 'Completed Readers', count: funnel.completedReaders, color: '#321B10' },
  ];
  const top = Math.max(1, ...stages.map((s) => s.count));

  return (
    <div className="admin-chart-card">
      <div className="admin-chart-head">
        <h3>Reader-to-Purchase Conversion Funnel</h3>
        <span className="admin-page-sub">Aggregated Firestore daily telemetry</span>
      </div>
      <div style={{ display: 'grid', gap: '8px' }}>
        {stages.map((st, idx) => {
          const prevCount = idx === 0 ? st.count : Math.max(1, stages[idx - 1].count);
          const pctPrev = idx === 0 || stages[idx - 1].count === 0 ? null : Math.round((st.count / prevCount) * 100);
          const widthPct = st.count === 0 ? 2 : Math.max(6, Math.round((st.count / top) * 100));
          return (
            <div key={st.key} style={{ display: 'grid', gap: '3px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem' }}>
                <span>{st.label}</span>
                <span>
                  <strong>{st.count}</strong>
                  {pctPrev !== null ? ` (${pctPrev}% of prev)` : ''}
                </span>
              </div>
              <div
                style={{
                  height: '11px',
                  borderRadius: '999px',
                  background: 'rgba(185, 154, 118, 0.22)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${widthPct}%`,
                    height: '100%',
                    borderRadius: '999px',
                    background: st.color,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
