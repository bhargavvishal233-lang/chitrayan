import { POST as cancelPost } from './_lib/checkout/cancel.js';
import { POST as createOrderPost } from './_lib/checkout/create-order.js';
import { POST as reconcilePost } from './_lib/checkout/reconcile.js';
import { POST as verifyPost } from './_lib/checkout/verify.js';
import { jsonNoStore } from './_lib/firebaseAdmin.js';

function resolveCheckoutAction(request: Request): string {
  const url = new URL(request.url, 'http://localhost');
  const explicit = (url.searchParams.get('action') || '').trim().toLowerCase();
  if (explicit) return explicit;
  const segments = url.pathname.split('/').filter(Boolean);
  return (segments[segments.length - 1] || '').toLowerCase();
}

export async function POST(request: Request): Promise<Response> {
  const action = resolveCheckoutAction(request);
  switch (action) {
    case 'create-order':
      return createOrderPost(request);
    case 'verify':
      return verifyPost(request);
    case 'cancel':
      return cancelPost(request);
    case 'reconcile':
      return reconcilePost(request);
    default:
      return jsonNoStore(
        { ok: false, code: 'CHECKOUT_ROUTE_NOT_FOUND', message: 'Unknown checkout endpoint.' },
        404,
      );
  }
}
