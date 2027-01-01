import React, { useCallback, useEffect, useState } from 'react';
import { useStore } from '../../state/storeContext';
import {
  adminDeleteCoupon,
  adminGetCoupons,
  adminSaveCoupon,
  adminToggleCoupon,
} from '../../lib/adminApi';
import { formatInrFromPaise } from '../../utils/currency';
import { AdminLayout } from '../../components/admin/AdminLayout';

export const AdminCouponsPage: React.FC = () => {
  const { withAdminAuth, accountRole, showToast } = useStore();
  const [coupons, setCoupons] = useState<Array<Record<string, unknown>>>([]);
  const [redemptions, setRedemptions] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  const [code, setCode] = useState('');
  const [type, setType] = useState<'percentage' | 'fixed'>('percentage');
  const [value, setValue] = useState('20');
  const [minOrderInr, setMinOrderInr] = useState('49');
  const [maxDiscountInr, setMaxDiscountInr] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [totalUsageLimit, setTotalUsageLimit] = useState('');
  const [perUserUsageLimit, setPerUserUsageLimit] = useState('1');
  const [applicableBooksText, setApplicableBooksText] = useState('samudra-ke-us-paar');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await withAdminAuth((token) => adminGetCoupons(token));
    setLoading(false);
    if (res.ok) {
      setCoupons(res.coupons);
      setRedemptions(res.recentRedemptions);
    } else {
      showToast(res.message);
    }
  }, [withAdminAuth, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const numericVal = Number(value);
    const payload = {
      code: code.trim().toUpperCase(),
      type,
      value: type === 'fixed' ? Math.round(numericVal * 100) : Math.round(numericVal),
      minOrderPaise: Math.round((Number(minOrderInr) || 0) * 100),
      maxDiscountPaise: maxDiscountInr ? Math.round(Number(maxDiscountInr) * 100) : null,
      startsAt: startsAt || null,
      expiresAt: expiresAt || null,
      totalUsageLimit: totalUsageLimit ? Number(totalUsageLimit) : null,
      perUserUsageLimit: perUserUsageLimit ? Number(perUserUsageLimit) : null,
      applicableBooks: applicableBooksText
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
      active: true,
    };

    const res = await withAdminAuth((token) => adminSaveCoupon(token, payload));
    setSaving(false);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast(`Saved coupon "${payload.code}" cleanly.`);
    setCode('');
    await load();
  };

  return (
    <AdminLayout
      title="Discounts & Coupons"
      subtitle="Server-validated checkout coupons with transactional per-user and total usage caps."
      requiredMinRole="admin"
    >
      <form className="admin-panel" onSubmit={handleCreateCoupon}>
        <h3>Create / Update Coupon</h3>
        <div className="admin-form-inputs">
          <div className="admin-input-group">
            <label htmlFor="cp-code">Coupon Code</label>
            <input
              id="cp-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="LANTERN20"
              required
            />
          </div>
          <div className="admin-input-group">
            <label htmlFor="cp-type">Discount Type</label>
            <select
              id="cp-type"
              value={type}
              onChange={(e) => setType(e.target.value as 'percentage' | 'fixed')}
            >
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed INR Discount (₹)</option>
            </select>
          </div>
          <div className="admin-input-group">
            <label htmlFor="cp-val">
              {type === 'percentage' ? 'Discount Percent (%)' : 'Discount Amount (₹)'}
            </label>
            <input
              id="cp-val"
              type="number"
              min="1"
              max={type === 'percentage' ? 95 : 5000}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              required
            />
          </div>
          <div className="admin-input-group">
            <label htmlFor="cp-min">Min Order Value (₹)</label>
            <input
              id="cp-min"
              type="number"
              min="0"
              value={minOrderInr}
              onChange={(e) => setMinOrderInr(e.target.value)}
            />
          </div>
          <div className="admin-input-group">
            <label htmlFor="cp-max">Max Discount Cap (₹, optional)</label>
            <input
              id="cp-max"
              type="number"
              min="1"
              value={maxDiscountInr}
              onChange={(e) => setMaxDiscountInr(e.target.value)}
            />
          </div>
          <div className="admin-input-group">
            <label htmlFor="cp-tot">Total Usage Limit</label>
            <input
              id="cp-tot"
              type="number"
              min="1"
              value={totalUsageLimit}
              onChange={(e) => setTotalUsageLimit(e.target.value)}
              placeholder="Unlimited"
            />
          </div>
          <div className="admin-input-group">
            <label htmlFor="cp-per">Per-User Limit</label>
            <input
              id="cp-per"
              type="number"
              min="1"
              value={perUserUsageLimit}
              onChange={(e) => setPerUserUsageLimit(e.target.value)}
            />
          </div>
          <div className="admin-input-group">
            <label htmlFor="cp-start">Start Date</label>
            <input
              id="cp-start"
              type="date"
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
            />
          </div>
          <div className="admin-input-group">
            <label htmlFor="cp-exp">Expiry Date</label>
            <input
              id="cp-exp"
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
            />
          </div>
          <div className="admin-input-group admin-input-group--full">
            <label htmlFor="cp-books">Applicable Books (comma-separated slugs, empty = all)</label>
            <input
              id="cp-books"
              value={applicableBooksText}
              onChange={(e) => setApplicableBooksText(e.target.value)}
            />
          </div>
        </div>
        <div>
          <button type="submit" className="admin-btn admin-btn--primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save Coupon'}
          </button>
        </div>
      </form>

      <div className="admin-panel">
        <h3>Configured Coupons ({coupons.length})</h3>
        {loading ? (
          <div className="admin-skeleton" />
        ) : (
          <div className="admin-grid-table-wrap">
            <table className="admin-grid-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Discount</th>
                  <th>Min / Max</th>
                  <th>Used / Limits</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((c) => {
                  const cCode = String(c.code);
                  const active = Boolean(c.active);
                  return (
                    <tr key={cCode}>
                      <td><code>{cCode}</code></td>
                      <td>
                        {c.type === 'fixed'
                          ? formatInrFromPaise(Number(c.value || 0))
                          : `${String(c.value || 0)}% off`}
                      </td>
                      <td>
                        Min {formatInrFromPaise(Number(c.minOrderPaise || 0))}
                        {c.maxDiscountPaise
                          ? ` / Max ${formatInrFromPaise(Number(c.maxDiscountPaise))}`
                          : ''}
                      </td>
                      <td>
                        {String(c.usedCount || 0)} / {c.totalUsageLimit ? String(c.totalUsageLimit) : '∞'} (
                        {c.perUserUsageLimit ? `${String(c.perUserUsageLimit)}/user` : 'unlimited/user'})
                      </td>
                      <td>
                        <span className={`adm-status ${active ? 'adm-status--ok' : 'adm-status--bad'}`}>
                          {active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td>
                        <div className="admin-chip-row">
                          <button
                            type="button"
                            className="admin-mini-btn"
                            onClick={() => {
                              void withAdminAuth((t) => adminToggleCoupon(t, cCode, !active)).then(
                                (r) => {
                                  if (r.ok) void load();
                                  else showToast(r.message);
                                },
                              );
                            }}
                          >
                            {active ? 'Deactivate' : 'Activate'}
                          </button>
                          {accountRole === 'owner' && (
                            <button
                              type="button"
                              className="admin-mini-btn"
                              onClick={() => {
                                void withAdminAuth((t) => adminDeleteCoupon(t, cCode)).then((r) => {
                                  if (r.ok) {
                                    showToast(`Deleted coupon ${cCode}`);
                                    void load();
                                  } else showToast(r.message);
                                });
                              }}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {coupons.length === 0 && (
                  <tr>
                    <td colSpan={6}>No coupons configured yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <p className="admin-page-sub">
          Total redemption records logged: <strong>{redemptions.length}</strong>
        </p>
      </div>
    </AdminLayout>
  );
};
