-- Migration 0002: Strict Row Level Security policies, explicit least-privilege grants, and private Storage bucket.
-- Reversible via supabase/rollbacks/202612310002_down.sql.

-- Helper in private schema checking admin role without relying on user-editable user_metadata
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
  );
$$;

revoke all on function private.is_admin() from public, anon, authenticated;
grant execute on function private.is_admin() to authenticated;

-- Reset implicit privileges across all Chitrayan tables
revoke all on public.profiles from public, anon, authenticated;
revoke all on public.books from public, anon, authenticated;
revoke all on public.book_preview_pages from public, anon, authenticated;
revoke all on public.book_protected_pages from public, anon, authenticated;
revoke all on public.orders from public, anon, authenticated;
revoke all on public.payment_events from public, anon, authenticated;
revoke all on public.entitlements from public, anon, authenticated;
revoke all on public.wishlists from public, anon, authenticated;
revoke all on public.reading_progress from public, anon, authenticated;
revoke all on public.bookmarks from public, anon, authenticated;

-- Explicit minimal role grants
grant select on public.books to anon, authenticated;
grant select on public.book_preview_pages to anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name, avatar_url) on public.profiles to authenticated;

-- book_protected_pages: NEVER readable by anon; authenticated access strictly gated by RLS active entitlement
grant select on public.book_protected_pages to authenticated;

-- orders & entitlements: read-only to owning authenticated user; never client-writable
grant select on public.orders to authenticated;
grant select on public.entitlements to authenticated;

-- User-owned reading state
grant select, insert, delete on public.wishlists to authenticated;
grant select, insert, update on public.reading_progress to authenticated;
grant select, insert, delete on public.bookmarks to authenticated;

-- Service role maintains full backend administration rights
grant all on all tables in schema public to service_role;

-- Enable & force RLS everywhere
alter table public.profiles enable row level security;
alter table public.profiles force row level security;

alter table public.books enable row level security;
alter table public.books force row level security;

alter table public.book_preview_pages enable row level security;
alter table public.book_preview_pages force row level security;

alter table public.book_protected_pages enable row level security;
alter table public.book_protected_pages force row level security;

alter table public.orders enable row level security;
alter table public.orders force row level security;

alter table public.payment_events enable row level security;
alter table public.payment_events force row level security;

alter table public.entitlements enable row level security;
alter table public.entitlements force row level security;

alter table public.wishlists enable row level security;
alter table public.wishlists force row level security;

alter table public.reading_progress enable row level security;
alter table public.reading_progress force row level security;

alter table public.bookmarks enable row level security;
alter table public.bookmarks force row level security;

-- Policies: public.books
drop policy if exists books_public_select on public.books;
create policy books_public_select on public.books
  for select
  to anon, authenticated
  using (is_published = true or (select private.is_admin()));

-- Policies: public.book_preview_pages
drop policy if exists preview_pages_public_select on public.book_preview_pages;
create policy preview_pages_public_select on public.book_preview_pages
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.books b
      where b.id = book_preview_pages.book_id
        and b.is_published = true
        and book_preview_pages.page_number <= b.sample_page_count
    )
  );

-- Policies: public.book_protected_pages (active entitlement verified per user UUID)
drop policy if exists protected_pages_entitled_select on public.book_protected_pages;
create policy protected_pages_entitled_select on public.book_protected_pages
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.entitlements e
      where e.book_id = book_protected_pages.book_id
        and e.user_id = (select auth.uid())
        and e.status = 'active'
        and e.revoked_at is null
    )
    or (select private.is_admin())
  );

-- Policies: public.profiles
drop policy if exists profiles_self_or_admin_select on public.profiles;
create policy profiles_self_or_admin_select on public.profiles
  for select
  to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));

drop policy if exists profiles_self_update on public.profiles;
create policy profiles_self_update on public.profiles
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Policies: public.orders (read-only own orders; zero client writes)
drop policy if exists orders_self_or_admin_select on public.orders;
create policy orders_self_or_admin_select on public.orders
  for select
  to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

-- Policies: public.payment_events (admin read-only; zero regular user access)
drop policy if exists payment_events_admin_select on public.payment_events;
create policy payment_events_admin_select on public.payment_events
  for select
  to authenticated
  using ((select private.is_admin()));

-- Policies: public.entitlements (read-only own entitlements; zero client writes)
drop policy if exists entitlements_self_or_admin_select on public.entitlements;
create policy entitlements_self_or_admin_select on public.entitlements
  for select
  to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

-- Policies: public.wishlists
drop policy if exists wishlists_self_select on public.wishlists;
create policy wishlists_self_select on public.wishlists
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists wishlists_self_insert on public.wishlists;
create policy wishlists_self_insert on public.wishlists
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists wishlists_self_delete on public.wishlists;
create policy wishlists_self_delete on public.wishlists
  for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- Policies: public.reading_progress (requires own UUID + active entitlement)
drop policy if exists reading_progress_self_select on public.reading_progress;
create policy reading_progress_self_select on public.reading_progress
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists reading_progress_entitled_insert on public.reading_progress;
create policy reading_progress_entitled_insert on public.reading_progress
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.entitlements e
      where e.user_id = (select auth.uid())
        and e.book_id = reading_progress.book_id
        and e.status = 'active'
        and e.revoked_at is null
    )
  );

drop policy if exists reading_progress_entitled_update on public.reading_progress;
create policy reading_progress_entitled_update on public.reading_progress
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.entitlements e
      where e.user_id = (select auth.uid())
        and e.book_id = reading_progress.book_id
        and e.status = 'active'
        and e.revoked_at is null
    )
  );

-- Policies: public.bookmarks (requires own UUID + active entitlement)
drop policy if exists bookmarks_self_select on public.bookmarks;
create policy bookmarks_self_select on public.bookmarks
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists bookmarks_entitled_insert on public.bookmarks;
create policy bookmarks_entitled_insert on public.bookmarks
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.entitlements e
      where e.user_id = (select auth.uid())
        and e.book_id = bookmarks.book_id
        and e.status = 'active'
        and e.revoked_at is null
    )
  );

drop policy if exists bookmarks_self_delete on public.bookmarks;
create policy bookmarks_self_delete on public.bookmarks
  for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- Private Supabase Storage bucket for protected book pages & PDF downloads
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'book-assets',
  'book-assets',
  false,
  26214400,
  array['image/webp', 'image/png', 'application/pdf']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 26214400,
  allowed_mime_types = array['image/webp', 'image/png', 'application/pdf'];

drop policy if exists book_assets_entitled_read on storage.objects;
create policy book_assets_entitled_read on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'book-assets'
    and exists (
      select 1
      from public.entitlements e
      join public.books b on b.id = e.book_id
      where e.user_id = (select auth.uid())
        and e.status = 'active'
        and e.revoked_at is null
        and (storage.foldername(name))[1] = b.slug
    )
  );
