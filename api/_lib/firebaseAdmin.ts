import crypto from 'node:crypto';
import {
  cert,
  getApp,
  getApps,
  initializeApp,
  type App,
} from 'firebase-admin/app';
import { getAuth, type Auth, type DecodedIdToken } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

export type AppRole = 'reader' | 'content_editor' | 'admin' | 'owner';
export type AdminRequiredTier = 'staff' | 'admin' | 'owner';
export type AdminPermission =
  | 'books:read'
  | 'books:write'
  | 'story:write'
  | 'media:write'
  | 'content:write'
  | 'reviews:moderate'
  | 'analytics:read'
  | 'users:read'
  | 'users:manage'
  | 'sessions:revoke'
  | 'roles:manage'
  | 'orders:read'
  | 'orders:reconcile'
  | 'orders:refund'
  | 'coupons:manage'
  | 'settings:manage'
  | 'auditLogs:read';

const ROLE_PERMISSIONS: Record<AppRole, ReadonlySet<AdminPermission>> = {
  reader: new Set<AdminPermission>(),
  content_editor: new Set<AdminPermission>([
    'books:read',
    'books:write',
    'story:write',
    'media:write',
    'content:write',
    'reviews:moderate',
    'analytics:read',
  ]),
  admin: new Set<AdminPermission>([
    'books:read',
    'books:write',
    'story:write',
    'media:write',
    'content:write',
    'reviews:moderate',
    'analytics:read',
    'users:read',
    'users:manage',
    'sessions:revoke',
    'orders:read',
    'orders:reconcile',
    'coupons:manage',
    'auditLogs:read',
  ]),
  owner: new Set<AdminPermission>([
    'books:read',
    'books:write',
    'story:write',
    'media:write',
    'content:write',
    'reviews:moderate',
    'analytics:read',
    'users:read',
    'users:manage',
    'sessions:revoke',
    'roles:manage',
    'orders:read',
    'orders:reconcile',
    'orders:refund',
    'coupons:manage',
    'settings:manage',
    'auditLogs:read',
  ]),
};

export function hasPermission(role: AppRole, permission: AdminPermission): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export function parseAppRole(raw: unknown): AppRole {
  if (raw === 'owner' || raw === 'admin' || raw === 'content_editor') {
    return raw;
  }
  return 'reader';
}

export function isStaffRole(role: AppRole): boolean {
  return role === 'owner' || role === 'admin' || role === 'content_editor';
}

export function isFullAdminRole(role: AppRole): boolean {
  return role === 'owner' || role === 'admin';
}

export function isOwnerRole(role: AppRole): boolean {
  return role === 'owner';
}

export function roleMeetsTier(role: AppRole, tier: AdminRequiredTier): boolean {
  if (tier === 'owner') return isOwnerRole(role);
  if (tier === 'admin') return isFullAdminRole(role);
  return isStaffRole(role);
}

export interface AuthenticatedContext {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string;
  role: AppRole;
  token: DecodedIdToken;
}

export interface ErrorPayload {
  ok: false;
  code: string;
  message: string;
}

interface ServiceAccountEnv {
  projectId: string | null;
  clientEmail: string | null;
  privateKey: string | null;
  isEmulator: boolean;
}

export function getFirebaseServerConfig(): ServiceAccountEnv {
  const isEmulator = Boolean(
    process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST,
  );

  const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as {
        project_id?: string;
        client_email?: string;
        private_key?: string;
      };
      return {
        projectId: parsed.project_id?.trim() || null,
        clientEmail: parsed.client_email?.trim() || null,
        privateKey: parsed.private_key ? parsed.private_key.replace(/\\n/g, '\n') : null,
        isEmulator,
      };
    } catch {
      console.error('[api/firebase] malformed FIREBASE_SERVICE_ACCOUNT_JSON');
    }
  }

  const projectId =
    (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '').trim() ||
    (isEmulator ? 'demo-chitrayan' : null);
  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim() || null;
  const rawKey = (process.env.FIREBASE_PRIVATE_KEY || '').trim();
  const privateKey = rawKey ? rawKey.replace(/\\n/g, '\n') : null;

  return { projectId, clientEmail, privateKey, isEmulator };
}

export function hasFirebaseServerConfig(): boolean {
  const cfg = getFirebaseServerConfig();
  if (cfg.isEmulator) return Boolean(cfg.projectId);
  return Boolean(cfg.projectId && cfg.clientEmail && cfg.privateKey);
}

