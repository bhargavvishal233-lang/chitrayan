import { Timestamp, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { COUPON_CODE_PATTERN } from './firebaseAdmin.js';

export interface CouponRecord {
  code: string;
  type: 'percentage' | 'fixed';
  value: number;
  minOrderPaise: number;
  maxDiscountPaise: number | null;
  startsAt: string | null;
  expiresAt: string | null;
  totalUsageLimit: number | null;
  perUserUsageLimit: number | null;
  usedCount: number;
  applicableBooks: string[];
  active: boolean;
}

export interface CouponEvaluationResult {
  valid: boolean;
  code: string;
  reason?: string;
  originalAmountPaise: number;
  discountPaise: number;
  finalAmountPaise: number;
}

export function normalizeCouponRecord(code: string, data: Record<string, unknown>): CouponRecord {
  return {
    code,
    type: data.type === 'fixed' ? 'fixed' : 'percentage',
    value: Number(data.value || 0),
    minOrderPaise: Math.max(0, Number(data.minOrderPaise || 0)),
    maxDiscountPaise:
      typeof data.maxDiscountPaise === 'number' && data.maxDiscountPaise > 0
        ? data.maxDiscountPaise
        : null,
    startsAt: typeof data.startsAt === 'string' && data.startsAt ? data.startsAt : null,
    expiresAt: typeof data.expiresAt === 'string' && data.expiresAt ? data.expiresAt : null,
    totalUsageLimit:
      typeof data.totalUsageLimit === 'number' && data.totalUsageLimit > 0
        ? data.totalUsageLimit
        : null,
    perUserUsageLimit:
      typeof data.perUserUsageLimit === 'number' && data.perUserUsageLimit > 0
        ? data.perUserUsageLimit
        : null,
    usedCount: Math.max(0, Number(data.usedCount || 0)),
    applicableBooks: Array.isArray(data.applicableBooks)
      ? data.applicableBooks.map((b) => String(b).toLowerCase())
      : [],
    active: data.active !== false,
  };
}

export function computeCouponDiscount(
  coupon: CouponRecord,
  pricePaise: number,
  bookSlug: string,
  userUsedCount: number,
  nowMs = Date.now(),
): CouponEvaluationResult {
  const base: CouponEvaluationResult = {
    valid: false,
    code: coupon.code,
    originalAmountPaise: pricePaise,
    discountPaise: 0,
    finalAmountPaise: pricePaise,
  };

  if (!coupon.active) {
    return { ...base, reason: 'This coupon is currently inactive.' };
  }
  if (coupon.startsAt && Date.parse(coupon.startsAt) > nowMs) {
    return { ...base, reason: 'This coupon is not active yet.' };
  }
  if (coupon.expiresAt && Date.parse(coupon.expiresAt) < nowMs) {
    return { ...base, reason: 'This coupon has expired.' };
  }
  if (coupon.applicableBooks.length > 0 && !coupon.applicableBooks.includes(bookSlug.toLowerCase())) {
    return { ...base, reason: 'This coupon does not apply to this title.' };
  }
  if (pricePaise < coupon.minOrderPaise) {
    return {
      ...base,
      reason: `Minimum order value of ₹${Math.ceil(coupon.minOrderPaise / 100)} required.`,
    };
  }
  if (coupon.totalUsageLimit !== null && coupon.usedCount >= coupon.totalUsageLimit) {
    return { ...base, reason: 'This coupon has reached its total redemption limit.' };
  }
  if (coupon.perUserUsageLimit !== null && userUsedCount >= coupon.perUserUsageLimit) {
    return { ...base, reason: 'You have already used this coupon up to its per-reader limit.' };
  }

  let discountPaise =
    coupon.type === 'percentage'
      ? Math.floor((pricePaise * coupon.value) / 100)
      : Math.floor(coupon.value);

  if (coupon.maxDiscountPaise !== null && discountPaise > coupon.maxDiscountPaise) {
    discountPaise = coupon.maxDiscountPaise;
  }

  // Razorpay requires minimum 100 paise (INR 1) for card/UPI orders
  const maxAllowedDiscount = Math.max(0, pricePaise - 100);
  discountPaise = Math.max(0, Math.min(discountPaise, maxAllowedDiscount));

  if (discountPaise <= 0) {
    return { ...base, reason: 'Coupon discount evaluates to ₹0 for this item.' };
  }

  return {
    valid: true,
    code: coupon.code,
    originalAmountPaise: pricePaise,
    discountPaise,
    finalAmountPaise: pricePaise - discountPaise,
  };
}

export async function evaluateCouponForUser(params: {
  db: Firestore;
  tx?: Transaction;
  rawCode: string;
  uid: string;
  bookSlug: string;
  pricePaise: number;
}): Promise<CouponEvaluationResult> {
  const code = params.rawCode.trim().toUpperCase();
  const baseFail = (reason: string): CouponEvaluationResult => ({
    valid: false,
    code,
    reason,
    originalAmountPaise: params.pricePaise,
    discountPaise: 0,
    finalAmountPaise: params.pricePaise,
  });

  if (!COUPON_CODE_PATTERN.test(code)) {
    return baseFail('Invalid coupon code format.');
  }

  const couponRef = params.db.collection('coupons').doc(code);
  const couponSnap = params.tx ? await params.tx.get(couponRef) : await couponRef.get();
  if (!couponSnap.exists || !couponSnap.data()) {
    return baseFail('Coupon code not found.');
  }

  const coupon = normalizeCouponRecord(code, couponSnap.data() as Record<string, unknown>);
  const userRedeemRef = params.db.collection('couponRedemptions').doc(`${code}__user__${params.uid}`);
  const userRedeemSnap = params.tx
    ? await params.tx.get(userRedeemRef)
    : await userRedeemRef.get();
  const userUsedCount = Number(userRedeemSnap.data()?.count || 0);

  return computeCouponDiscount(coupon, params.pricePaise, params.bookSlug, userUsedCount);
}

export function applyCouponReservationInTx(params: {
  db: Firestore;
  tx: Transaction;
  code: string;
  uid: string;
  orderId: string;
  bookSlug: string;
  discountPaise: number;
  existingCouponUsedCount: number;
  existingUserRedeemCount: number;
}): void {
  const nowIso = new Date().toISOString();
  const couponRef = params.db.collection('coupons').doc(params.code);
  params.tx.update(couponRef, {
    usedCount: params.existingCouponUsedCount + 1,
    updatedAt: nowIso,
  });

  const userRedeemRef = params.db
    .collection('couponRedemptions')
    .doc(`${params.code}__user__${params.uid}`);
  params.tx.set(
    userRedeemRef,
    {
      code: params.code,
      uid: params.uid,
      count: params.existingUserRedeemCount + 1,
      lastOrderId: params.orderId,
      updatedAt: nowIso,
    },
    { merge: true },
  );

  const ledgerRef = params.db
    .collection('couponRedemptions')
    .doc(`${params.code}__order__${params.orderId}`);
  params.tx.set(ledgerRef, {
    code: params.code,
    uid: params.uid,
    orderId: params.orderId,
    bookSlug: params.bookSlug,
    discountPaise: params.discountPaise,
    createdAt: Timestamp.now().toDate().toISOString(),
  });
}
