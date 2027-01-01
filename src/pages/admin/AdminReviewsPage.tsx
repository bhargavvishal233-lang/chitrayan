import React, { useCallback, useEffect, useState } from 'react';
import { useStore } from '../../state/storeContext';
import {
  adminDeleteReview,
  adminGetReviews,
  adminModerateReview,
} from '../../lib/adminApi';
import { AdminLayout } from '../../components/admin/AdminLayout';

export const AdminReviewsPage: React.FC = () => {
  const { withAdminAuth, accountRole, showToast } = useStore();
  const [reviews, setReviews] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'hidden'>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    const res = await withAdminAuth((token) => adminGetReviews(token));
    setLoading(false);
    if (res.ok) {
      setReviews(res.reviews);
    } else {
      showToast(res.message);
    }
  }, [withAdminAuth, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const moderate = async (reviewId: string, status: 'approved' | 'pending' | 'hidden') => {
    const adminReply = replyDrafts[reviewId];
    const res = await withAdminAuth((token) =>
      adminModerateReview(token, {
        reviewId,
        status,
        ...(adminReply !== undefined ? { adminReply } : {}),
      }),
    );
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast(`Review marked "${status}".`);
    await load();
  };

  const handleDelete = async (reviewId: string) => {
    const res = await withAdminAuth((token) => adminDeleteReview(token, reviewId));
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast('Review deleted.');
    await load();
  };

  const filtered = reviews.filter((r) => filter === 'all' || String(r.status) === filter);

  return (
    <AdminLayout
      title="Reader Reviews Moderation"
      subtitle="Approve, hide, reply to, or remove customer book reviews safely (HTML-sanitized server-side)."
    >
      <div className="admin-panel">
        <div className="admin-chip-row">
          {(['all', 'pending', 'approved', 'hidden'] as const).map((f) => (
            <button
              key={f}
              type="button"
              className={`admin-chip ${filter === f ? 'is-active' : ''}`}
              onClick={() => setFilter(f)}
            >
              {f}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="admin-skeleton" />
        ) : filtered.length === 0 ? (
          <p className="admin-page-sub">No reviews in "{filter}" status yet.</p>
        ) : (
          <div style={{ display: 'grid', gap: '12px' }}>
            {filtered.map((r) => {
              const id = String(r.id);
              const status = String(r.status || 'pending');
              const stars = '★'.repeat(Math.max(1, Math.min(5, Number(r.rating || 5))));
              return (
                <article
                  key={id}
                  style={{
                    border: '1.2px solid var(--adm-border)',
                    borderRadius: '10px',
                    padding: '12px',
                    background: 'var(--adm-bg)',
                    display: 'grid',
                    gap: '8px',
                  }}
                >
                  <div className="admin-toolbar">
                    <div>
                      <strong>{String(r.authorName || 'Reader')}</strong> ·{' '}
                      <code>{String(r.bookSlug || '')}</code> ·{' '}
                      <span style={{ color: '#D58728' }}>{stars}</span>
                    </div>
                    <span className={`adm-status adm-status--${status}`}>{status}</span>
                  </div>
                  <p style={{ margin: 0 }}>{String(r.comment || '')}</p>

                  <div className="admin-input-group">
                    <label htmlFor={`reply-${id}`}>Editorial Reply (optional)</label>
                    <input
                      id={`reply-${id}`}
                      value={replyDrafts[id] ?? String(r.adminReply || '')}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [id]: e.target.value }))
                      }
                      placeholder="Thank you for reading Chitrayan…"
                    />
                  </div>

                  <div className="admin-chip-row">
                    <button
                      type="button"
                      className="admin-mini-btn"
                      onClick={() => void moderate(id, 'approved')}
                    >
                      Approve &amp; Publish
                    </button>
                    <button
                      type="button"
                      className="admin-mini-btn"
                      onClick={() => void moderate(id, 'hidden')}
                    >
                      Hide
                    </button>
                    {(accountRole === 'admin' || accountRole === 'owner') && (
                      <button
                        type="button"
                        className="admin-mini-btn"
                        onClick={() => void handleDelete(id)}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AdminLayout>
  );
};
