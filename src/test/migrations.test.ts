// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const readSql = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Supabase migrations & RLS security audit', () => {
  const m1 = readSql('supabase/migrations/202612310001_chitrayan_schema.sql');
  const m2 = readSql('supabase/migrations/202612310002_rls_and_grants.sql');
  const m3 = readSql('supabase/migrations/202612310003_seed_catalogue_and_pages.sql');
  const r1 = readSql('supabase/rollbacks/202612310001_down.sql');
  const r2 = readSql('supabase/rollbacks/202612310002_down.sql');
  const r3 = readSql('supabase/rollbacks/202612310003_down.sql');

  const PUBLIC_TABLES = [
    'profiles',
    'books',
    'book_preview_pages',
    'book_protected_pages',
    'orders',
    'payment_events',
    'entitlements',
    'wishlists',
    'reading_progress',
    'bookmarks',
  ];

  it('defines all required core tables with UUID keys, constraints, and matching down rollbacks', () => {
    for (const table of PUBLIC_TABLES) {
      expect(m1).toContain(`create table if not exists public.${table}`);
      expect(r1).toContain(`drop table if exists public.${table}`);
    }
    expect(m1).toContain("role text not null default 'reader' check (role in ('reader', 'admin'))");
    expect(m1).toContain("status text not null check (status in ('pending', 'paid', 'failed', 'cancelled', 'refunded', 'disputed'))");
    expect(m1).toContain('orders_one_pending_per_user_book_idx');
    expect(m1).toContain('chitrayan_record_verified_payment');
    expect(m1).toContain('chitrayan_revoke_order_entitlement');
    expect(m1).toContain('chitrayan_check_rate_limit');
    expect(m1).toContain('profiles_guard_role_change');
    expect(m1).not.toContain('grant execute on function public.chitrayan_revoke_order_entitlement(text, text, text, text, text, text, jsonb) from');
    expect(r2).toContain('drop policy if exists');
    expect(r3).toContain('delete from public.book_protected_pages');
  });

  it('enables and forces RLS on every public table and bans unsafe JWT/auth patterns', () => {
    for (const table of PUBLIC_TABLES) {
      expect(m2).toContain(`alter table public.${table} enable row level security;`);
      expect(m2).toContain(`alter table public.${table} force row level security;`);
    }

    // Strip SQL line comments so assertions validate executable DDL/policies only
    const m2Exec = m2.replace(/--.*$/gm, '');
    // Ban deprecated auth.role() and client-editable user_metadata authorization
    expect(m2Exec).not.toMatch(/auth\.role\s*\(/i);
    expect(m2Exec).not.toMatch(/user_metadata/i);

    // Require cached (select auth.uid()) optimization
    expect(m2).toContain('(select auth.uid())');
    expect(m2).toContain('(select private.is_admin())');

    // Protected content & private financial tables must never grant anon access or client writes
    expect(m2).toContain('revoke all on public.book_protected_pages from public, anon, authenticated;');
    expect(m2).toContain('grant select on public.orders to authenticated;');
    expect(m2).toContain('grant select on public.entitlements to authenticated;');
    expect(m2).not.toMatch(/grant .*insert.* on public\.orders/i);
    expect(m2).not.toMatch(/grant .*insert.* on public\.entitlements/i);
    expect(m2).toContain("'book-assets'");
    expect(m2).toContain('public = false');
  });

  it('seeds Samudra Ke Us Paar at ₹49 with free preview pages 1-3 and protected pages 4-10', () => {
    expect(m3).toContain("'samudra-ke-us-paar'");
    expect(m3).toContain('4900');
    expect(m3).toContain('10,\n  3,');
    for (const n of [1, 2, 3]) {
      expect(m3).toContain(`(${n}, '`);
    }
    for (const n of [4, 5, 6, 7, 8, 9, 10]) {
      expect(m3).toContain(`(${n}, '`);
      expect(m3).toContain(`samudra-ke-us-paar/pages/page-${String(n).padStart(2, '0')}.webp`);
    }
  });
});
