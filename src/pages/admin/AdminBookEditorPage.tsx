import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../../state/storeContext';
import { adminBookAction, adminGetBookDetails } from '../../lib/adminApi';
import { AdminLayout } from '../../components/admin/AdminLayout';

export const AdminBookEditorPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const { withAdminAuth, refreshCatalogue, showToast } = useStore();

  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [versions, setVersions] = useState<Array<Record<string, unknown>>>([]);
  const [hasPurchases, setHasPurchases] = useState(false);

  const [slug, setSlug] = useState(isNew ? '' : id);
  const [title, setTitle] = useState('');
  const [hindiTitle, setHindiTitle] = useState('');
  const [author, setAuthor] = useState('Chitrayan Studio');
  const [category, setCategory] = useState('Mythic Sketchbook');
  const [collection, setCollection] = useState<'Ramayana' | 'Mahabharata' | 'Krishna'>('Ramayana');
  const [language, setLanguage] = useState('Hindi');
  const [ageSuitability, setAgeSuitability] = useState('All ages (6+)');
  const [tagsText, setTagsText] = useState('');
  const [availability, setAvailability] = useState<'available' | 'coming_soon'>('available');
  const [priceInr, setPriceInr] = useState('49');
  const [originalPriceInr, setOriginalPriceInr] = useState('');
  const [samplePageCount, setSamplePageCount] = useState('3');
  const [totalPages, setTotalPages] = useState('10');
  const [plannedExtendedPages, setPlannedExtendedPages] = useState('27');
  const [readingDuration, setReadingDuration] = useState('12–15 min read');
  const [featured, setFeatured] = useState(false);
  const [status, setStatus] = useState<'draft' | 'published' | 'archived'>('draft');
  const [synopsis, setSynopsis] = useState('');
  const [aboutText, setAboutText] = useState('');
  const [coverImage, setCoverImage] = useState('/art/cover-samudra-portrait.webp');
  const [heroImage, setHeroImage] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');

  const loadBook = useCallback(async () => {
    if (isNew || !id) return;
    setLoading(true);
    const res = await withAdminAuth((token) => adminGetBookDetails(token, id));
    setLoading(false);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    setVersions(res.versions || []);
    setHasPurchases(res.hasExistingPurchasesOrOrders);
    const b = res.book;
    if (b) {
      setSlug(String(b.slug || b.id || id));
      setTitle(String(b.title || ''));
      setHindiTitle(typeof b.hindiTitle === 'string' ? b.hindiTitle : '');
      setAuthor(String(b.author || 'Chitrayan Studio'));
      setCategory(String(b.category || 'Mythic Sketchbook'));
      setCollection((b.collection as 'Ramayana' | 'Mahabharata' | 'Krishna') || 'Ramayana');
      setLanguage(String(b.language || 'Hindi'));
      setAgeSuitability(String(b.ageSuitability || 'All ages (6+)'));
      setTagsText(Array.isArray(b.tags) ? b.tags.join(', ') : '');
      setAvailability(b.availability === 'available' ? 'available' : 'coming_soon');
      setPriceInr(typeof b.pricePaise === 'number' ? String(Math.round(b.pricePaise / 100)) : '');
      setOriginalPriceInr(
        typeof b.originalPricePaise === 'number'
          ? String(Math.round(b.originalPricePaise / 100))
          : '',
      );
      setSamplePageCount(String(b.samplePageCount ?? 3));
      setTotalPages(String(b.totalPages || 10));
      setPlannedExtendedPages(String(b.plannedExtendedPages || b.totalPages || 10));
      setReadingDuration(String(b.readingDuration || '12–15 min read'));
      setFeatured(Boolean(b.featured));
      setStatus(
        b.status === 'archived' ? 'archived' : b.status === 'draft' || b.published === false ? 'draft' : 'published',
      );
      setSynopsis(String(b.synopsis || ''));
      setAboutText(
        Array.isArray(b.aboutParagraphs) ? b.aboutParagraphs.join('\n\n') : '',
      );
      setCoverImage(String(b.coverImage || '/art/cover-samudra-portrait.webp'));
      setHeroImage(typeof b.heroImage === 'string' ? b.heroImage : '');
      setSeoTitle(String(b.seoTitle || ''));
      setSeoDescription(String(b.seoDescription || ''));
    }
  }, [isNew, id, withAdminAuth, showToast]);

  useEffect(() => {
    void loadBook();
  }, [loadBook]);

  const parsedPrice = Number(priceInr);
  const parsedOrig = Number(originalPriceInr);
  const discountPct =
    Number.isFinite(parsedPrice) && Number.isFinite(parsedOrig) && parsedOrig > parsedPrice && parsedPrice > 0
      ? Math.round(((parsedOrig - parsedPrice) / parsedOrig) * 100)
      : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await withAdminAuth((token) =>
      adminBookAction(token, {
        slug: slug.trim().toLowerCase(),
        title,
        hindiTitle: hindiTitle || null,
        author,
        category,
        collection,
        language,
        ageSuitability,
        tags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        availability,
        pricePaise:
          availability === 'available' && Number.isFinite(parsedPrice) && parsedPrice > 0
            ? Math.round(parsedPrice * 100)
            : null,
        originalPricePaise:
          Number.isFinite(parsedOrig) && parsedOrig > 0 ? Math.round(parsedOrig * 100) : null,
        samplePageCount: Number(samplePageCount),
        totalPages: Number(totalPages),
        plannedExtendedPages: Number(plannedExtendedPages),
        readingDuration,
        featured,
        status,
        published: status === 'published',
        synopsis,
        aboutParagraphs: aboutText
          .split(/\n{2,}/)
          .map((p) => p.trim())
          .filter(Boolean),
        coverImage,
        heroImage: heroImage.trim() || null,
        seoTitle,
        seoDescription,
      }),
    );
    setSaving(false);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast(`Saved book "${title}" cleanly.`);
    await refreshCatalogue();
    if (isNew) {
      navigate(`/admin/books/${encodeURIComponent(slug.trim().toLowerCase())}/edit`, { replace: true });
    } else {
      await loadBook();
    }
  };

  const handleRestoreVersion = async (versionId: string) => {
    if (!slug) return;
    const res = await withAdminAuth((token) =>
      adminBookAction(token, { action: 'restore_version', slug, versionId }),
    );
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast(`Restored version ${versionId}.`);
    await Promise.all([loadBook(), refreshCatalogue()]);
  };

  return (
    <AdminLayout
      title={isNew ? 'Create New Book' : `Edit Book · ${title || slug}`}
      subtitle={
        hasPurchases
          ? 'Existing purchases detected — book slug and deletion remain protected to preserve reader entitlements.'
          : 'Complete editorial, pricing, SEO, and publication controls.'
      }
      actions={
        !isNew && slug ? (
          <>
            <Link
              to={`/admin/books/${encodeURIComponent(slug)}/story`}
              className="admin-btn admin-btn--accent"
            >
              Open Visual Story Builder →
            </Link>
            <Link to={`/books/${slug}`} className="admin-btn">
              Preview Store Page
            </Link>
          </>
        ) : null
      }
    >
      {loading ? (
        <div className="admin-skeleton" />
      ) : (
        <form className="admin-panel" onSubmit={handleSubmit}>
          <div className="admin-form-inputs">
            <div className="admin-input-group">
              <label htmlFor="bk-slug">Book ID / Slug</label>
              <input
                id="bk-slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                disabled={!isNew}
                placeholder="e.g. hanuman-lanka-extended"
                required
              />
            </div>
            <div className="admin-input-group">
              <label htmlFor="bk-title">English Title</label>
              <input id="bk-title" value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>
            <div className="admin-input-group">
              <label htmlFor="bk-hi">Hindi Title</label>
              <input id="bk-hi" value={hindiTitle} onChange={(e) => setHindiTitle(e.target.value)} />
            </div>
            <div className="admin-input-group">
              <label htmlFor="bk-author">Author / Illustrator Studio</label>
              <input id="bk-author" value={author} onChange={(e) => setAuthor(e.target.value)} />
            </div>
            <div className="admin-input-group">
              <label htmlFor="bk-col">Collection</label>
              <select
                id="bk-col"
                value={collection}
                onChange={(e) =>
                  setCollection(e.target.value as 'Ramayana' | 'Mahabharata' | 'Krishna')
                }
              >
                <option value="Ramayana">Ramayana</option>
                <option value="Mahabharata">Mahabharata</option>
                <option value="Krishna">Krishna</option>
              </select>
            </div>
            <div className="admin-input-group">
              <label htmlFor="bk-cat">Category</label>
              <input id="bk-cat" value={category} onChange={(e) => setCategory(e.target.value)} />
            </div>
            <div className="admin-input-group">
              <label htmlFor="bk-age">Age Suitability</label>
              <input
                id="bk-age"
                value={ageSuitability}
                onChange={(e) => setAgeSuitability(e.target.value)}
              />
            </div>
            <div className="admin-input-group">
              <label htmlFor="bk-dur">Reading Duration</label>
              <input
                id="bk-dur"
                value={readingDuration}
                onChange={(e) => setReadingDuration(e.target.value)}
              />
            </div>
            <div className="admin-input-group">
              <label htmlFor="bk-avail">Availability</label>
              <select
                id="bk-avail"
                value={availability}
                onChange={(e) =>
                  setAvailability(e.target.value as 'available' | 'coming_soon')
                }
              >
                <option value="available">Available for purchase</option>
                <option value="coming_soon">Coming soon</option>
              </select>
            </div>
            <div className="admin-input-group">
              <label htmlFor="bk-price">Selling Price (INR ₹)</label>
              <input
                id="bk-price"
                type="number"
                min="0"
                value={priceInr}
                onChange={(e) => setPriceInr(e.target.value)}
              />
            </div>
            <div className="admin-input-group">
              <label htmlFor="bk-orig">Original MRP (INR ₹) {discountPct > 0 ? `· ${discountPct}% off` : ''}</label>
              <input
                id="bk-orig"
                type="number"
                min="0"
                value={originalPriceInr}
                onChange={(e) => setOriginalPriceInr(e.target.value)}
              />
            </div>
            <div className="admin-input-group">
              <label htmlFor="bk-status">Publication Status</label>
              <select
                id="bk-status"
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as 'draft' | 'published' | 'archived')
                }
              >
                <option value="published">Published (Live)</option>
                <option value="draft">Draft (Hidden from customers)</option>
                <option value="archived">Archived (Hidden in store, readable by buyers)</option>
              </select>
            </div>
            <div className="admin-input-group">
              <label htmlFor="bk-prev">Free Preview Page Count</label>
              <input
                id="bk-prev"
                type="number"
                min="0"
                max="50"
                value={samplePageCount}
                onChange={(e) => setSamplePageCount(e.target.value)}
              />
            </div>
            <div className="admin-input-group">
              <label htmlFor="bk-tot">Active Total Pages</label>
              <input
                id="bk-tot"
                type="number"
                min="1"
                max="200"
                value={totalPages}
                onChange={(e) => setTotalPages(e.target.value)}
              />
            </div>
            <div className="admin-input-group">
              <label htmlFor="bk-ext">Planned Extended Pages</label>
              <input
                id="bk-ext"
                type="number"
                min="1"
                max="200"
                value={plannedExtendedPages}
                onChange={(e) => setPlannedExtendedPages(e.target.value)}
              />
            </div>
            <div className="admin-input-group">
              <label htmlFor="bk-cover">Cover Illustration URL</label>
              <input
                id="bk-cover"
                value={coverImage}
                onChange={(e) => setCoverImage(e.target.value)}
              />
            </div>
            <div className="admin-input-group">
              <label htmlFor="bk-hero">Hero Banner Illustration URL</label>
              <input
                id="bk-hero"
                value={heroImage}
                onChange={(e) => setHeroImage(e.target.value)}
              />
            </div>
            <div className="admin-input-group">
              <label htmlFor="bk-tags">Tags (comma separated)</label>
              <input
                id="bk-tags"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="ramayana, hanuman, hindi"
              />
            </div>
            <div className="admin-input-group admin-input-group--full">
              <label htmlFor="bk-syn">Short Synopsis / Description</label>
              <textarea
                id="bk-syn"
                rows={2}
                value={synopsis}
                onChange={(e) => setSynopsis(e.target.value)}
              />
            </div>
            <div className="admin-input-group admin-input-group--full">
              <label htmlFor="bk-about">About Paragraphs (blank line separated)</label>
              <textarea
                id="bk-about"
                rows={4}
                value={aboutText}
                onChange={(e) => setAboutText(e.target.value)}
              />
            </div>
            <div className="admin-input-group">
              <label htmlFor="bk-seot">SEO Title</label>
              <input id="bk-seot" value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} />
            </div>
            <div className="admin-input-group">
              <label htmlFor="bk-seod">SEO Description</label>
              <input
                id="bk-seod"
                value={seoDescription}
                onChange={(e) => setSeoDescription(e.target.value)}
              />
            </div>
            <div className="admin-input-group">
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                />
                <span>Mark as featured storefront book</span>
              </label>
            </div>
          </div>

          <div className="admin-chip-row">
            <button type="submit" className="admin-btn admin-btn--primary" disabled={saving}>
              {saving ? 'Saving…' : isNew ? 'Create Book' : 'Save Book Changes'}
            </button>
            <Link to="/admin/books" className="admin-btn">
              Back to Books
            </Link>
          </div>
        </form>
      )}

      {!isNew && versions.length > 0 && (
        <section className="admin-panel">
          <h3>Version History ({versions.length} snapshot{versions.length === 1 ? '' : 's'})</h3>
          <div className="admin-grid-table-wrap">
            <table className="admin-grid-table">
              <thead>
                <tr>
                  <th>Version ID</th>
                  <th>Reason</th>
                  <th>Saved At</th>
                  <th>Restore</th>
                </tr>
              </thead>
              <tbody>
                {versions.map((v) => (
                  <tr key={String(v.id)}>
                    <td><code>{String(v.versionId || v.id)}</code></td>
                    <td>{String(v.reason || '')}</td>
                    <td>{String(v.createdAt || '').slice(0, 19).replace('T', ' ')}</td>
                    <td>
                      <button
                        type="button"
                        className="admin-mini-btn"
                        onClick={() => void handleRestoreVersion(String(v.id))}
                      >
                        Restore snapshot
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </AdminLayout>
  );
};