export function getFirebaseAdmin(): { app: App; auth: Auth; db: Firestore } {
  const cfg = getFirebaseServerConfig();
  if (!hasFirebaseServerConfig() || !cfg.projectId) {
    throw new Error('BACKEND_NOT_CONFIGURED');
  }

  let app: App;
  if (getApps().length > 0) {
    app = getApp();
  } else if (cfg.isEmulator && (!cfg.clientEmail || !cfg.privateKey)) {
    app = initializeApp({ projectId: cfg.projectId });
  } else {
    app = initializeApp({
      credential: cert({
        projectId: cfg.projectId,
        clientEmail: cfg.clientEmail!,
        privateKey: cfg.privateKey!,
      }),
      projectId: cfg.projectId,
    });
  }

  return {
    app,
    auth: getAuth(app),
    db: getFirestore(app),
  };
}

function resolveAllowedCorsOrigin(request?: Request): string | null {
  if (!request) return null;
  const origin = (request.headers.get('origin') || '').trim();
  if (!origin) return null;

  const configuredOrigin = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  const vercelUrlOrigin = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL.trim()}` : '';
  const staticAllowed = new Set(
    [
      'https://chitrayan-tau.vercel.app',
      'https://chitryan.firebaseapp.com',
      'https://chitryan.web.app',
      configuredOrigin,
      vercelUrlOrigin,
    ].filter(Boolean),
  );

  if (staticAllowed.has(origin)) return origin;

  // Allow HTTPS Chitrayan Vercel preview URLs and local dev hosts outside production builds.
  if (/^https:\/\/chitrayan[a-z0-9-]*\.vercel\.app$/i.test(origin)) {
    return origin;
  }
  if (
    process.env.VERCEL_ENV !== 'production' &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d{2,5})?$/i.test(origin)
  ) {
    return origin;
  }

  return null;
}

export function enforceCorsAndCsrf(request: Request): Response | null {
  const origin = (request.headers.get('origin') || '').trim();
  const method = (request.method || 'GET').toUpperCase();
  const isMutating = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';

  if (origin) {
    const allowed = resolveAllowedCorsOrigin(request);
    if (!allowed) {
      return jsonNoStore<ErrorPayload>(
        {
          ok: false,
          code: 'CORS_ORIGIN_DENIED',
          message: 'Cross-origin request denied by server CORS policy.',
        },
        403,
      );
    }
  } else if (isMutating) {
    const fetchSite = (request.headers.get('sec-fetch-site') || '').trim().toLowerCase();
    if (fetchSite === 'cross-site') {
      return jsonNoStore<ErrorPayload>(
        {
          ok: false,
          code: 'CSRF_ORIGIN_DENIED',
          message: 'Cross-site state-changing request rejected.',
        },
        403,
      );
    }
  }

  return null;
}

export function handleCorsPreflight(request: Request): Response {
  const origin = (request.headers.get('origin') || '').trim();
  const allowed = resolveAllowedCorsOrigin(request);
  if (origin && !allowed) {
    return jsonNoStore<ErrorPayload>(
      {
        ok: false,
        code: 'CORS_ORIGIN_DENIED',
        message: 'Origin not allowed.',
      },
      403,
    );
  }
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept',
    'Access-Control-Max-Age': '600',
    'Cache-Control': 'private, no-store',
    Vary: 'Origin',
  };
  if (allowed) {
    headers['Access-Control-Allow-Origin'] = allowed;
  }
  return new Response(null, { status: 204, headers });
}

export function withSecurityCorsHeaders(request: Request, response: Response): Response {
  const allowedOrigin = resolveAllowedCorsOrigin(request);
  if (!allowedOrigin) return response;
  const nextHeaders = new Headers(response.headers);
  nextHeaders.set('Access-Control-Allow-Origin', allowedOrigin);
  nextHeaders.set('Vary', 'Origin');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: nextHeaders,
  });
}

export function jsonNoStore<T>(data: T, status = 200, request?: Request): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'private, no-store, no-cache, must-revalidate',
    Pragma: 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    Vary: 'Origin',
  };
  const allowedOrigin = resolveAllowedCorsOrigin(request);
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
  }
  return new Response(JSON.stringify(data), { status, headers });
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
 * Verifies the Firebase ID Token server-side (`checkRevoked = true`) and resolves the
 * authoritative role from `users/{uid}` in Firestore (never trusting client claims alone).
 */
export async function requireAuthentication(
  request: Request,
  admin: { auth: Auth; db: Firestore },
): Promise<{ ctx: AuthenticatedContext } | { response: Response }> {
  const token = extractBearerToken(request);
  if (!token) {
    return {
      response: jsonNoStore<ErrorPayload>(
        { ok: false, code: 'UNAUTHORIZED', message: 'Please sign in to continue.' },
        401,
        request,
      ),
    };
  }

  let decoded: DecodedIdToken;
  try {
    decoded = await admin.auth.verifyIdToken(token, true);
  } catch (err) {
    console.error('[api/auth] ID token verification failed', {
      error: err instanceof Error ? err.message : String(err),
    });
    return {
      response: jsonNoStore<ErrorPayload>(
        {
          ok: false,
          code: 'INVALID_SESSION',
          message: 'Your session expired or was revoked. Please sign in again.',
        },
        401,
        request,
      ),
    };
  }

  const userRef = admin.db.collection('users').doc(decoded.uid);
  const userSnap = await userRef.get();
  const userData = userSnap.data();

  if (userData?.disabled === true) {
    return {
      response: jsonNoStore<ErrorPayload>(
        { ok: false, code: 'ACCOUNT_DISABLED', message: 'This account has been disabled.' },
        403,
        request,
      ),
    };
  }

  const role: AppRole = parseAppRole(userData?.role);
  const email = typeof decoded.email === 'string' ? decoded.email : null;
  const displayName =
    (typeof userData?.displayName === 'string' && userData.displayName.trim()) ||
    (typeof decoded.name === 'string' && decoded.name.trim()) ||
    (email ? email.split('@')[0] : 'Reader');

  return {
    ctx: {
      uid: decoded.uid,
      email,
      emailVerified: Boolean(decoded.email_verified),
      displayName,
      role,
      token: decoded,
    },
  };
}

export async function requireAuthUser(
  request: Request,
  admin: { auth: Auth; db: Firestore },
): Promise<{ ctx: AuthenticatedContext } | { response: Response }> {
  return requireAuthentication(request, admin);
}

export function requireVerifiedEmail(ctx: AuthenticatedContext, request?: Request): Response | null {
  if (!ctx.emailVerified) {
    return jsonNoStore<ErrorPayload>(
      {
        ok: false,
        code: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Verify your administrator email before accessing admin controls.',
      },
      403,
      request,
    );
  }
  return null;
}

export function requireRecentAuth(
  ctx: AuthenticatedContext,
  maxAgeSeconds = 900,
  request?: Request,
): Response | null {
  const authTimeSec = Number(ctx.token.auth_time || 0);
  const ageSec = Math.floor(Date.now() / 1000) - authTimeSec;
  if (!authTimeSec || !Number.isFinite(ageSec) || ageSec > maxAgeSeconds) {
    return jsonNoStore<ErrorPayload>(
      {
        ok: false,
        code: 'RECENT_AUTH_REQUIRED',
        message: 'Please sign in again before performing this sensitive administrative action.',
      },
      401,
      request,
    );
  }
  return null;
}

export function requireMfaIfEnforced(ctx: AuthenticatedContext, request?: Request): Response | null {
  if (process.env.REQUIRE_ADMIN_MFA !== 'true') {
    return null;
  }
  const secondFactor = (ctx.token.firebase as { sign_in_second_factor?: string } | undefined)
    ?.sign_in_second_factor;
  if (!secondFactor) {
    return jsonNoStore<ErrorPayload>(
      {
        ok: false,
        code: 'MFA_REQUIRED',
        message: 'Multi-factor authentication (TOTP) is required before accessing production admin controls.',
      },
      403,
      request,
    );
  }
  return null;
}

export interface AdminGuardOptions {
  requireRecentAuth?: boolean;
  maxAuthAgeSeconds?: number;
}

export async function requirePermission(
  request: Request,
  admin: { auth: Auth; db: Firestore },
  permission: AdminPermission,
  opts?: AdminGuardOptions,
): Promise<{ ctx: AuthenticatedContext } | { response: Response }> {
  const authRes = await requireAuthentication(request, admin);
  if ('response' in authRes) return authRes;

  const { ctx } = authRes;
  if (!isStaffRole(ctx.role)) {
    console.error('[api/admin] unauthorized non-admin request blocked', {
      uid: ctx.uid,
      role: ctx.role,
    });
    return {
      response: jsonNoStore<ErrorPayload>(
        { ok: false, code: 'FORBIDDEN', message: 'Administrator privileges required.' },
        403,
        request,
      ),
    };
  }

  const verifiedErr = requireVerifiedEmail(ctx, request);
  if (verifiedErr) return { response: verifiedErr };

  const mfaErr = requireMfaIfEnforced(ctx, request);
  if (mfaErr) return { response: mfaErr };

  if (!hasPermission(ctx.role, permission)) {
    const ownerOnly = permission === 'roles:manage' || permission === 'orders:refund' || permission === 'settings:manage';
    await writeAuditLog(admin.db, {
      actorUid: ctx.uid,
      actorRole: ctx.role,
      action: 'admin.permission.denied',
      targetCollection: 'permissions',
      targetId: permission,
      result: 'denied',
      details: { requiredPermission: permission },
    });
    return {
      response: jsonNoStore<ErrorPayload>(
        {
          ok: false,
          code: ownerOnly ? 'OWNER_ROLE_REQUIRED' : 'INSUFFICIENT_ADMIN_ROLE',
          message: ownerOnly
            ? 'Only the verified Store Owner may perform this operation.'
            : 'Your editorial role does not permit access to this administrative resource.',
        },
        403,
        request,
      ),
    };
  }

  if (opts?.requireRecentAuth) {
    const recentErr = requireRecentAuth(ctx, opts.maxAuthAgeSeconds ?? 900, request);
    if (recentErr) return { response: recentErr };
  }

  return { ctx };
}

export async function requireAdmin(
  request: Request,
  admin: { auth: Auth; db: Firestore },
  opts?: AdminGuardOptions,
): Promise<{ ctx: AuthenticatedContext } | { response: Response }> {
  return requirePermission(request, admin, 'users:read', opts);
}

export async function requireOwner(
  request: Request,
  admin: { auth: Auth; db: Firestore },
  opts?: AdminGuardOptions,
): Promise<{ ctx: AuthenticatedContext } | { response: Response }> {
  return requirePermission(request, admin, 'roles:manage', opts);
}

export async function requireAdminUser(
  request: Request,
  admin: { auth: Auth; db: Firestore },
  requiredTier: AdminRequiredTier = 'admin',
  opts?: AdminGuardOptions,
): Promise<{ ctx: AuthenticatedContext } | { response: Response }> {
  const permission: AdminPermission =
    requiredTier === 'owner'
      ? 'roles:manage'
      : requiredTier === 'admin'
        ? 'users:read'
        : 'books:read';
  return requirePermission(request, admin, permission, opts);
}

/**
 * Atomic transactional Firestore rate limiter stored under `rateLimits/{key}`.
 */
export async function enforceRateLimit(
  db: Firestore,
  rawKey: string,
  maxHits: number,
  windowSeconds: number,
): Promise<Response | null> {
  const safeKey = rawKey.replace(/[^a-zA-Z0-9:_-]/g, '_').slice(0, 120);
  const ref = db.collection('rateLimits').doc(safeKey);
  const nowMs = Date.now();
  const windowMs = windowSeconds * 1000;

  try {
    const allowed = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const data = snap.data();
      if (!snap.exists || !data || Number(data.resetAtMs || 0) <= nowMs) {
        tx.set(ref, { key: safeKey, hits: 1, resetAtMs: nowMs + windowMs, updatedAt: new Date(nowMs).toISOString() });
        return true;
      }
      const nextHits = Number(data.hits || 0) + 1;
      tx.update(ref, { hits: nextHits, updatedAt: new Date(nowMs).toISOString() });
      return nextHits <= maxHits;
    });

    if (!allowed) {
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
  } catch (err) {
    console.error('[api/rate-limit] transaction failure', {
      key: safeKey,
      error: err instanceof Error ? err.message : String(err),
    });
    return jsonNoStore<ErrorPayload>(
      {
        ok: false,
        code: 'RATE_LIMIT_UNAVAILABLE',
        message: 'Rate limit verification unavailable. Please try again.',
      },
      503,
    );
  }
}

const SENSITIVE_AUDIT_KEY_PATTERN =
  /password|token|secret|privateKey|authorization|cookie|otp|pin|cvv|signature/i;

function sanitizeAuditValue(val: unknown, depth = 0): unknown {
  if (val === null || val === undefined || depth > 4) return val ?? null;
  if (typeof val === 'string') return val.slice(0, 400);
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  if (Array.isArray(val)) return val.slice(0, 20).map((item) => sanitizeAuditValue(item, depth + 1));
  if (typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (SENSITIVE_AUDIT_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeAuditValue(v, depth + 1);
      }
    }
    return out;
  }
  return String(val).slice(0, 120);
}

export async function writeAuditLog(
  db: Firestore,
  entry: {
    actorUid: string;
    actorRole?: AppRole | string;
    action: string;
    targetCollection: string;
    targetId: string;
    previousValues?: Record<string, unknown> | null;
    updatedValues?: Record<string, unknown> | null;
    result?: 'success' | 'denied' | 'error';
    details?: Record<string, unknown>;
  },
): Promise<void> {
  try {
    const id = crypto.randomUUID();
    await db.collection('auditLogs').doc(id).set({
      id,
      actorUid: entry.actorUid,
      actorRole: entry.actorRole ?? null,
      action: entry.action,
      targetCollection: entry.targetCollection,
      targetId: entry.targetId,
      previousValues: entry.previousValues ? sanitizeAuditValue(entry.previousValues) : null,
      updatedValues: entry.updatedValues ? sanitizeAuditValue(entry.updatedValues) : null,
      result: entry.result ?? 'success',
      details: sanitizeAuditValue(entry.details ?? {}),
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[api/auditLog] write failed', {
      error: err instanceof Error ? err.message : 'unknown',
    });
  }
}

export function getAssetSigningSecret(): string | null {
  const cfg = getFirebaseServerConfig();
  const explicit = (process.env.ASSET_SIGNING_SECRET || '').trim();
  if (explicit.length >= 16) return explicit;
  if (cfg.privateKey) {
    return crypto.createHash('sha256').update(cfg.privateKey).digest('hex');
  }
  const rzpSecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (rzpSecret.length >= 16) return rzpSecret;
  if (cfg.isEmulator) {
    return crypto.createHash('sha256').update(`emulator:${cfg.projectId}`).digest('hex');
  }
  return null;
}

export function signProtectedAssetUrl(params: {
  bookSlug: string;
  fileName: string;
  uid: string;
  mode?: 'inline' | 'download';
  ttlSeconds?: number;
}): string | null {
  const secret = getAssetSigningSecret();
  if (!secret) return null;
  const ttl = params.ttlSeconds ?? 60;
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const mode = params.mode ?? 'inline';
  const payload = `${params.bookSlug}:${params.fileName}:${params.uid}:${mode}:${exp}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');

  const sp = new URLSearchParams({
    book: params.bookSlug,
    asset: params.fileName,
    uid: params.uid,
    mode,
    exp: String(exp),
    sig,
  });
  return `/api/reader/asset?${sp.toString()}`;
}

