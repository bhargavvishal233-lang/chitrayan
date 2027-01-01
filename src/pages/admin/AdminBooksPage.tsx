import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../../state/storeContext';
import { adminBookAction, adminDeleteBook } from '../../lib/adminApi';
import { formatInrFromPaise } from '../../utils/currency';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { Dialog } from '../../components/Dialog';

export const AdminBooksPage: React.FC = () => {
  const { withAdminAuth, refreshCatalogue, showToast } = useStore();
  const [books, setBooks] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [colFilter, setColFilter] = useState<'All' | 'Ramayana' | 'Mahabharata' | 'Krishna'>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'archived'>('all');
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([]);
  const [bulkCollection, setBulkCollection] = useState<'Ramayana' | 'Mahabharata' | 'Krishna'>('Ramayana');
  const [bulkCategory, setBulkCategory] = useState('');

  const [dupSource, setDupSource] = useState<string | null>(null);
  const [dupSlug, setDupSlug] = useState('');
  const [busySlug, setBusySlug] = useState<string | null>(null);

  const loadBooks = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await withAdminAuth<{ ok: true; books: Array<Record<string, unknown>> }>(async (token) => {
      const r = await fetch('/api/admin/books', {
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      });
      const data = await r.json();
      if (!r.ok || !data.ok) {
        return { ok: false as const, status: r.status, code: data.code || 'ERR', message: data.message || 'Failed loading books' };
      }
      return data as { ok: true; books: Array<Record<string, unknown>> };
    });
    setLoading(false);
    if (res.ok) {
      setBooks(res.books);
    } else {
      setErrorMsg(res.message);
    }
  }, [withAdminAuth]);

  useEffect(() => {
    void loadBooks();
  }, [loadBooks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return books.filter((b) => {
      const st = String(b.status || (b.published === false ? 'draft' : 'published'));
      if (colFilter !== 'All' && String(b.collection || '') !== colFilter) return false;
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (q) {
        const hay = `${b.slug} ${b.title} ${b.hindiTitle || ''} ${b.author || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [books, search, colFilter, statusFilter]);

  const toggleSelect = (slug: string) => {
    setSelectedSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug],
    );
  };

  const handleSetStatus = async (slug: string, status: 'published' | 'draft' | 'archived') => {
    setBusySlug(slug);
    const res = await withAdminAuth((token) =>
      adminBookAction(token, { action: 'set_status', slug, status }),
    );
    setBusySlug(null);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast(`Updated "${slug}" to ${status}.`);
    await Promise.all([loadBooks(), refreshCatalogue()]);
  };

  const handleBulkCategory = async () => {
    if (selectedSlugs.length === 0) return;
    const res = await withAdminAuth((token) =>
      adminBookAction(token, {
        action: 'bulk_category',
        slugs: selectedSlugs,
        collection: bulkCollection,
        category: bulkCategory || bulkCollection,
      }),
    );
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast(`Updated collection/category on ${selectedSlugs.length} book(s).`);
    setSelectedSlugs([]);
    await Promise.all([loadBooks(), refreshCatalogue()]);
  };

  const handleDuplicate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dupSource || !dupSlug.trim()) return;
    const res = await withAdminAuth((token) =>
      adminBookAction(token, {
        action: 'duplicate_draft',
        sourceSlug: dupSource,
        newSlug: dupSlug.trim().toLowerCase(),
      }),
    );
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast(`Created draft "${dupSlug.trim().toLowerCase()}".`);
    setDupSource(null);
    setDupSlug('');
    await loadBooks();
  };

  const handleSafeDelete = async (slug: string) => {
    const res = await withAdminAuth((token) => adminDeleteBook(token, slug));
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast(`Deleted unused draft "${slug}".`);
    await Promise.all([loadBooks(), refreshCatalogue()]);
  };

  const handleSeedDefault = async () => {
    const res = await withAdminAuth((token) =>
      adminBookAction(token, { action: 'seed_catalogue' }),
    );
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast('Default Chitrayan catalogue & spreads synced cleanly.');
    await Promise.all([loadBooks(), refreshCatalogue()]);
  };

  return (
    <AdminLayout
      title="Books Catalogue & Editions"
      subtitle="Manage pricing, metadata, visibility, categories, drafts, and version snapshots."
      actions={
        <>
          <button type="button" className="admin-btn" onClick={handleSeedDefault}>
            Sync Default Seed
          </button>
          <Link to="/admin/books/new" className="admin-btn admin-btn--primary">
            + Create New Book
          </Link>
        </>
      }
    >
      <div className="admin-panel">
        <div className="admin-toolbar">
          <div className="admin-chip-row">
            {(['All', 'Ramayana', 'Mahabharata', 'Krishna'] as const).map((col) => (
              <button
                key={col}
                type="button"
                className={`admin-chip ${colFilter === col ? 'is-active' : ''}`}
                onClick={() => setColFilter(col)}
              >
                {col}
              </button>
            ))}
          </div>

          <div className="admin-chip-row">
            {(['all', 'published', 'draft', 'archived'] as const).map((st) => (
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
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by title, slug, Hindi…"
            style={{
              padding: '7px 12px',
              borderRadius: '8px',
              border: '1.2px solid var(--adm-border)',
              background: 'var(--adm-bg)',
              color: 'var(--adm-ink)',
            }}
          />
        </div>

        {selectedSlugs.length > 0 && (
          <div
            className="admin-toolbar"
            style={{
              padding: '10px 12px',
              borderRadius: '10px',
              background: 'var(--adm-card-soft)',
              border: '1px solid var(--adm-border)',
            }}
          >
            <span>
              <strong>{selectedSlugs.length}</strong> selected — bulk category update:
            </span>
            <div className="admin-chip-row">
              <select
                value={bulkCollection}
                onChange={(e) =>
                  setBulkCollection(e.target.value as 'Ramayana' | 'Mahabharata' | 'Krishna')
                }
              >
                <option value="Ramayana">Ramayana</option>
                <option value="Mahabharata">Mahabharata</option>
                <option value="Krishna">Krishna</option>
              </select>
              <input
                value={bulkCategory}
                onChange={(e) => setBulkCategory(e.target.value)}
                placeholder="Optional category label"
              />
              <button type="button" className="admin-btn admin-btn--accent" onClick={handleBulkCategory}>
                Apply Bulk Update
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="admin-skeleton" />
        ) : errorMsg ? (
          <p role="alert">{errorMsg}</p>
        ) : filtered.length === 0 ? (
          <p className="admin-page-sub">No books match your filters.</p>
        ) : (
          <div className="admin-grid-table-wrap">
            <table className="admin-grid-table">
              <thead>
                <tr>
                  <th>Pick</th>
                  <th>Book</th>
                  <th>Collection</th>
                  <th>Price</th>
                  <th>Pages / Preview</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((b) => {
                  const slug = String(b.slug || b.id || '');
                  const status = String(b.status || (b.published === false ? 'draft' : 'published'));
                  return (
                    <tr key={slug}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedSlugs.includes(slug)}
                          onChange={() => toggleSelect(slug)}
                          aria-label={`Select ${String(b.title || slug)}`}
                        />
                      </td>
                      <td>
                        <strong>{String(b.title || slug)}</strong>
                        {b.hindiTitle ? (
                          <div>
                            <small lang="hi">{String(b.hindiTitle)}</small>
                          </div>
                        ) : null}
                        <div>
                          <code>{slug}</code>
                        </div>
                      </td>
                      <td>{String(b.collection || 'Ramayana')}</td>
                      <td>
                        {typeof b.pricePaise === 'number'
                          ? formatInrFromPaise(b.pricePaise)
                          : 'Coming soon'}
                      </td>
                      <td>
                        {String(b.totalPages || 0)} Illustrated Pages
                        <br />
                        <small>
                          {String(b.chaptersCount || 5)} Chapters • Free 1–{String(b.samplePageCount ?? 0)}
                        </small>
                      </td>
                      <td>
                        <span className={`adm-status adm-status--${status}`}>{status}</span>
                      </td>
                      <td>
                        <div className="admin-chip-row">
                          <Link
                            to={`/admin/books/${encodeURIComponent(slug)}/edit`}
                            className="admin-mini-btn"
                          >
                            Edit
                          </Link>
                          <Link
                            to={`/admin/books/${encodeURIComponent(slug)}/story`}
                            className="admin-mini-btn"
                          >
                            Story Builder
                          </Link>
                          <Link to={`/books/${slug}`} className="admin-mini-btn">
                            Preview
                          </Link>
                          {status !== 'published' ? (
                            <button
                              type="button"
                              className="admin-mini-btn"
                              disabled={busySlug === slug}
                              onClick={() => void handleSetStatus(slug, 'published')}
                            >
                              Publish
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="admin-mini-btn"
                              disabled={busySlug === slug}
                              onClick={() => void handleSetStatus(slug, 'draft')}
                            >
                              Unpublish
                            </button>
                          )}
                          <button
                            type="button"
                            className="admin-mini-btn"
                            onClick={() => {
                              setDupSource(slug);
                              setDupSlug(`${slug}-draft`);
                            }}
                          >
                            Duplicate
                          </button>
                          {status !== 'archived' && (
                            <button
                              type="button"
                              className="admin-mini-btn"
                              disabled={busySlug === slug}
                              onClick={() => void handleSetStatus(slug, 'archived')}
                            >
                              Archive
                            </button>
                          )}
                          <button
                            type="button"
                            className="admin-mini-btn"
                            onClick={() => void handleSafeDelete(slug)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Dialog
        open={dupSource !== null}
        onClose={() => setDupSource(null)}
        title={`Duplicate "${dupSource}" as Draft`}
        maxWidth="440px"
      >
        <form onSubmit={handleDuplicate} style={{ display: 'grid', gap: '12px' }}>
          <div className="admin-input-group">
            <label htmlFor="dup-new-slug">New book slug</label>
            <input
              id="dup-new-slug"
              value={dupSlug}
              onChange={(e) => setDupSlug(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="admin-btn admin-btn--primary">
            Create Draft Copy
          </button>
        </form>
      </Dialog>
    </AdminLayout>
  );
};
