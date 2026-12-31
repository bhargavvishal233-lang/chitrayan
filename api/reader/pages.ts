import {
  enforceRateLimit,
  getSupabaseAdmin,
  hasSupabaseServerConfig,
  jsonNoStore,
  requireAuthUser,
  SLUG_PATTERN,
} from '../_lib/supabaseAdmin.js';

const SIGNED_URL_EXPIRY_SECONDS = 60;

export async function GET(request: Request): Promise<Response> {
  if (!hasSupabaseServerConfig()) {
    return jsonNoStore(
      { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Supabase backend is not configured yet.' },
      503,
    );
  }

  let admin;
  try {
    admin = getSupabaseAdmin();
  } catch (err) {
    console.error('[api/reader/pages] supabase init error', err);
    return jsonNoStore(
      { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Supabase backend is not configured yet.' },
      503,
    );
  }

  const auth = await requireAuthUser(request, admin);
  if ('response' in auth) return auth.response;
  const { user, role } = auth.ctx;

  const limited = await enforceRateLimit(admin, `reader:u:${user.id}`, 60, 60);
  if (limited) return limited;

  const reqUrl = new URL(request.url, 'http://localhost');
  const bookSlug = (reqUrl.searchParams.get('slug') || '').trim().toLowerCase();
  const mode = (reqUrl.searchParams.get('mode') || 'pages').trim().toLowerCase();

  if (!SLUG_PATTERN.test(bookSlug)) {
    return jsonNoStore(
      { ok: false, code: 'INVALID_BOOK_SLUG', message: 'Invalid book identifier.' },
      400,
    );
  }

  const { data: book, error: bookErr } = await admin
    .from('books')
    .select('id, slug, title, hindi_title, total_pages, sample_page_count')
    .eq('slug', bookSlug)
    .eq('is_published', true)
    .maybeSingle();

  if (bookErr) {
    console.error('[api/reader/pages] book lookup failed', { bookSlug, message: bookErr.message });
    return jsonNoStore(
      { ok: false, code: 'BOOK_LOOKUP_FAILED', message: 'Unable to load book metadata.' },
      500,
    );
  }

  if (!book) {
    return jsonNoStore({ ok: false, code: 'BOOK_NOT_FOUND', message: 'Book not found.' }, 404);
  }

  // Server verifies an active non-revoked entitlement bound to this user UUID (or admin role).
  let hasAccess = role === 'admin';
  if (!hasAccess) {
    const { data: entitlement, error: entErr } = await admin
      .from('entitlements')
      .select('id')
      .eq('user_id', user.id)
      .eq('book_id', book.id)
      .eq('status', 'active')
      .is('revoked_at', null)
      .maybeSingle();

    if (entErr) {
      console.error('[api/reader/pages] entitlement check failed', {
        userId: user.id,
        bookId: book.id,
        message: entErr.message,
      });
      return jsonNoStore(
        { ok: false, code: 'ENTITLEMENT_CHECK_FAILED', message: 'Unable to verify library ownership.' },
        500,
      );
    }

    hasAccess = Boolean(entitlement);
  }

  if (!hasAccess) {
    return jsonNoStore(
      {
        ok: false,
        code: 'ENTITLEMENT_REQUIRED',
        message: 'A verified purchase for this account is required to read pages beyond the free preview.',
      },
      403,
    );
  }

  if (mode === 'download') {
    const { data: firstProtected } = await admin
      .from('book_protected_pages')
      .select('storage_bucket, pdf_storage_path')
      .eq('book_id', book.id)
      .not('pdf_storage_path', 'is', null)
      .order('page_number', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (!firstProtected?.pdf_storage_path) {
      return jsonNoStore(
        {
          ok: false,
          code: 'PDF_NOT_UPLOADED',
          message: 'Downloadable PDF edition is not available in private storage yet. Please read online.',
        },
        404,
      );
    }

    const { data: signedPdf, error: pdfErr } = await admin.storage
      .from(firstProtected.storage_bucket || 'book-assets')
      .createSignedUrl(firstProtected.pdf_storage_path, SIGNED_URL_EXPIRY_SECONDS, {
        download: `${book.slug}.pdf`,
      });

    if (pdfErr || !signedPdf?.signedUrl) {
      console.error('[api/reader/pages] signed pdf failed', {
        bookSlug,
        message: pdfErr?.message,
      });
      return jsonNoStore(
        {
          ok: false,
          code: 'PDF_NOT_UPLOADED',
          message: 'Downloadable PDF edition has not been uploaded to private storage yet. Continue reading online.',
        },
        404,
      );
    }

    return jsonNoStore(
      {
        ok: true,
        bookSlug: book.slug,
        downloadUrl: signedPdf.signedUrl,
        expiresInSeconds: SIGNED_URL_EXPIRY_SECONDS,
      },
      200,
    );
  }

  const [{ data: previewRows, error: prevErr }, { data: protectedRows, error: protErr }] =
    await Promise.all([
      admin
        .from('book_preview_pages')
        .select('page_number, hindi_title, english_subtitle, hindi_text, image_path, mobile_image_path, vignette_image_path, alt_text')
        .eq('book_id', book.id)
        .order('page_number', { ascending: true }),
      admin
        .from('book_protected_pages')
        .select('page_number, hindi_title, english_subtitle, hindi_text, storage_bucket, storage_path, vignette_image_path, alt_text')
        .eq('book_id', book.id)
        .order('page_number', { ascending: true }),
    ]);

  if (prevErr || protErr) {
    console.error('[api/reader/pages] failed loading story spreads', {
      bookSlug,
      prevErr: prevErr?.message,
      protErr: protErr?.message,
    });
    return jsonNoStore(
      { ok: false, code: 'PAGES_LOAD_FAILED', message: 'Unable to load story pages.' },
      500,
    );
  }

  const previewPages = (previewRows ?? []).map((row) => ({
    pageNumber: row.page_number,
    hindiTitle: row.hindi_title,
    englishSubtitle: row.english_subtitle ?? undefined,
    hindiText: row.hindi_text,
    image: row.image_path,
    mobileImage: row.mobile_image_path ?? undefined,
    vignetteImage: row.vignette_image_path ?? undefined,
    alt: row.alt_text,
    isProtected: false,
  }));

  const protectedPages = await Promise.all(
    (protectedRows ?? []).map(async (row) => {
      const { data: signed, error: signErr } = await admin.storage
        .from(row.storage_bucket || 'book-assets')
        .createSignedUrl(row.storage_path, SIGNED_URL_EXPIRY_SECONDS);

      if (signErr) {
        console.error('[api/reader/pages] signed page asset missing or failed', {
          bookSlug,
          pageNumber: row.page_number,
          message: signErr.message,
        });
      }

      return {
        pageNumber: row.page_number,
        hindiTitle: row.hindi_title,
        englishSubtitle: row.english_subtitle ?? undefined,
        hindiText: row.hindi_text,
        image: signed?.signedUrl || '',
        vignetteImage: row.vignette_image_path ?? undefined,
        alt: row.alt_text,
        isProtected: true,
        assetAvailable: Boolean(signed?.signedUrl),
      };
    }),
  );

  return jsonNoStore(
    {
      ok: true,
      bookSlug: book.slug,
      signedUrlExpiresInSeconds: SIGNED_URL_EXPIRY_SECONDS,
      pages: [...previewPages, ...protectedPages].sort((a, b) => a.pageNumber - b.pageNumber),
    },
    200,
  );
}
