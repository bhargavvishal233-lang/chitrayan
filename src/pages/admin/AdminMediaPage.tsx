import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useStore } from '../../state/storeContext';
import { adminGetMedia, adminMediaAction, type MediaAssetItem } from '../../lib/adminApi';
import { AdminLayout } from '../../components/admin/AdminLayout';

export const AdminMediaPage: React.FC = () => {
  const { withAdminAuth, showToast } = useStore();
  const [assets, setAssets] = useState<MediaAssetItem[]>([]);
  const [capabilities, setCapabilities] = useState<Record<string, unknown> | null>(null);
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  const [folder, setFolder] = useState('all');
  const [search, setSearch] = useState('');
  const [filterFlag, setFilterFlag] = useState<'all' | 'unused' | 'duplicates' | 'protected'>('all');

  const [uploadTier, setUploadTier] = useState<'protected' | 'public'>('protected');
  const [uploadFolder, setUploadFolder] = useState('samudra-ke-us-paar');
  const [uploadAlt, setUploadAlt] = useState('');
  const [uploading, setUploading] = useState(false);

  const [editingAltId, setEditingAltId] = useState<string | null>(null);
  const [altDraft, setAltDraft] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const res = await withAdminAuth((token) => adminGetMedia(token));
    setLoading(false);
    if (res.ok) {
      setAssets(res.assets);
      setCapabilities(res.capabilities);
      setSummary(res.summary);
    } else {
      showToast(res.message);
    }
  }, [withAdminAuth, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const folders = useMemo(
    () => ['all', ...Array.from(new Set(assets.map((a) => a.folder)))],
    [assets],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((a) => {
      if (folder !== 'all' && a.folder !== folder) return false;
      if (filterFlag === 'unused' && !a.isUnused) return false;
      if (filterFlag === 'duplicates' && a.duplicateCount <= 1) return false;
      if (filterFlag === 'protected' && a.tier !== 'protected') return false;
      if (q && !`${a.fileName} ${a.folder} ${a.altText}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [assets, folder, filterFlag, search]);

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4_800_000) {
      showToast('File exceeds 4.8 MB upload envelope.');
      e.target.value = '';
      return;
    }
    setUploading(true);
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      const base64Data = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      const res = await withAdminAuth((token) =>
        adminMediaAction(token, {
          fileName: file.name,
          tier: uploadTier,
          folder: uploadFolder,
          base64Data,
          altText: uploadAlt || file.name,
        }),
      );
      setUploading(false);
      if (!res.ok) {
        showToast(res.message);
        return;
      }
      showToast(`Imported "${res.asset?.fileName}" via ${capabilities?.driver || 'storage adapter'}.`);
      setUploadAlt('');
      await load();
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const saveAltText = async (assetId: string) => {
    const res = await withAdminAuth((token) =>
      adminMediaAction(token, { action: 'update_metadata', assetId, altText: altDraft }),
    );
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    setEditingAltId(null);
    showToast('Updated asset alt text metadata.');
    await load();
  };

  const providers =
    (capabilities?.recommendedNoCostProviders as Array<{
      id: string;
      name: string;
      freeTierSummary: string;
      notes: string;
    }>) || [];

  return (
    <AdminLayout
      title="Media Library & Protected Asset Storage"
      subtitle="Spark-safe repository storage adapter (`server-assets/` & `public/art/`) with SHA-256 duplicate & unused detection."
    >
      <div className="admin-kpi-grid">
        <div className="admin-kpi-card">
          <span className="admin-kpi-card__label">Total Bundled Assets</span>
          <span className="admin-kpi-card__value">{summary.totalFiles ?? 0}</span>
          <span className="admin-kpi-card__hint">
            {((summary.totalBytes ?? 0) / (1024 * 1024)).toFixed(2)} MB total
          </span>
        </div>
        <div className="admin-kpi-card">
          <span className="admin-kpi-card__label">Protected Story Assets</span>
          <span className="admin-kpi-card__value">{summary.protectedCount ?? 0}</span>
          <span className="admin-kpi-card__hint">Outside public webroot (`server-assets/`)</span>
        </div>
        <div className="admin-kpi-card">
          <span className="admin-kpi-card__label">SHA-256 Duplicates</span>
          <span className="admin-kpi-card__value">{summary.duplicateFilesCount ?? 0}</span>
          <span className="admin-kpi-card__hint">Automatic checksum scan</span>
        </div>
        <div className="admin-kpi-card">
          <span className="admin-kpi-card__label">Unused Files</span>
          <span className="admin-kpi-card__value">{summary.unusedCount ?? 0}</span>
          <span className="admin-kpi-card__hint">Unreferenced in catalogue/CMS</span>
        </div>
      </div>

      <section className="admin-panel">
        <div className="admin-toolbar">
          <div>
            <strong>Repository-Backed Asset Upload / Replacement</strong>
            <p className="admin-page-sub">
              Runtime mode:{' '}
              <strong>
                {capabilities?.writableInCurrentRuntime
                  ? 'Local writable workspace (writes cleanly to server-assets/ or public/art/ for Git deploy)'
                  : 'Vercel read-only serverless runtime (use local dev upload + Git commit, or approve a zero-cost external object store below)'}
              </strong>
            </p>
          </div>
          <span className="adm-status adm-status--ok">Firebase Spark Safe (No Storage Billing)</span>
        </div>

        <div className="admin-form-inputs">
          <div className="admin-input-group">
            <label htmlFor="med-tier">Security Tier</label>
            <select
              id="med-tier"
              value={uploadTier}
              onChange={(e) => setUploadTier(e.target.value as 'protected' | 'public')}
            >
              <option value="protected">Protected Book Asset (`server-assets/protected-books/`)</option>
              <option value="public">Public Storefront Preview (`public/art/`)</option>
            </select>
          </div>
          <div className="admin-input-group">
            <label htmlFor="med-folder">Book Folder</label>
            <input
              id="med-folder"
              value={uploadFolder}
              onChange={(e) => setUploadFolder(e.target.value)}
            />
          </div>
          <div className="admin-input-group">
            <label htmlFor="med-alt">Default Alt Text</label>
            <input
              id="med-alt"
              value={uploadAlt}
              onChange={(e) => setUploadAlt(e.target.value)}
              placeholder="Descriptive illustration caption"
            />
          </div>
          <div className="admin-input-group">
            <label htmlFor="med-file">Upload / Replace (.webp, .png, .jpg, .pdf)</label>
            <input
              id="med-file"
              type="file"
              accept=".webp,.png,.jpg,.jpeg,.pdf"
              disabled={uploading}
              onChange={handleUploadFile}
            />
          </div>
        </div>

        {providers.length > 0 && (
          <details>
            <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
              No-Cost Persistent Storage Options for Runtime Production Uploads (Before Connecting External Providers)
            </summary>
            <ul style={{ margin: '8px 0 0', paddingLeft: '18px', fontSize: '0.86rem' }}>
              {providers.map((p) => (
                <li key={p.id}>
                  <strong>{p.name}:</strong> {p.freeTierSummary} — {p.notes}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section className="admin-panel">
        <div className="admin-toolbar">
          <div className="admin-chip-row">
            {folders.map((f) => (
              <button
                key={f}
                type="button"
                className={`admin-chip ${folder === f ? 'is-active' : ''}`}
                onClick={() => setFolder(f)}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="admin-chip-row">
            {(
              [
                ['all', 'All files'],
                ['protected', 'Protected'],
                ['duplicates', 'Duplicates'],
                ['unused', 'Unused'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`admin-chip ${filterFlag === id ? 'is-active' : ''}`}
                onClick={() => setFilterFlag(id)}
              >
                {label}
              </button>
            ))}
          </div>

          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search filename or alt…"
            style={{
              padding: '6px 10px',
              borderRadius: '8px',
              border: '1.2px solid var(--adm-border)',
              background: 'var(--adm-bg)',
            }}
          />
        </div>

        {loading ? (
          <div className="admin-skeleton" />
        ) : (
          <div className="media-grid">
            {filtered.map((a) => (
              <article key={a.id} className="media-card">
                {a.tier === 'public' && a.mimeType.startsWith('image/') ? (
                  <img src={a.publicOrApiPath} alt={a.altText || a.fileName} className="media-card__thumb" />
                ) : (
                  <div
                    className="media-card__thumb"
                    style={{
                      display: 'grid',
                      placeItems: 'center',
                      textAlign: 'center',
                      padding: '8px',
                      fontSize: '0.8rem',
                    }}
                  >
                    <div>
                      <strong>Protected File</strong>
                      <div>{a.mimeType}</div>
                    </div>
                  </div>
                )}

                <strong style={{ fontSize: '0.86rem', wordBreak: 'break-word' }}>{a.fileName}</strong>
                <small className="admin-page-sub">
                  {a.folder} · {(a.sizeBytes / 1024).toFixed(1)} KB
                  {a.width && a.height ? ` · ${a.width}×${a.height}` : ''}
                </small>

                <div className="admin-chip-row">
                  <span className={`adm-status ${a.tier === 'protected' ? 'adm-status--bad' : 'adm-status--ok'}`}>
                    {a.tier}
                  </span>
                  {a.duplicateCount > 1 && <span className="adm-status adm-status--warn">Duplicate</span>}
                  {a.isUnused && <span className="adm-status adm-status--draft">Unused</span>}
                </div>

                {editingAltId === a.id ? (
                  <div style={{ display: 'grid', gap: '6px' }}>
                    <input
                      value={altDraft}
                      onChange={(e) => setAltDraft(e.target.value)}
                      placeholder="Descriptive alt text"
                    />
                    <div className="admin-chip-row">
                      <button
                        type="button"
                        className="admin-mini-btn"
                        onClick={() => void saveAltText(a.id)}
                      >
                        Save alt
                      </button>
                      <button
                        type="button"
                        className="admin-mini-btn"
                        onClick={() => setEditingAltId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="admin-mini-btn"
                    onClick={() => {
                      setEditingAltId(a.id);
                      setAltDraft(a.altText);
                    }}
                  >
                    {a.altText ? 'Edit alt text' : 'Add alt text'}
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </AdminLayout>
  );
};
