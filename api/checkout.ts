import { POST as cancelPost } from './_lib/checkout/cancel.js';
import { POST as createOrderPost } from './_lib/checkout/create-order.js';
import { POST as reconcilePost } from './_lib/checkout/reconcile.js';
import { POST as verifyPost } from './_lib/checkout/verify.js';
import {
  enforceCorsAndCsrf,
  handleCorsPreflight,
  jsonNoStore,
  withSecurityCorsHeaders,
} from './_lib/firebaseAdmin.js';

function resolveCheckoutAction(request: Request): string {
  const url = new URL(request.url, 'http://localhost');
  const explicit = (url.searchParams.get('action') || '').trim().toLowerCase();
  if (explicit) return explicit;
  const segments = url.pathname.split('/').filter(Boolean);
  return (segments[segments.length - 1] || '').toLowerCase();
}

export async function OPTIONS(request: Request): Promise<Response> {
  return handleCorsPreflight(request);
}

export async function POST(request: Request): Promise<Response> {
  const corsErr = enforceCorsAndCsrf(request);
  if (corsErr) return corsErr;
  const action = resolveCheckoutAction(request);
  let response: Response;
  switch (action) {
    case 'create-order':
      response = await createOrderPost(request);
      break;
    case 'verify':
      response = await verifyPost(request);
      break;
    case 'cancel':
      response = await cancelPost(request);
      break;
    case 'reconcile':
      response = await reconcilePost(request);
      break;
    default:
      response = jsonNoStore(
        { ok: false, code: 'CHECKOUT_ROUTE_NOT_FOUND', message: 'Unknown checkout endpoint.' },
        404,
      );
  }
  return withSecurityCorsHeaders(request, response);
}
