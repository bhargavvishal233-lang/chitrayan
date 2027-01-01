import React, { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import type { AdminOverviewSuccess } from '../lib/backendApi';
import { formatInrFromPaise } from '../utils/currency';
import { useStore } from '../state/storeContext';
import { SiteHeader } from '../components/SiteHeader';
import { PaperSurface } from '../components/PaperSurface';
import { InkButton } from '../components/InkButton';
import { EmptyState } from '../components/EmptyState';
import { Footer } from '../components/Footer';
import { SaffronSwash } from '../components/SketchIcons';
import { usePageMeta } from '../utils/usePageMeta';
import './PolicySupportPages.css';
import './AdminPage.css';

type AdminTab = 'analytics' | 'books' | 'chapters' | 'orders' | 'users' | 'reading';

export const AdminPage: React.FC = () => {
  const {
    authReady,
    isLoadingAccount,
    isSignedIn,
    userId,
    accountRole,
    loadAdminOverview,
    upsertAdminBook,
    upsertAdminChapter,
    updateAdminUser,
    reconcileCheckoutOrder,
    showToast,
  } = useStore();

  const [tab, setTab] = useState<AdminTab>('analytics');
  const [overview, setOverview] = useState<AdminOverviewSuccess | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Book editor state
  const [bookSlug, setBookSlug] = useState('samudra-ke-us-paar');
  const [bookTitle, setBookTitle] = useState('Samudra Ke Us Paar');
  const [bookHindiTitle, setBookHindiTitle] = useState('समुद्र के उस पार');
  const [bookCollection, setBookCollection] = useState<'Ramayana' | 'Mahabharata' | 'Krishna'>('Ramayana');
  const [bookAvailability, setBookAvailability] = useState<'available' | 'coming_soon'>('available');
  const [bookPriceInr, setBookPriceInr] = useState('49');
  const [bookTotalPages, setBookTotalPages] = useState('10');
  const [bookExtendedPages, setBookExtendedPages] = useState('27');
  const [bookSampleCount, setBookSampleCount] = useState('3');
  const [bookSynopsis, setBookSynopsis] = useState('Jamvant reminds Hanuman of a strength he had forgotten.');

  // Chapter editor state
  const [chapterBookSlug, setChapterBookSlug] = useState('samudra-ke-us-paar');
  const [chapterTier, setChapterTier] = useState<'preview' | 'protected'>('protected');
  const [chapterPageNum, setChapterPageNum] = useState('11');
  const [chapterHindiTitle, setChapterHindiTitle] = useState('');
  const [chapterEnglishSubtitle, setChapterEnglishSubtitle] = useState('');
  const [chapterHindiText, setChapterHindiText] = useState('');
  const [chapterAssetFile, setChapterAssetFile] = useState('page-11.webp');

  usePageMeta({
    title: 'Admin Dashboard — Chitrayan',
    description: 'Server-enforced Chitrayan books, chapters, pricing, orders, refunds, and reading analytics dashboard.',
    noIndex: true,
  });

  const reloadOverview = useCallback(
    async (signal?: AbortSignal) => {
      if (!authReady || !isSignedIn || accountRole !== 'admin') return;
      setLoading(true);
      setErrorMsg(null);
      const res = await loadAdminOverview(signal);
      if (signal?.aborted) return;
      setLoading(false);
      if (res.ok) {
        setOverview(res);
      } else {
        setErrorMsg(res.message);
      }
    },
    [authReady, isSignedIn, accountRole, loadAdminOverview],
  );

  useEffect(() => {
    const ac = new AbortController();
    void reloadOverview(ac.signal);
    return () => ac.abort();
  }, [reloadOverview]);

  if (authReady && !isSignedIn) {
    return <Navigate to="/sign-in?returnTo=%2Fadmin" replace />;
  }

  const populateBookForm = (b: Record<string, unknown>) => {
    setBookSlug(String(b.slug || b.id || ''));
    setBookTitle(String(b.title || ''));
    setBookHindiTitle(typeof b.hindiTitle === 'string' ? b.hindiTitle : '');
    setBookCollection((b.collection as 'Ramayana' | 'Mahabharata' | 'Krishna') || 'Ramayana');
    setBookAvailability(b.availability === 'available' ? 'available' : 'coming_soon');
    setBookPriceInr(typeof b.pricePaise === 'number' ? String(Math.round(b.pricePaise / 100)) : '');
    setBookTotalPages(String(b.totalPages || 27));
    setBookExtendedPages(String(b.plannedExtendedPages || b.totalPages || 27));
    setBookSampleCount(String(b.samplePageCount ?? 0));
    setBookSynopsis(String(b.synopsis || ''));
  };

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const parsedPriceInr = Number(bookPriceInr);
    const pricePaise =
      bookAvailability === 'available' && Number.isFinite(parsedPriceInr) && parsedPriceInr > 0
        ? Math.round(parsedPriceInr * 100)
        : null;

    const res = await upsertAdminBook({
      slug: bookSlug,
      title: bookTitle,
      hindiTitle: bookHindiTitle || null,
      collection: bookCollection,
      availability: bookAvailability,
      pricePaise,
      totalPages: Number(bookTotalPages),
      plannedExtendedPages: Number(bookExtendedPages),
      samplePageCount: Number(bookSampleCount),
      synopsis: bookSynopsis,
    });
    setSaving(false);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast(`Saved book "${bookTitle}"`);
    await reloadOverview();
  };

  const handleSeedCatalogue = async () => {
    setSaving(true);
    const res = await upsertAdminBook({ action: 'seed_catalogue' });
    setSaving(false);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast('Default catalogue and sample/protected spreads synced cleanly.');
    await reloadOverview();
  };

  const handleSaveChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await upsertAdminChapter({
      bookSlug: chapterBookSlug,
      tier: chapterTier,
      pageNumber: Number(chapterPageNum),
      hindiTitle: chapterHindiTitle,
      englishSubtitle: chapterEnglishSubtitle || null,
      hindiText: chapterHindiText,
      assetFileName: chapterTier === 'protected' ? chapterAssetFile : undefined,
      imagePath: chapterTier === 'preview' ? chapterAssetFile : undefined,
    });
    setSaving(false);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast(`Saved ${chapterTier} page ${chapterPageNum} for ${chapterBookSlug}`);
    setChapterHindiTitle('');
    setChapterEnglishSubtitle('');
    setChapterHindiText('');
    await reloadOverview();
  };

  const selectedBookChapters = overview?.chaptersByBook?.[chapterBookSlug] ?? {
    previewPages: [],
    protectedPages: [],
  };

  return (
    <div className="policy-page admin-page">
      <SiteHeader />
      <main id="main-content" className="app-main app-main--with-mobile-nav container-sketch policy-wrap">
        {!authReady || isLoadingAccount ? (
          <PaperSurface variant="raised" showCorners className="policy-card admin-card">
            <p>Verifying administrator permissions…</p>
          </PaperSurface>
        ) : accountRole !== 'admin' ? (
          <EmptyState
            variant="bookshelf"
            title="Admin access denied"
            description="Your account has standard reader permissions. Administrative management is enforced on the server for verified admin roles only."
            actionLabel="Back to My Books"
            actionTo="/my-books"
          />
        ) : (
          <PaperSurface variant="raised" showCorners className="policy-card admin-card">
            <span className="policy-draft-badge">Protected Admin Dashboard</span>
            <h1 className="policy-card__title">Store Operations &amp; Catalogue</h1>
            <div className="policy-card__swash" aria-hidden="true">
              <SaffronSwash variant="short" />
            </div>

            <div className="admin-tabs" role="tablist" aria-label="Admin dashboard tabs">
              {(
                [
                  ['analytics', 'Revenue & Events'],
                  ['books', 'Books & Pricing'],
                  ['chapters', 'Chapters & Previews'],
                  ['orders', 'Orders & Refunds'],
                  ['users', 'Users & Roles'],
                  ['reading', 'Reading Analytics'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  className={`admin-tab ${tab === id ? 'is-active' : ''}`}
                  onClick={() => setTab(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            {loading ? (
              <p>Loading server-verified Firestore overview…</p>
            ) : errorMsg ? (
              <p role="alert">{errorMsg}</p>
            ) : overview ? (
              <div className="admin-section">
                {tab === 'analytics' && (
                  <>
                    <div className="admin-metrics">
                      <div className="admin-metric-box">
                        <span className="admin-metric-box__label">Gross Paid Revenue</span>
                        <span className="admin-metric-box__val">
                          {formatInrFromPaise(overview.stats.grossRevenuePaise)}
                        </span>
                      </div>
                      <div className="admin-metric-box">
                        <span className="admin-metric-box__label">Net Revenue</span>
                        <span className="admin-metric-box__val">
                          {formatInrFromPaise(overview.stats.netRevenuePaise)}
                        </span>
                      </div>
                      <div className="admin-metric-box">
                        <span className="admin-metric-box__label">Refunded / Disputed</span>
                        <span className="admin-metric-box__val">
                          {formatInrFromPaise(overview.stats.refundedAmountPaise)}
                        </span>
                      </div>
                      <div className="admin-metric-box">
                        <span className="admin-metric-box__label">Paid Orders</span>
                        <span className="admin-metric-box__val">{overview.stats.paidOrdersCount}</span>
                      </div>
                      <div className="admin-metric-box">
                        <span className="admin-metric-box__label">Users / Books</span>
                        <span className="admin-metric-box__val">
                          {overview.stats.usersCount} / {overview.stats.booksCount}
                        </span>
                      </div>
                    </div>

                    <h2>Recent Payment Webhook Events</h2>
                    <div className="admin-table-wrap">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>Event</th>
                            <th>Status</th>
                            <th>Amount</th>
                            <th>Timestamp</th>
                          </tr>
                        </thead>
                        <tbody>
                          {overview.recentEvents.map((ev) => (
                            <tr key={String(ev.id)}>
                              <td><code>{String(ev.eventType || '')}</code></td>
                              <td><span className="admin-pill">{String(ev.status || '')}</span></td>
                              <td>{typeof ev.amountPaise === 'number' ? formatInrFromPaise(ev.amountPaise) : '—'}</td>
                              <td>{String(ev.createdAt || '')}</td>
                            </tr>
                          ))}
                          {overview.recentEvents.length === 0 && (
                            <tr>
                              <td colSpan={4}>No Razorpay webhook events logged yet.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    <h2>Security Audit Logs</h2>
                    <div className="admin-table-wrap">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>Action</th>
                            <th>Actor UID</th>
                            <th>Target</th>
                            <th>Timestamp</th>
                          </tr>
                        </thead>
                        <tbody>
                          {overview.auditLogs.map((log) => (
                            <tr key={String(log.id)}>
                              <td><code>{String(log.action || '')}</code></td>
                              <td><code>{String(log.actorUid || '').slice(0, 12)}</code></td>
                              <td>{String(log.targetCollection || '')}/{String(log.targetId || '')}</td>
                              <td>{String(log.createdAt || '')}</td>
                            </tr>
                          ))}
                          {overview.auditLogs.length === 0 && (
                            <tr>
                              <td colSpan={4}>No administrative audit logs yet.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}

                {tab === 'books' && (
                  <>
                    <div className="admin-inline-actions">
                      <InkButton
                        type="button"
                        variant="outline"
                        size="sm"
                        loading={saving}
                        onClick={handleSeedCatalogue}
                      >
                        Seed default Chitrayan catalogue
                      </InkButton>
                    </div>

                    <div className="admin-table-wrap">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>Slug</th>
                            <th>Title</th>
                            <th>Status</th>
                            <th>Price</th>
                            <th>Pages (Planned)</th>
                            <th>Preview</th>
                            <th>Edit</th>
                          </tr>
                        </thead>
                        <tbody>
                          {overview.books.map((b) => (
                            <tr key={String(b.id)}>
                              <td><code>{String(b.slug || b.id)}</code></td>
                              <td>{String(b.title || '')}</td>
                              <td><span className="admin-pill">{String(b.availability || '')}</span></td>
                              <td>{typeof b.pricePaise === 'number' ? formatInrFromPaise(b.pricePaise) : '—'}</td>
                              <td>{String(b.totalPages || 0)} ({String(b.plannedExtendedPages || b.totalPages || 0)})</td>
                              <td>1–{String(b.samplePageCount ?? 0)}</td>
                              <td>
                                <button
                                  type="button"
                                  className="admin-mini-btn"
                                  onClick={() => populateBookForm(b)}
                                >
                                  Edit
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <form className="admin-form-grid" onSubmit={handleSaveBook}>
                      <label className="admin-field">
                        <span>Book slug (ID)</span>
                        <input value={bookSlug} onChange={(e) => setBookSlug(e.target.value)} required />
                      </label>
                      <label className="admin-field">
                        <span>Title</span>
                        <input value={bookTitle} onChange={(e) => setBookTitle(e.target.value)} required />
                      </label>
                      <label className="admin-field">
                        <span>Hindi title</span>
                        <input value={bookHindiTitle} onChange={(e) => setBookHindiTitle(e.target.value)} />
                      </label>
                      <label className="admin-field">
                        <span>Collection</span>
                        <select
                          value={bookCollection}
                          onChange={(e) =>
                            setBookCollection(e.target.value as 'Ramayana' | 'Mahabharata' | 'Krishna')
                          }
                        >
                          <option value="Ramayana">Ramayana</option>
                          <option value="Mahabharata">Mahabharata</option>
                          <option value="Krishna">Krishna</option>
                        </select>
                      </label>
                      <label className="admin-field">
                        <span>Availability</span>
                        <select
                          value={bookAvailability}
                          onChange={(e) => setBookAvailability(e.target.value as 'available' | 'coming_soon')}
                        >
                          <option value="available">Available</option>
                          <option value="coming_soon">Coming soon</option>
                        </select>
                      </label>
                      <label className="admin-field">
                        <span>Price (INR)</span>
                        <input
                          type="number"
                          min="0"
                          value={bookPriceInr}
                          onChange={(e) => setBookPriceInr(e.target.value)}
                          placeholder="49"
                        />
                      </label>
                      <label className="admin-field">
                        <span>Active pages count</span>
                        <input
                          type="number"
                          min="1"
                          value={bookTotalPages}
                          onChange={(e) => setBookTotalPages(e.target.value)}
                        />
                      </label>
                      <label className="admin-field">
                        <span>Planned extended pages</span>
                        <input
                          type="number"
                          min="1"
                          value={bookExtendedPages}
                          onChange={(e) => setBookExtendedPages(e.target.value)}
                        />
                      </label>
                      <label className="admin-field">
                        <span>Free preview page count</span>
                        <input
                          type="number"
                          min="0"
                          value={bookSampleCount}
                          onChange={(e) => setBookSampleCount(e.target.value)}
                        />
                      </label>
                      <label className="admin-field admin-field--wide">
                        <span>Synopsis</span>
                        <textarea
                          rows={2}
                          value={bookSynopsis}
                          onChange={(e) => setBookSynopsis(e.target.value)}
                        />
                      </label>
                      <div className="admin-field--wide">
                        <InkButton type="submit" variant="primary" size="md" loading={saving}>
                          Save book &amp; pricing
                        </InkButton>
                      </div>
                    </form>
                  </>
                )}

                {tab === 'chapters' && (
                  <>
                    <div className="admin-form-grid">
                      <label className="admin-field">
                        <span>Select book</span>
                        <select
                          value={chapterBookSlug}
                          onChange={(e) => setChapterBookSlug(e.target.value)}
                        >
                          {overview.books.map((b) => (
                            <option key={String(b.id)} value={String(b.slug || b.id)}>
                              {String(b.title || b.id)}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <p>
                      Public preview pages: <strong>{selectedBookChapters.previewPages.length}</strong>{' '}
                      · Server-protected pages:{' '}
                      <strong>{selectedBookChapters.protectedPages.length}</strong>
                    </p>

                    <div className="admin-table-wrap">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>Tier</th>
                            <th>Page #</th>
                            <th>Hindi Title</th>
                            <th>Asset</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedBookChapters.previewPages.map((p) => (
                            <tr key={`prev-${String(p.pageNumber)}`}>
                              <td><span className="admin-pill">Preview</span></td>
                              <td>{String(p.pageNumber)}</td>
                              <td>{String(p.hindiTitle || '')}</td>
                              <td><code>{String(p.imagePath || '')}</code></td>
                            </tr>
                          ))}
                          {selectedBookChapters.protectedPages.map((p) => (
                            <tr key={`prot-${String(p.pageNumber)}`}>
                              <td><span className="admin-pill">Protected</span></td>
                              <td>{String(p.pageNumber)}</td>
                              <td>{String(p.hindiTitle || '')}</td>
                              <td><code>{String(p.assetFileName || '')}</code></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <form className="admin-form-grid" onSubmit={handleSaveChapter}>
                      <label className="admin-field">
                        <span>Tier</span>
                        <select
                          value={chapterTier}
                          onChange={(e) => setChapterTier(e.target.value as 'preview' | 'protected')}
                        >
                          <option value="protected">Protected (Entitlement required)</option>
                          <option value="preview">Free Preview (Public)</option>
                        </select>
                      </label>
                      <label className="admin-field">
                        <span>Page number</span>
                        <input
                          type="number"
                          min="1"
                          max="200"
                          value={chapterPageNum}
                          onChange={(e) => setChapterPageNum(e.target.value)}
                          required
                        />
                      </label>
                      <label className="admin-field">
                        <span>Hindi title</span>
                        <input
                          value={chapterHindiTitle}
                          onChange={(e) => setChapterHindiTitle(e.target.value)}
                          required
                        />
                      </label>
                      <label className="admin-field">
                        <span>English subtitle</span>
                        <input
                          value={chapterEnglishSubtitle}
                          onChange={(e) => setChapterEnglishSubtitle(e.target.value)}
                        />
                      </label>
                      <label className="admin-field">
                        <span>{chapterTier === 'protected' ? 'Server asset filename' : 'Public image path'}</span>
                        <input
                          value={chapterAssetFile}
                          onChange={(e) => setChapterAssetFile(e.target.value)}
                        />
                      </label>
                      <label className="admin-field admin-field--wide">
                        <span>Hindi story text</span>
                        <textarea
                          rows={3}
                          value={chapterHindiText}
                          onChange={(e) => setChapterHindiText(e.target.value)}
                          required
                        />
                      </label>
                      <div className="admin-field--wide">
                        <InkButton type="submit" variant="primary" size="md" loading={saving}>
                          Save chapter page
                        </InkButton>
                      </div>
                    </form>
                  </>
                )}

                {tab === 'orders' && (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Receipt / Order</th>
                          <th>User UID</th>
                          <th>Book</th>
                          <th>Amount</th>
                          <th>Status</th>
                          <th>Notes / Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overview.orders.map((o) => (
                          <tr key={String(o.id)}>
                            <td><code>{String(o.receipt || o.id)}</code></td>
                            <td><code>{String(o.uid || '').slice(0, 14)}</code></td>
                            <td>{String(o.bookTitle || o.bookSlug || '')}</td>
                            <td>{formatInrFromPaise(Number(o.amountPaise || 0))}</td>
                            <td><span className="admin-pill">{String(o.status || '')}</span></td>
                            <td>
                              {o.status === 'pending' ? (
                                <button
                                  type="button"
                                  className="admin-mini-btn"
                                  onClick={() => {
                                    void reconcileCheckoutOrder(String(o.id)).then(() => reloadOverview());
                                  }}
                                >
                                  Reconcile
                                </button>
                              ) : (
                                <span>{typeof o.failureReason === 'string' ? o.failureReason : '—'}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                        {overview.orders.length === 0 && (
                          <tr>
                            <td colSpan={6}>No orders recorded yet.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {tab === 'users' && (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Email</th>
                          <th>Verified</th>
                          <th>Role</th>
                          <th>Account Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overview.users.map((u) => {
                          const targetUid = String(u.uid || u.id);
                          const isAdminRole = u.role === 'admin';
                          const isDisabled = Boolean(u.disabled);
                          return (
                            <tr key={targetUid}>
                              <td>{String(u.displayName || 'Reader')}</td>
                              <td>{String(u.email || '—')}</td>
                              <td>{u.emailVerified ? 'Yes' : 'No'}</td>
                              <td><span className="admin-pill">{isAdminRole ? 'admin' : 'reader'}</span></td>
                              <td className="admin-inline-actions">
                                {targetUid !== userId && (
                                  <>
                                    <button
                                      type="button"
                                      className="admin-mini-btn"
                                      onClick={() => {
                                        void updateAdminUser({
                                          targetUid,
                                          role: isAdminRole ? 'reader' : 'admin',
                                        }).then(() => reloadOverview());
                                      }}
                                    >
                                      Make {isAdminRole ? 'Reader' : 'Admin'}
                                    </button>
                                    <button
                                      type="button"
                                      className="admin-mini-btn"
                                      onClick={() => {
                                        void updateAdminUser({
                                          targetUid,
                                          disabled: !isDisabled,
                                        }).then(() => reloadOverview());
                                      }}
                                    >
                                      {isDisabled ? 'Enable' : 'Disable'}
                                    </button>
                                  </>
                                )}
                                {targetUid === userId && <span>Current Admin</span>}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {tab === 'reading' && (
                  <>
                    <div className="admin-metrics">
                      <div className="admin-metric-box">
                        <span className="admin-metric-box__label">Total Saved Bookmarks</span>
                        <span className="admin-metric-box__val">
                          {overview.stats.totalBookmarksSaved}
                        </span>
                      </div>
                    </div>
                    <div className="admin-table-wrap">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>Book Slug</th>
                            <th>Active Readers</th>
                            <th>Average Page</th>
                            <th>Completed</th>
                            <th>Bookmarks</th>
                          </tr>
                        </thead>
                        <tbody>
                          {overview.readingAnalytics.map((r) => (
                            <tr key={r.bookId}>
                              <td><code>{r.bookId}</code></td>
                              <td>{r.activeReaders}</td>
                              <td>{r.averagePage}</td>
                              <td>{r.completedCount}</td>
                              <td>{r.bookmarkCount}</td>
                            </tr>
                          ))}
                          {overview.readingAnalytics.length === 0 && (
                            <tr>
                              <td colSpan={5}>No reading analytics recorded yet.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            ) : null}
          </PaperSurface>
        )}
      </main>
      <Footer />
    </div>
  );
};
