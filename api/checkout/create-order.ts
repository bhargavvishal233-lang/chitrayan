import crypto from 'node:crypto';
import {
  enforceRateLimit,
  getClientIp,
  getSupabaseAdmin,
  hasSupabaseServerConfig,
  jsonNoStore,
  readJsonBody,
  requireAuthUser,
  SLUG_PATTERN,
} from '../_lib/supabaseAdmin.js';
import { getRazorpayClient, isRazorpayConfigured } from '../_lib/razorpayClient.js';

export async function POST(request: Request): Promise<Response> {
  if (!hasSupabaseServerConfig()) {
    return jsonNoStore(
      {
        ok: false,
        code: 'BACKEND_NOT_CONFIGURED',
        message: 'Supabase backend environment variables are not configured yet.',
      },
      503,
    );
  }

  let admin;
  try {
    admin = getSupabaseAdmin();
  } catch (err) {
    console.error('[api/checkout/create-order] supabase init error', err);
    return jsonNoStore(
      {
        ok: false,
        code: 'BACKEND_NOT_CONFIGURED',
        message: 'Supabase backend environment variables are not configured yet.',
      },
      503,
    );
  }

  const auth = await requireAuthUser(request, admin);
  if ('response' in auth) return auth.response;
  const { user } = auth.ctx;

  const ip = getClientIp(request);
  const limitedUser = await enforceRateLimit(admin, `create-order:u:${user.id}`, 15, 60);
  if (limitedUser) return limitedUser;
  const limitedIp = await enforceRateLimit(admin, `create-order:ip:${ip}`, 30, 60);
  if (limitedIp) return limitedIp;

  const bodyRes = await readJsonBody(request, 8192);
  if ('response' in bodyRes) return bodyRes.response;
  const body = bodyRes.data;

  // Reject attempts to pass pricing, currency, ownership, or user identity from client.
  if (
    body.amountPaise !== undefined ||
    body.pricePaise !== undefined ||
    body.amount !== undefined ||
    body.currency !== undefined ||
    body.userId !== undefined ||
    body.status !== undefined
  ) {
    return jsonNoStore(
      {
        ok: false,
        code: 'CLIENT_PRICE_FORBIDDEN',
        message: 'Pricing, currency, and account identity are derived exclusively by the server.',
      },
      400,
    );
  }

  const rawSlug = typeof body.bookSlug === 'string' ? body.bookSlug : typeof body.slug === 'string' ? body.slug : '';
  const bookSlug = rawSlug.trim().toLowerCase();
  if (!SLUG_PATTERN.test(bookSlug)) {
    return jsonNoStore(
      {
        ok: false,
        code: 'INVALID_BOOK_SLUG',
        message: 'Invalid book identifier.',
      },
      400,
    );
  }

  if (!isRazorpayConfigured()) {
    return jsonNoStore(
      {
        ok: false,
        code: 'PAYMENT_NOT_CONFIGURED',
        message:
          'Razorpay Test Mode credentials are not configured yet. Checkout is temporarily disabled and no order or access was created.',
      },
      503,
    );
  }

  const { data: book, error: bookErr } = await admin
    .from('books')
    .select('id, slug, title, price_paise, currency, availability, is_published')
    .eq('slug', bookSlug)
    .eq('is_published', true)
    .maybeSingle();

  if (bookErr) {
    console.error('[api/checkout/create-order] book lookup error', {
      bookSlug,
      message: bookErr.message,
    });
    return jsonNoStore(
      {
        ok: false,
        code: 'BOOK_LOOKUP_FAILED',
        message: 'Unable to load book details right now.',
      },
      500,
    );
  }

  if (!book) {
    return jsonNoStore(
      { ok: false, code: 'BOOK_NOT_FOUND', message: 'Requested book was not found.' },
      404,
    );
  }

  if (book.availability !== 'available' || !book.price_paise || book.price_paise <= 0) {
    return jsonNoStore(
      {
        ok: false,
        code: 'BOOK_NOT_FOR_SALE',
        message: 'This forthcoming title is not open for purchase yet.',
      },
      409,
    );
  }

  const { data: existingEntitlement, error: entErr } = await admin
    .from('entitlements')
    .select('id')
    .eq('user_id', user.id)
    .eq('book_id', book.id)
    .eq('status', 'active')
    .is('revoked_at', null)
    .maybeSingle();

  if (entErr) {
    console.error('[api/checkout/create-order] entitlement lookup error', {
      userId: user.id,
      bookId: book.id,
      message: entErr.message,
    });
    return jsonNoStore(
      { ok: false, code: 'ENTITLEMENT_CHECK_FAILED', message: 'Unable to verify ownership status.' },
      500,
    );
  }

  if (existingEntitlement) {
    return jsonNoStore(
      {
        ok: false,
        code: 'ALREADY_OWNED',
        message: 'You already own this edition in My Books.',
      },
      409,
    );
  }

  const { client: razorpay, keyId } = getRazorpayClient();

  // Reuse an active pending order for this (user, book) to prevent duplicate checkouts.
  const { data: pendingOrder, error: pendingErr } = await admin
    .from('orders')
    .select('id, provider_order_id, amount_paise, currency, status, receipt, created_at')
    .eq('user_id', user.id)
    .eq('book_id', book.id)
    .eq('status', 'pending')
    .maybeSingle();

  if (pendingErr) {
    console.error('[api/checkout/create-order] pending lookup failed', {
      userId: user.id,
      bookId: book.id,
      message: pendingErr.message,
    });
    return jsonNoStore(
      { ok: false, code: 'ORDER_LOOKUP_FAILED', message: 'Unable to check existing orders.' },
      500,
    );
  }

  if (pendingOrder && pendingOrder.provider_order_id) {
    return jsonNoStore(
      {
        ok: true,
        reused: true,
        keyId,
        mode: 'test',
        order: {
          id: pendingOrder.id,
          providerOrderId: pendingOrder.provider_order_id,
          bookSlug: book.slug,
          bookTitle: book.title,
          amountPaise: pendingOrder.amount_paise,
          currency: pendingOrder.currency,
          status: pendingOrder.status,
          receipt: pendingOrder.receipt,
          createdAtIso: pendingOrder.created_at,
        },
      },
      200,
    );
  }

  const receipt = pendingOrder?.receipt ?? `ch_${crypto.randomBytes(12).toString('hex')}`;
  let orderRow = pendingOrder;

  if (!orderRow) {
    const { data: inserted, error: insertErr } = await admin
      .from('orders')
      .insert({
        user_id: user.id,
        book_id: book.id,
        amount_paise: book.price_paise,
        currency: book.currency,
        status: 'pending',
        provider: 'razorpay',
        receipt,
      })
      .select('id, provider_order_id, amount_paise, currency, status, receipt, created_at')
      .single();

    if (insertErr || !inserted) {
      // Handle rare concurrent double-click race on unique pending index gracefully
      if (insertErr?.code === '23505') {
        const { data: raceOrder } = await admin
          .from('orders')
          .select('id, provider_order_id, amount_paise, currency, status, receipt, created_at')
          .eq('user_id', user.id)
          .eq('book_id', book.id)
          .eq('status', 'pending')
          .maybeSingle();

        if (raceOrder?.provider_order_id) {
          return jsonNoStore(
            {
              ok: true,
              reused: true,
              keyId,
              mode: 'test',
              order: {
                id: raceOrder.id,
                providerOrderId: raceOrder.provider_order_id,
                bookSlug: book.slug,
                bookTitle: book.title,
                amountPaise: raceOrder.amount_paise,
                currency: raceOrder.currency,
                status: raceOrder.status,
                receipt: raceOrder.receipt,
                createdAtIso: raceOrder.created_at,
              },
            },
            200,
          );
        }
      }

      console.error('[api/checkout/create-order] order insert failed', {
        userId: user.id,
        bookId: book.id,
        message: insertErr?.message,
      });
      return jsonNoStore(
        { ok: false, code: 'ORDER_CREATE_FAILED', message: 'Unable to initiate order.' },
        500,
      );
    }

    orderRow = inserted;
  }

  try {
    const rzpOrder = await razorpay.orders.create({
      amount: book.price_paise,
      currency: book.currency,
      receipt,
      notes: {
        order_id: orderRow.id,
        user_id: user.id,
        book_id: book.id,
        book_slug: book.slug,
      },
    });

    const { error: updateErr } = await admin
      .from('orders')
      .update({
        provider_order_id: rzpOrder.id,
        metadata: {
          razorpay_order_status: rzpOrder.status,
        },
      })
      .eq('id', orderRow.id);

    if (updateErr) {
      console.error('[api/checkout/create-order] failed persisting provider_order_id', {
        orderId: orderRow.id,
        message: updateErr.message,
      });
      return jsonNoStore(
        { ok: false, code: 'ORDER_PERSIST_FAILED', message: 'Unable to record gateway order ID.' },
        500,
      );
    }

    return jsonNoStore(
      {
        ok: true,
        reused: false,
        keyId,
        mode: 'test',
        order: {
          id: orderRow.id,
          providerOrderId: rzpOrder.id,
          bookSlug: book.slug,
          bookTitle: book.title,
          amountPaise: orderRow.amount_paise,
          currency: orderRow.currency,
          status: orderRow.status,
          receipt: orderRow.receipt,
          createdAtIso: orderRow.created_at,
        },
      },
      201,
    );
  } catch (err) {
    console.error('[api/checkout/create-order] razorpay orders.create error', {
      orderId: orderRow.id,
      error: err instanceof Error ? err.message : String(err),
    });

    await admin
      .from('orders')
      .update({
        status: 'failed',
        failure_reason: 'Gateway order initialization failed',
      })
      .eq('id', orderRow.id)
      .eq('status', 'pending');

    return jsonNoStore(
      {
        ok: false,
        code: 'PAYMENT_GATEWAY_ERROR',
        message: 'Payment gateway could not initialize the order. Please try again.',
      },
      502,
    );
  }
}
