import { POST as adminBooksPost } from './_lib/admin/books.js';
import { POST as adminChaptersPost } from './_lib/admin/chapters.js';
import { GET as adminOverviewGet } from './_lib/admin/overview.js';
import { PATCH as adminUsersPatch } from './_lib/admin/users.js';
import { jsonNoStore } from './_lib/firebaseAdmin.js';

function resolveAdminResource(request: Request): string {
  const url = new URL(request.url, 'http://localhost');
  const explicit = (url.searchParams.get('resource') || '').trim().toLowerCase();
  if (explicit) return explicit;
  const segments = url.pathname.split('/').filter(Boolean);
  return (segments[segments.length - 1] || '').toLowerCase();
}

export async function GET(request: Request): Promise<Response> {
  const resource = resolveAdminResource(request);
  if (resource === 'overview') {
    return adminOverviewGet(request);
  }
  return jsonNoStore(
    { ok: false, code: 'ADMIN_ROUTE_NOT_FOUND', message: 'Unknown admin endpoint.' },
    404,
  );
}

export async function POST(request: Request): Promise<Response> {
  const resource = resolveAdminResource(request);
  switch (resource) {
    case 'books':
      return adminBooksPost(request);
    case 'chapters':
      return adminChaptersPost(request);
    default:
      return jsonNoStore(
        { ok: false, code: 'ADMIN_ROUTE_NOT_FOUND', message: 'Unknown admin endpoint.' },
        404,
      );
  }
}

export async function PATCH(request: Request): Promise<Response> {
  const resource = resolveAdminResource(request);
  if (resource === 'users') {
    return adminUsersPatch(request);
  }
  return jsonNoStore(
    { ok: false, code: 'ADMIN_ROUTE_NOT_FOUND', message: 'Unknown admin endpoint.' },
    404,
  );
}
