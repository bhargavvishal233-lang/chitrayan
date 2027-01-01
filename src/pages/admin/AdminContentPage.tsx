import React, { useCallback, useEffect, useState } from 'react';
import { useStore } from '../../state/storeContext';
import {
  adminContentAction,
  adminFetchOverview,
  adminGetContent,
  DEFAULT_STOREFRONT_CONTENT,
  type SiteContentData,
} from '../../lib/adminApi';
import { AdminLayout } from '../../components/admin/AdminLayout';

export const AdminContentPage: React.FC = () => {
  const { withAdminAuth, refreshSiteContent, showToast } = useStore();
  const [draft, setDraft] = useState<SiteContentData>(DEFAULT_STOREFRONT_CONTENT);
  const [history, setHistory] = useState<Array<Record<string, unknown>>>([]);
  const [bookOptions, setBookOptions] = useState<Array<{ slug: string; title: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [cmsRes, ovRes] = await Promise.all([
      withAdminAuth((token) => adminGetContent(token)),
      withAdminAuth((token) => adminFetchOverview(token, { range: '30d' })),
    ]);
    setLoading(false);
    if (cmsRes.ok) {
      setDraft(cmsRes.draft);
      setHistory(cmsRes.history || []);
    } else {
      showToast(cmsRes.message);
    }
    if (ovRes.ok) {
      setBookOptions(
        ovRes.books.map((b) => ({ slug: String(b.slug || b.id), title: String(b.title || b.id) })),
      );
    }
  }, [withAdminAuth, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAction = async (action: 'save_draft' | 'publish') => {
    setSaving(true);
    const res = await withAdminAuth((token) =>
      adminContentAction(token, { action, content: draft }),
    );
    setSaving(false);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast(
      action === 'publish'
        ? 'Website content published live across storefront!'
        : 'CMS draft saved.',
    );
    if (action === 'publish') await refreshSiteContent();
    await load();
  };

  const handleRollback = async (snapshotId: string) => {
    const res = await withAdminAuth((token) =>
      adminContentAction(token, { action: 'rollback', snapshotId }),
    );
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast(`Rolled back website content to ${snapshotId}.`);
    await Promise.all([load(), refreshSiteContent()]);
  };

  return (
    <AdminLayout
      title="Website Content & Storefront CMS"
      subtitle="Configure featured hero edition, announcements, FAQs, recommendations, collections, support email, and social links without editing source code."
      actions={
        <>
          <button type="button" className="admin-btn" onClick={() => setPreviewOpen((p) => !p)}>
            {previewOpen ? 'Hide Preview' : 'Preview Draft'}
          </button>
          <button
            type="button"
            className="admin-btn"
            disabled={saving}
            onClick={() => void handleAction('save_draft')}
          >
            Save Draft
          </button>
          <button
            type="button"
            className="admin-btn admin-btn--primary"
            disabled={saving}
            onClick={() => void handleAction('publish')}
          >
            Publish to Website
          </button>
        </>
      }
    >
      {previewOpen && (
        <section className="admin-panel" style={{ background: '#FFF3E2', color: '#29170F' }}>
          <span className="adm-status adm-status--draft">Live Storefront Draft Preview</span>
          {draft.announcementEnabled && draft.announcementText && (
            <div
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                background: '#321B10',
                color: '#FFF5E5',
                textAlign: 'center',
                fontSize: '0.88rem',
              }}
            >
              {draft.announcementText}
            </div>
          )}
          <div>
            <small>{draft.heroEyebrowOverride || 'Default Collection Eyebrow'}</small>
            <h2 style={{ margin: '4px 0' }}>Featured Book: {draft.featuredBookSlug}</h2>
            <p style={{ margin: 0 }}>{draft.heroSubtitleOverride || draft.aboutHeading}</p>
          </div>
          <small>
            Support: {draft.supportEmail} · {draft.faqs.length} FAQ items ·{' '}
            {draft.recommendedBookSlugs.length} recommended titles
          </small>
        </section>
      )}

      {loading ? (
        <div className="admin-skeleton" />
      ) : (
        <>
          <section className="admin-panel">
            <h3>Homepage Hero &amp; Announcement Banner</h3>
            <div className="admin-form-inputs">
              <div className="admin-input-group">
                <label htmlFor="cms-feat">Featured Hero Book</label>
                <select
                  id="cms-feat"
                  value={draft.featuredBookSlug}
                  onChange={(e) => setDraft({ ...draft, featuredBookSlug: e.target.value })}
                >
                  {bookOptions.map((b) => (
                    <option key={b.slug} value={b.slug}>
                      {b.title} ({b.slug})
                    </option>
                  ))}
                  {bookOptions.length === 0 && (
                    <option value="samudra-ke-us-paar">Samudra Ke Us Paar</option>
                  )}
                </select>
              </div>
              <div className="admin-input-group">
                <label htmlFor="cms-eye">Hero Eyebrow Override (Optional)</label>
                <input
                  id="cms-eye"
                  value={draft.heroEyebrowOverride || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, heroEyebrowOverride: e.target.value || null })
                  }
                  placeholder="RAMAYANA · ILLUSTRATED IN HINDI"
                />
              </div>
              <div className="admin-input-group">
                <label htmlFor="cms-sub">Hero Subtitle Override (Optional)</label>
                <input
                  id="cms-sub"
                  value={draft.heroSubtitleOverride || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, heroSubtitleOverride: e.target.value || null })
                  }
                />
              </div>
              <div className="admin-input-group">
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="checkbox"
                    checked={draft.announcementEnabled}
                    onChange={(e) =>
                      setDraft({ ...draft, announcementEnabled: e.target.checked })
                    }
                  />
                  <span>Show Promotional Announcement Banner</span>
                </label>
              </div>
              <div className="admin-input-group admin-input-group--full">
                <label htmlFor="cms-ann">Announcement Message</label>
                <input
                  id="cms-ann"
                  value={draft.announcementText}
                  onChange={(e) => setDraft({ ...draft, announcementText: e.target.value })}
                  placeholder="Illustrated Hindi Collector Editions — Explore free preview pages 1–3"
                />
              </div>
              <div className="admin-input-group">
                <label htmlFor="cms-rec">Recommended Book Slugs (comma separated)</label>
                <input
                  id="cms-rec"
                  value={draft.recommendedBookSlugs.join(', ')}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      recommendedBookSlugs: e.target.value
                        .split(',')
                        .map((s) => s.trim().toLowerCase())
                        .filter(Boolean),
                    })
                  }
                />
              </div>
              <div className="admin-input-group">
                <label htmlFor="cms-sup">Support Email</label>
                <input
                  id="cms-sup"
                  value={draft.supportEmail}
                  onChange={(e) => setDraft({ ...draft, supportEmail: e.target.value })}
                />
              </div>
            </div>
          </section>

          <section className="admin-panel">
            <h3>Collections Copy &amp; About Storefront</h3>
            <div className="admin-form-inputs">
              {draft.collections.map((c, idx) => (
                <div key={c.id} className="admin-input-group">
                  <label>{c.id} Collection Caption</label>
                  <input
                    value={c.description}
                    onChange={(e) => {
                      const next = draft.collections.map((item, i) =>
                        i === idx ? { ...item, description: e.target.value } : item,
                      );
                      setDraft({ ...draft, collections: next });
                    }}
                  />
                </div>
              ))}
              <div className="admin-input-group admin-input-group--full">
                <label htmlFor="cms-ab-h">About Heading</label>
                <input
                  id="cms-ab-h"
                  value={draft.aboutHeading}
                  onChange={(e) => setDraft({ ...draft, aboutHeading: e.target.value })}
                />
              </div>
              <div className="admin-input-group admin-input-group--full">
                <label htmlFor="cms-ab-b">About Description</label>
                <textarea
                  id="cms-ab-b"
                  rows={3}
                  value={draft.aboutBody}
                  onChange={(e) => setDraft({ ...draft, aboutBody: e.target.value })}
                />
              </div>
              <div className="admin-input-group">
                <label htmlFor="cms-ig">Instagram URL</label>
                <input
                  id="cms-ig"
                  value={draft.socialLinks.instagram}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      socialLinks: { ...draft.socialLinks, instagram: e.target.value },
                    })
                  }
                />
              </div>
              <div className="admin-input-group">
                <label htmlFor="cms-yt">YouTube URL</label>
                <input
                  id="cms-yt"
                  value={draft.socialLinks.youtube}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      socialLinks: { ...draft.socialLinks, youtube: e.target.value },
                    })
                  }
                />
              </div>
              <div className="admin-input-group">
                <label htmlFor="cms-x">X (Twitter) URL</label>
                <input
                  id="cms-x"
                  value={draft.socialLinks.x}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      socialLinks: { ...draft.socialLinks, x: e.target.value },
                    })
                  }
                />
              </div>
            </div>
          </section>

          <section className="admin-panel">
            <div className="admin-toolbar">
              <h3>Frequently Asked Questions ({draft.faqs.length})</h3>
              <button
                type="button"
                className="admin-mini-btn"
                onClick={() =>
                  setDraft({
                    ...draft,
                    faqs: [
                      ...draft.faqs,
                      { id: `faq-${Date.now()}`, question: 'New question', answer: 'Answer here' },
                    ],
                  })
                }
              >
                + Add FAQ
              </button>
            </div>
            {draft.faqs.map((faq, idx) => (
              <div
                key={faq.id}
                className="admin-form-inputs"
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  background: 'var(--adm-bg)',
                  border: '1px solid var(--adm-border)',
                }}
              >
                <div className="admin-input-group">
                  <label>Question</label>
                  <input
                    value={faq.question}
                    onChange={(e) => {
                      const next = draft.faqs.map((f, i) =>
                        i === idx ? { ...f, question: e.target.value } : f,
                      );
                      setDraft({ ...draft, faqs: next });
                    }}
                  />
                </div>
                <div className="admin-input-group">
                  <label>Answer</label>
                  <input
                    value={faq.answer}
                    onChange={(e) => {
                      const next = draft.faqs.map((f, i) =>
                        i === idx ? { ...f, answer: e.target.value } : f,
                      );
                      setDraft({ ...draft, faqs: next });
                    }}
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <button
                    type="button"
                    className="admin-mini-btn"
                    onClick={() =>
                      setDraft({ ...draft, faqs: draft.faqs.filter((_, i) => i !== idx) })
                    }
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </section>

          {history.length > 0 && (
            <section className="admin-panel">
              <h3>Published Content Snapshots &amp; Rollback</h3>
              <div className="admin-grid-table-wrap">
                <table className="admin-grid-table">
                  <thead>
                    <tr>
                      <th>Snapshot ID</th>
                      <th>Published By</th>
                      <th>Date</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((h) => (
                      <tr key={String(h.id)}>
                        <td><code>{String(h.id)}</code></td>
                        <td><code>{String(h.actorUid || '').slice(0, 12)}</code></td>
                        <td>{String(h.createdAt || '').slice(0, 19).replace('T', ' ')}</td>
                        <td>
                          <button
                            type="button"
                            className="admin-mini-btn"
                            onClick={() => void handleRollback(String(h.id))}
                          >
                            Rollback
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </AdminLayout>
  );
};
