import crypto from 'node:crypto';
import Razorpay from 'razorpay';

export interface RazorpayEnvConfig {
  keyId: string | null;
  keySecret: string | null;
  webhookSecret: string | null;
  mode: 'test' | 'live' | 'unconfigured';
}

export function getRazorpayEnvConfig(): RazorpayEnvConfig {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim() || null;
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim() || null;
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim() || null;

  let mode: RazorpayEnvConfig['mode'] = 'unconfigured';
  if (keyId && keySecret) {
    mode = keyId.startsWith('rzp_live_') ? 'live' : 'test';
  }

  return { keyId, keySecret, webhookSecret, mode };
}

/**
 * Ensures Razorpay Test Mode credentials are configured and blocks live keys
 * unless `RAZORPAY_ALLOW_LIVE=true` is explicitly enabled for production launch.
 */
export function isRazorpayConfigured(): boolean {
  const { keyId, keySecret, mode } = getRazorpayEnvConfig();
  if (!keyId || !keySecret) return false;
  if (mode === 'live' && process.env.RAZORPAY_ALLOW_LIVE !== 'true') {
    return false;
  }
  return keyId.startsWith('rzp_test_') || process.env.RAZORPAY_ALLOW_LIVE === 'true';
}

export function isRazorpayWebhookConfigured(): boolean {
  return Boolean((process.env.RAZORPAY_WEBHOOK_SECRET || '').trim());
}

/**
 * Instantiates a fresh Razorpay SDK client for Test Mode server-side calls.
 */
export function getRazorpayClient(): { client: Razorpay; keyId: string } {
  const { keyId, keySecret, mode } = getRazorpayEnvConfig();
  if (!keyId || !keySecret || (mode === 'live' && process.env.RAZORPAY_ALLOW_LIVE !== 'true')) {
    throw new Error('RAZORPAY_NOT_CONFIGURED');
  }
  const client = new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
  return { client, keyId };
}

/**
 * Constant-time HMAC-SHA256 verification of Razorpay Checkout signature
 * (`razorpay_order_id|razorpay_payment_id` signed with `RAZORPAY_KEY_SECRET`).
 */
export function verifyCheckoutPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const { keySecret } = getRazorpayEnvConfig();
  if (!keySecret) return false;
  if (!params.orderId || !params.paymentId || !params.signature) return false;

  const cleanSig = params.signature.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(cleanSig)) return false;

  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest('hex');

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(cleanSig, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Constant-time HMAC-SHA256 verification of `X-Razorpay-Signature` against the
 * raw HTTP webhook request body bytes.
 */
export function verifyRazorpayWebhookRawSignature(
  rawBody: Buffer,
  signatureHeader: string | null,
): boolean {
  const { webhookSecret } = getRazorpayEnvConfig();
  if (!webhookSecret || !signatureHeader) return false;

  const cleanSig = signatureHeader.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(cleanSig)) return false;

  const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(cleanSig, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
