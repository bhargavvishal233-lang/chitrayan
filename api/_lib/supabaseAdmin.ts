import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

export type AppRole = 'reader' | 'admin';

export interface AuthenticatedContext {
  user: User;
  role: AppRole;
}

export interface ErrorPayload {
  ok: false;
  code: string;
  message: string;
}

/**
 * Returns non-secret server Supabase configuration flags.
 */
export function getSupabaseServerConfig(): { url: string | null; secretKey: string | null } {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim() || null;
  const secretKey =
    (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim() || null;
  return { url, secretKey };
}

export function hasSupabaseServerConfig(): boolean {
  const cfg = getSupabaseServerConfig();
  return Boolean(cfg.url && cfg.secretKey);
}

/**
 * Creates a fresh stateless Supabase admin client backed by the server-only secret key.
 */
export function getSupabaseAdmin(): SupabaseClient {
  const { url, secretKey } = getSupabaseServerConfig();
  if (!url || !secretKey) {
    throw new Error('BACKEND_NOT_CONFIGURED');
  }
  return createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Returns a JSON response with strict no-store cache headers to prevent shared/browser caching
 * of user state, signed asset URLs, and checkout payloads.
 */
export function jsonNoStore<T>(data: T, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      Pragma: 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('authorization') || request.headers.get('Authorization');
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() || 'unknown';
  }
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

/**
 * Validates the Supabase bearer JWT server-side using Auth `getUser(token)` and loads the role
 * strictly from `public.profiles` (never from client-editable JWT user_metadata).
 */
export async function requireAuthUser(
  request: Request,
  admin: SupabaseClient,
): Promise<{ ok: true; ctx: AuthenticatedContext } | { ok: false; response: Response }> {
  const token = extractBearerToken(request);
  if (!token) {
    return {
      ok: false,
      response: jsonNoStore<ErrorPayload>(
        {
          ok: false,
          code: 'UNAUTHORIZED',
          message: 'Please sign in to continue.',
        },
        401,
      ),
    };
  }

  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) {
    return {
      ok: false,
      response: jsonNoStore<ErrorPayload>(
        {
          ok: false,
          code: 'INVALID_SESSION',
          message: 'Your session is missing or expired. Please sign in again.',
        },
        401,
      ),
    };
  }

  const { data: profileRow, error: profileErr } = await admin
    .from('profiles')
    .select('role')
    .eq('id', data.user.id)
    .maybeSingle();

  if (profileErr) {
    console.error('[api/auth] failed reading profile role', {
      userId: data.user.id,
      message: profileErr.message,
    });
  }

  const role: AppRole = profileRow?.role === 'admin' ? 'admin' : 'reader';
  return {
    ok: true,
    ctx: { user: data.user, role },
  };
}

/**
 * Enforces an atomic DB-backed sliding/fixed window rate limit across serverless instances.
 */
export async function enforceRateLimit(
  admin: SupabaseClient,
  key: string,
  maxHits: number,
  windowSeconds: number,
): Promise<Response | null> {
  const { data, error } = await admin.rpc('chitrayan_check_rate_limit', {
    p_key: key,
    p_max_hits: maxHits,
    p_window_seconds: windowSeconds,
  });

  if (error) {
    console.error('[api/rate-limit] check failed', { key, message: error.message });
    return jsonNoStore<ErrorPayload>(
      {
        ok: false,
        code: 'RATE_LIMIT_CHECK_FAILED',
        message: 'Service temporarily unavailable. Please try again shortly.',
      },
      503,
    );
  }

  if (data === false) {
    return jsonNoStore<ErrorPayload>(
      {
        ok: false,
        code: 'RATE_LIMITED',
        message: 'Too many requests in a short window. Please wait a minute and retry.',
      },
      429,
    );
  }

  return null;
}

/**
 * Parses a JSON body safely and rejects payloads exceeding `maxBytes`.
 */
export async function readJsonBody(
  request: Request,
  maxBytes = 32768,
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; response: Response }> {
  let rawText: string;
  try {
    const buf = await request.arrayBuffer();
    if (buf.byteLength > maxBytes) {
      return {
        ok: false,
        response: jsonNoStore<ErrorPayload>(
          { ok: false, code: 'PAYLOAD_TOO_LARGE', message: 'Request payload is too large.' },
          413,
        ),
      };
    }
    rawText = Buffer.from(buf).toString('utf8');
  } catch {
    return {
      ok: false,
      response: jsonNoStore<ErrorPayload>(
        { ok: false, code: 'INVALID_BODY', message: 'Unable to read request body.' },
        400,
      ),
    };
  }

  try {
    const parsed: unknown = rawText ? JSON.parse(rawText) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ok: false,
        response: jsonNoStore<ErrorPayload>(
          { ok: false, code: 'INVALID_JSON', message: 'Expected a JSON object body.' },
          400,
        ),
      };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return {
      ok: false,
      response: jsonNoStore<ErrorPayload>(
        { ok: false, code: 'INVALID_JSON', message: 'Malformed JSON body.' },
        400,
      ),
    };
  }
}

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$/;
