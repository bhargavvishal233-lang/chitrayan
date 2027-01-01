import {
  DELETE as adminBooksDelete,
  GET as adminBooksGet,
  PATCH as adminBooksPatch,
  POST as adminBooksPost,
} from './_lib/admin/books.js';
import { POST as adminChaptersPost } from './_lib/admin/chapters.js';
import { GET as adminContentGet, POST as adminContentPost } from './_lib/admin/content.js';
import {
  DELETE as adminCouponsDelete,
  GET as adminCouponsGet,
  PATCH as adminCouponsPatch,
  POST as adminCouponsPost,
} from './_lib/admin/coupons.js';
import { GET as adminMediaGet, POST as adminMediaPost } from './_lib/admin/media.js';
import { GET as adminOrdersGet, POST as adminOrdersPost } from './_lib/admin/orders.js';
import { GET as adminOverviewGet } from './_lib/admin/overview.js';
import {
  DELETE as adminReviewsDelete,
  GET as adminReviewsGet,
  PATCH as adminReviewsPatch,
} from './_lib/admin/reviews.js';
import {
  GET as adminSettingsGet,
  handleAuditLogsGet,
  POST as adminSettingsPost,
} from './_lib/admin/settings.js';
import { GET as adminStoryGet, POST as adminStoryPost } from './_lib/admin/story.js';
import {
  GET as adminUsersGet,
  PATCH as adminUsersPatch,
  POST as adminUsersPost,
} from './_lib/admin/users.js';
import {
  enforceCorsAndCsrf,
  getFirebaseAdmin,
  handleCorsPreflight,
  hasFirebaseServerConfig,
  jsonNoStore,
  requirePermission,
  withSecurityCorsHeaders,
} from './_lib/firebaseAdmin.js';

function resolveAdminResource(request: Request): string {
  const url = new URL(request.url, 'http://localhost');
  const explicit = (url.searchParams.get('resource') || '').trim().toLowerCase();
  if (explicit) return explicit;
  const segments = url.pathname.split('/').filter(Boolean);
  return (segments[segments.length - 1] || '').toLowerCase();
}

export async function OPTIONS(request: Request): Promise<Response> {
  return handleCorsPreflight(request);
}

async function routeAdmin(request: Request, method: 'GET' | 'POST' | 'PATCH' | 'DELETE'): Promise<Response> {
  const resource = resolveAdminResource(request);
  if (method === 'GET') {
    switch (resource) {
      case 'session': {
        if (!hasFirebaseServerConfig()) {
          return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
        }
        const admin = getFirebaseAdmin();
        const authRes = await requirePermission(request, admin, 'books:read');
        if ('response' in authRes) return authRes.response;
        const { ctx } = authRes;
        return jsonNoStore(
          { ok: true, uid: ctx.uid, role: ctx.role, emailVerified: ctx.emailVerified },
          200,
        );
      }
      case 'overview':
      case 'analytics':
        return adminOverviewGet(request);
      case 'books':
        return adminBooksGet(request);
      case 'story':
        return adminStoryGet(request);
      case 'media':
        return adminMediaGet(request);
      case 'users':
        return adminUsersGet(request);
      case 'orders':
      case 'payments':
        return adminOrdersGet(request);
      case 'coupons':
        return adminCouponsGet(request);
      case 'reviews':
        return adminReviewsGet(request);
      case 'content':
        return adminContentGet(request);
      case 'settings':
        return adminSettingsGet(request);
      case 'audit-logs':
        return handleAuditLogsGet(request);
      default:
        return jsonNoStore(
          { ok: false, code: 'ADMIN_ROUTE_NOT_FOUND', message: 'Unknown admin endpoint.' },
          404,
        );
    }
  }
  if (method === 'POST') {
    switch (resource) {
      case 'books':
        return adminBooksPost(request);
      case 'chapters':
        return adminChaptersPost(request);
      case 'story':
        return adminStoryPost(request);
      case 'media':
        return adminMediaPost(request);
      case 'users':
        return adminUsersPost(request);
      case 'orders':
      case 'payments':
        return adminOrdersPost(request);
      case 'coupons':
        return adminCouponsPost(request);
      case 'content':
        return adminContentPost(request);
      case 'settings':
        return adminSettingsPost(request);
      default:
        return jsonNoStore(
          { ok: false, code: 'ADMIN_ROUTE_NOT_FOUND', message: 'Unknown admin endpoint.' },
          404,
        );
    }
  }
  if (method === 'PATCH') {
    switch (resource) {
      case 'books':
        return adminBooksPatch(request);
      case 'users':
        return adminUsersPatch(request);
      case 'coupons':
        return adminCouponsPatch(request);
      case 'reviews':
        return adminReviewsPatch(request);
      default:
        return jsonNoStore(
          { ok: false, code: 'ADMIN_ROUTE_NOT_FOUND', message: 'Unknown admin endpoint.' },
          404,
        );
    }
  }
  switch (resource) {
    case 'books':
      return adminBooksDelete(request);
    case 'coupons':
      return adminCouponsDelete(request);
    case 'reviews':
      return adminReviewsDelete(request);
    default:
      return jsonNoStore(
        { ok: false, code: 'ADMIN_ROUTE_NOT_FOUND', message: 'Unknown admin endpoint.' },
        404,
      );
  }
}

export async function GET(request: Request): Promise<Response> {
  const corsErr = enforceCorsAndCsrf(request);
  if (corsErr) return corsErr;
  return withSecurityCorsHeaders(request, await routeAdmin(request, 'GET'));
}

export async function POST(request: Request): Promise<Response> {
  const corsErr = enforceCorsAndCsrf(request);
  if (corsErr) return corsErr;
  return withSecurityCorsHeaders(request, await routeAdmin(request, 'POST'));
}

export async function PATCH(request: Request): Promise<Response> {
  const corsErr = enforceCorsAndCsrf(request);
  if (corsErr) return corsErr;
  return withSecurityCorsHeaders(request, await routeAdmin(request, 'PATCH'));
}

export async function DELETE(request: Request): Promise<Response> {
  const corsErr = enforceCorsAndCsrf(request);
  if (corsErr) return corsErr;
  return withSecurityCorsHeaders(request, await routeAdmin(request, 'DELETE'));
}
