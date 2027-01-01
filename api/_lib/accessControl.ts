import type { Firestore } from 'firebase-admin/firestore';
import { sanitizePlainText, type AppRole, isStaffRole } from './firebaseAdmin.js';

export interface AccessPolicySettings {
  storeName: string;
  maintenanceMode: boolean;
  allowNewRegistrations: boolean;
  freeLaunchMode: boolean;
  freeLaunchSource: 'owner_setting' | 'env_flag' | 'default_restricted';
  requireRegistrationForFullRead: boolean;
  freeAccessEndingNotice: string | null;
  defaultCurrency: 'INR';
  updatedAt: string | null;
  updatedBy: string | null;
}

export type BookAccessMode = 'default' | 'free' | 'paid';

export type EffectiveReadAccessReason =
  | 'staff'
  | 'paid_entitlement'
  | 'free_launch'
  | 'free_book'
  | 'free_guest';

export interface ReadAccessDecision {
  allowed: boolean;
  reason?: EffectiveReadAccessReason;
  isFreeAccess: boolean;
  isPaidEntitlement: boolean;
  code?: 'BOOK_NOT_FOUND' | 'BOOK_UNAVAILABLE' | 'REGISTRATION_REQUIRED' | 'ENTITLEMENT_REQUIRED';
  message?: string;
}

export function resolveFreeLaunchMode(settingsData?: Record<string, unknown> | null): {
  freeLaunchMode: boolean;
  source: 'owner_setting' | 'env_flag' | 'default_restricted';
} {
  if (settingsData && typeof settingsData.freeLaunchMode === 'boolean') {
    return {
      freeLaunchMode: settingsData.freeLaunchMode,
      source: 'owner_setting',
    };
  }
  const rawEnv = (process.env.FREE_LAUNCH_MODE || '').trim().toLowerCase();
  if (rawEnv === 'true') {
    return { freeLaunchMode: true, source: 'env_flag' };
  }
  // Safe default: restricted paid access unless explicitly enabled by Owner or FREE_LAUNCH_MODE=true.
  return { freeLaunchMode: false, source: 'default_restricted' };
}

export function normalizeAccessPolicy(settingsData?: Record<string, unknown> | null): AccessPolicySettings {
  const { freeLaunchMode, source } = resolveFreeLaunchMode(settingsData);
  const rawNotice = settingsData?.freeAccessEndingNotice;
  const cleanNotice =
    typeof rawNotice === 'string' && rawNotice.trim()
      ? sanitizePlainText(rawNotice, 300)
      : null;

  return {
    storeName: sanitizePlainText(settingsData?.storeName, 120) || 'Chitrayan · चित्रायन',
    maintenanceMode: Boolean(settingsData?.maintenanceMode),
    allowNewRegistrations: settingsData?.allowNewRegistrations !== false,
    freeLaunchMode,
    freeLaunchSource: source,
    requireRegistrationForFullRead:
      typeof settingsData?.requireRegistrationForFullRead === 'boolean'
        ? settingsData.requireRegistrationForFullRead
        : true,
    freeAccessEndingNotice: cleanNotice,
    defaultCurrency: 'INR',
    updatedAt: typeof settingsData?.updatedAt === 'string' ? settingsData.updatedAt : null,
    updatedBy: typeof settingsData?.updatedBy === 'string' ? settingsData.updatedBy : null,
  };
}

export async function loadAccessPolicy(db: Firestore): Promise<AccessPolicySettings> {
  try {
    const settingsSnap = await db.collection('siteContent').doc('settings').get();
    return normalizeAccessPolicy(settingsSnap.exists ? (settingsSnap.data() as Record<string, unknown>) : null);
  } catch {
    return normalizeAccessPolicy(null);
  }
}

export function normalizeBookAccessMode(raw: unknown): BookAccessMode {
  if (raw === 'free' || raw === 'paid') return raw;
  return 'default';
}

export function isBookCurrentlyFree(
  bookData: Record<string, unknown> | undefined | null,
  policy: AccessPolicySettings,
): boolean {
  if (!bookData) return false;
  if (bookData.published !== true || bookData.availability !== 'available') return false;
  const mode = normalizeBookAccessMode(bookData.accessMode);
  if (policy.freeLaunchMode) {
    // All published available books are free during Free Launch Mode unless explicitly restricted?
    // Spec: "All published books are free during launch mode."
    return true;
  }
  return mode === 'free';
}

export function resolveReadAccessDecision(params: {
  bookData: Record<string, unknown> | undefined | null;
  policy: AccessPolicySettings;
  uid: string | null;
  role: AppRole;
  hasPaidEntitlement: boolean;
}): ReadAccessDecision {
  const { bookData, policy, uid, role, hasPaidEntitlement } = params;

  if (!bookData || bookData.published !== true) {
    if (uid && isStaffRole(role) && bookData) {
      return {
        allowed: true,
        reason: 'staff',
        isFreeAccess: false,
        isPaidEntitlement: hasPaidEntitlement,
      };
    }
    return {
      allowed: false,
      isFreeAccess: false,
      isPaidEntitlement: false,
      code: 'BOOK_NOT_FOUND',
      message: 'Requested book was not found.',
    };
  }

  if (uid && isStaffRole(role)) {
    return {
      allowed: true,
      reason: 'staff',
      isFreeAccess: isBookCurrentlyFree(bookData, policy),
      isPaidEntitlement: hasPaidEntitlement,
    };
  }

  if (hasPaidEntitlement) {
    return {
      allowed: true,
      reason: 'paid_entitlement',
      isFreeAccess: false,
      isPaidEntitlement: true,
    };
  }

  if (bookData.availability !== 'available') {
    return {
      allowed: false,
      isFreeAccess: false,
      isPaidEntitlement: false,
      code: 'BOOK_UNAVAILABLE',
      message: 'This forthcoming story is not open for reading yet.',
    };
  }

  const freeNow = isBookCurrentlyFree(bookData, policy);
  if (freeNow) {
    if (uid) {
      return {
        allowed: true,
        reason: policy.freeLaunchMode ? 'free_launch' : 'free_book',
        isFreeAccess: true,
        isPaidEntitlement: false,
      };
    }
    if (!policy.requireRegistrationForFullRead) {
      return {
        allowed: true,
        reason: 'free_guest',
        isFreeAccess: true,
        isPaidEntitlement: false,
      };
    }
    return {
      allowed: false,
      isFreeAccess: true,
      isPaidEntitlement: false,
      code: 'REGISTRATION_REQUIRED',
      message: 'Please create a free account or sign in to continue reading after the sample preview.',
    };
  }

  return {
    allowed: false,
    isFreeAccess: false,
    isPaidEntitlement: false,
    code: 'ENTITLEMENT_REQUIRED',
    message: 'A verified purchase for your account is required to read pages beyond the free preview.',
  };
}
