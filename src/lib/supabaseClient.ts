import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

export interface PublicSupabaseConfig {
  url: string | null;
  publishableKey: string | null;
  configured: boolean;
}

export function getPublicSupabaseConfig(): PublicSupabaseConfig {
  const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
  const rawKey =
    (
      (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ||
      (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ||
      ''
    ).trim();

  const validUrl =
    rawUrl.startsWith('https://') ||
    rawUrl.startsWith('http://localhost') ||
    rawUrl.startsWith('http://127.0.0.1');

  const url = validUrl ? rawUrl : null;
  const publishableKey = rawKey.length > 0 ? rawKey : null;

  return {
    url,
    publishableKey,
    configured: Boolean(url && publishableKey),
  };
}

export function isSupabaseConfigured(): boolean {
  return getPublicSupabaseConfig().configured;
}

export function getSupabaseConfigError(): string | null {
  if (isSupabaseConfigured()) return null;
  return 'Account and purchase features are waiting on Supabase backend configuration (`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`).';
}

/**
 * Returns the browser Supabase Auth/DB client configured strictly with PKCE flow.
 * Never ships or reads server-only secrets.
 */
export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getPublicSupabaseConfig();
  if (!cfg.configured || !cfg.url || !cfg.publishableKey) {
    return null;
  }

  const keySignature = `${cfg.url}::${cfg.publishableKey}`;
  if (cachedClient && cachedKey === keySignature) {
    return cachedClient;
  }

  cachedClient = createClient(cfg.url, cfg.publishableKey, {
    auth: {
      flowType: 'pkce',
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
  cachedKey = keySignature;
  return cachedClient;
}

/**
 * Resets cached client instance (used in isolated unit/integration tests when mocking env vars).
 */
export function __resetSupabaseClientForTests(): void {
  cachedClient = null;
  cachedKey = '';
}