export function verifyProtectedAssetSignature(params: {
  bookSlug: string;
  fileName: string;
  uid: string;
  mode: string;
  exp: number;
  sig: string;
}): boolean {
  const secret = getAssetSigningSecret();
  if (!secret) return false;
  if (!Number.isFinite(params.exp) || params.exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const cleanSig = params.sig.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(cleanSig)) return false;

  const payload = `${params.bookSlug}:${params.fileName}:${params.uid}:${params.mode}:${params.exp}`;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(cleanSig, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function readJsonBody(
  request: Request,
  maxBytes = 32768,
): Promise<{ data: Record<string, unknown> } | { response: Response }> {
  let rawText: string;
  try {
    const buf = await request.arrayBuffer();
    if (buf.byteLength > maxBytes) {
      return {
        response: jsonNoStore<ErrorPayload>(
          { ok: false, code: 'PAYLOAD_TOO_LARGE', message: 'Request payload is too large.' },
          413,
        ),
      };
    }
    rawText = Buffer.from(buf).toString('utf8');
  } catch {
    return {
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
        response: jsonNoStore<ErrorPayload>(
          { ok: false, code: 'INVALID_JSON', message: 'Expected a JSON object body.' },
          400,
        ),
      };
    }
    return { data: parsed as Record<string, unknown> };
  } catch {
    return {
      response: jsonNoStore<ErrorPayload>(
        { ok: false, code: 'INVALID_JSON', message: 'Malformed JSON body.' },
        400,
      ),
    };
  }
}

export function sanitizePlainText(raw: unknown, maxLen = 4000): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<[^>]*>?/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeSafeUrl(raw: unknown, allowRelativeArt = true): string | null {
  if (typeof raw !== 'string') return null;
  const val = raw.trim().slice(0, 1024);
  if (!val) return null;
  if (allowRelativeArt && /^\/art\/[a-zA-Z0-9._/-]+$/.test(val) && !val.includes('..')) {
    return val;
  }
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$/;
export const ID_PATTERN = /^[a-zA-Z0-9_-]{3,128}$/;
export const COUPON_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,30}[A-Z0-9]$/;
export const ASSET_FILE_PATTERN = /^[a-z0-9][a-z0-9._-]{1,80}\.(webp|png|jpg|jpeg|pdf|mp3|ogg|m4a)$/i;
