-- Migration 0001: Chitrayan core PostgreSQL schema, constraints, indexes, and transactional payment RPCs.
-- Reversible via supabase/rollbacks/202612310001_down.sql.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- 1. User profiles (always UUID-keyed, role never client-modifiable)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  avatar_url text,
  role text not null default 'reader' check (role in ('reader', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_role_idx on public.profiles (role);

-- 2. Published book catalogue
create table if not exists public.books (
  id uuid primary key default extensions.gen_random_uuid(),
  slug text not null unique,
  sku text not null unique,
  title text not null,
  hindi_title text,
  collection text not null,
  language text not null,
  total_pages integer not null check (total_pages > 0),
  sample_page_count integer not null default 0 check (sample_page_count >= 0 and sample_page_count <= total_pages),
  format text not null,
  checkout_format_label text not null,
  price_paise integer check (price_paise is null or price_paise > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  availability text not null check (availability in ('available', 'coming_soon')),
  synopsis text not null,
  about_paragraphs text[] not null default '{}',
  cover_image text not null,
  cover_portrait_image text not null,
  hero_image text,
  hero_mobile_image text,
  wishlist_image text not null,
  shoreline_image text,
  gallery jsonb not null default '[]'::jsonb,
  search_keywords text[] not null default '{}',
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint books_available_requires_price check (
    (availability = 'available' and price_paise is not null and price_paise > 0)
    or (availability = 'coming_soon')
  )
);

create index if not exists books_published_collection_idx
  on public.books (is_published, collection);

-- 3. Public free preview pages (pages 1..sample_page_count)
create table if not exists public.book_preview_pages (
  id uuid primary key default extensions.gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  page_number integer not null check (page_number >= 1),
  hindi_title text not null,
  english_subtitle text,
  hindi_text text not null,
  image_path text not null,
  mobile_image_path text,
  vignette_image_path text,
  alt_text text not null,
  created_at timestamptz not null default now(),
  constraint book_preview_pages_book_page_key unique (book_id, page_number)
);

-- 4. Protected paid story pages (never publicly readable; requires active entitlement + signed storage URL)
create table if not exists public.book_protected_pages (
  id uuid primary key default extensions.gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  page_number integer not null check (page_number >= 1),
  hindi_title text not null,
  english_subtitle text,
  hindi_text text not null,
  storage_bucket text not null default 'book-assets',
  storage_path text not null,
  pdf_storage_path text,
  vignette_image_path text,
  alt_text text not null,
  created_at timestamptz not null default now(),
  constraint book_protected_pages_book_page_key unique (book_id, page_number)
);

-- 5. Orders (server-managed; clients can read only their own rows)
create table if not exists public.orders (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete restrict,
  amount_paise integer not null check (amount_paise > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  status text not null check (status in ('pending', 'paid', 'failed', 'cancelled', 'refunded', 'disputed')),
  provider text not null default 'razorpay',
  provider_order_id text unique,
  provider_payment_id text unique,
  receipt text not null unique,
  failure_reason text,
  metadata jsonb not null default '{}'::jsonb,
  paid_at timestamptz,
  refunded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists orders_one_pending_per_user_book_idx
  on public.orders (user_id, book_id)
  where status = 'pending';

create index if not exists orders_user_created_idx
  on public.orders (user_id, created_at desc);

create index if not exists orders_book_status_idx
  on public.orders (book_id, status);

-- 6. Webhook / verification idempotency audit trail (server/admin only)
create table if not exists public.payment_events (
  id uuid primary key default extensions.gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  provider text not null default 'razorpay',
  event_id text not null unique,
  event_type text not null,
  provider_order_id text,
  provider_payment_id text,
  amount_paise integer,
  currency text,
  status text not null,
  raw_payload jsonb not null,
  processed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists payment_events_order_idx on public.payment_events (order_id);
create index if not exists payment_events_provider_order_idx on public.payment_events (provider_order_id);
create index if not exists payment_events_provider_payment_idx on public.payment_events (provider_payment_id);

-- 7. Entitlements (server-managed; clients can read only their own active/revoked rows)
create table if not exists public.entitlements (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete restrict,
  order_id uuid not null unique references public.orders(id) on delete restrict,
  status text not null default 'active' check (status in ('active', 'revoked')),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoke_reason text,
  constraint entitlements_user_book_key unique (user_id, book_id)
);

create index if not exists entitlements_user_active_idx
  on public.entitlements (user_id, book_id)
  where status = 'active';

-- 8. User-specific wishlist
create table if not exists public.wishlists (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint wishlists_user_book_key unique (user_id, book_id)
);

create index if not exists wishlists_user_idx on public.wishlists (user_id, created_at desc);

-- 9. User-specific reading progress
create table if not exists public.reading_progress (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  last_page integer not null default 1 check (last_page >= 1),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint reading_progress_user_book_key unique (user_id, book_id)
);

create index if not exists reading_progress_user_idx on public.reading_progress (user_id);

-- 10. User-specific page bookmarks
create table if not exists public.bookmarks (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  page_number integer not null check (page_number >= 1),
  created_at timestamptz not null default now(),
  constraint bookmarks_user_book_page_key unique (user_id, book_id, page_number)
);

create index if not exists bookmarks_user_book_idx on public.bookmarks (user_id, book_id, page_number);

-- 11. Serverless distributed rate limits (private schema, server-only)
create table if not exists private.rate_limits (
  key text primary key,
  hits integer not null default 1,
  reset_at timestamptz not null
);

-- Timestamp updater helper
create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function private.touch_updated_at();

drop trigger if exists books_touch_updated_at on public.books;
create trigger books_touch_updated_at
  before update on public.books
  for each row execute function private.touch_updated_at();

drop trigger if exists orders_touch_updated_at on public.orders;
create trigger orders_touch_updated_at
  before update on public.orders
  for each row execute function private.touch_updated_at();

drop trigger if exists reading_progress_touch_updated_at on public.reading_progress;
create trigger reading_progress_touch_updated_at
  before update on public.reading_progress
  for each row execute function private.touch_updated_at();

-- Auto-create profile row cleanly with default 'reader' role on signup
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_display_name text;
  v_avatar_url text;
begin
  v_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    split_part(coalesce(new.email, 'Reader'), '@', 1)
  );
  v_avatar_url := nullif(trim(new.raw_user_meta_data ->> 'avatar_url'), '');

  insert into public.profiles (id, display_name, avatar_url, role)
  values (new.id, v_display_name, v_avatar_url, 'reader')
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Block client-side role self-promotion
create or replace function private.guard_profile_role_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role is distinct from old.role then
    if current_user not in ('postgres', 'service_role', 'supabase_admin') then
      raise exception 'Permission denied: cannot modify account role';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_role_change on public.profiles;
create trigger profiles_guard_role_change
  before update on public.profiles
  for each row execute function private.guard_profile_role_change();

-- Bound reading_progress and bookmarks page numbers to books.total_pages
create or replace function private.validate_book_page_bounds()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_total_pages integer;
  v_page integer;
begin
  select b.total_pages into v_total_pages
  from public.books b
  where b.id = new.book_id;

  if v_total_pages is null then
    raise exception 'Unknown book reference';
  end if;

  if tg_table_name = 'reading_progress' then
    v_page := new.last_page;
  else
    v_page := new.page_number;
  end if;

  if v_page < 1 or v_page > v_total_pages then
    raise exception 'Page % is outside allowed range 1..%', v_page, v_total_pages;
  end if;

  return new;
end;
$$;

drop trigger if exists reading_progress_page_bounds on public.reading_progress;
create trigger reading_progress_page_bounds
  before insert or update on public.reading_progress
  for each row execute function private.validate_book_page_bounds();

drop trigger if exists bookmarks_page_bounds on public.bookmarks;
create trigger bookmarks_page_bounds
  before insert or update on public.bookmarks
  for each row execute function private.validate_book_page_bounds();

-- Atomic rate limit helper callable ONLY by service_role
create or replace function public.chitrayan_check_rate_limit(
  p_key text,
  p_max_hits integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hits integer;
begin
  insert into private.rate_limits (key, hits, reset_at)
  values (p_key, 1, now() + make_interval(secs => p_window_seconds))
  on conflict (key) do update
  set
    hits = case
      when private.rate_limits.reset_at <= now() then 1
      else private.rate_limits.hits + 1
    end,
    reset_at = case
      when private.rate_limits.reset_at <= now() then now() + make_interval(secs => p_window_seconds)
      else private.rate_limits.reset_at
    end
  returning hits into v_hits;

  return v_hits <= p_max_hits;
end;
$$;

revoke all on function public.chitrayan_check_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.chitrayan_check_rate_limit(text, integer, integer) to service_role;

-- Atomic server-side transaction for granting a verified paid order & entitlement once
create or replace function public.chitrayan_record_verified_payment(
  p_order_id uuid,
  p_provider_order_id text,
  p_provider_payment_id text,
  p_amount_paise integer,
  p_currency text,
  p_event_id text,
  p_event_type text,
  p_raw_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_event_inserted boolean := false;
begin
  insert into public.payment_events (
    order_id, provider, event_id, event_type,
    provider_order_id, provider_payment_id, amount_paise, currency, status, raw_payload
  )
  values (
    p_order_id, 'razorpay', p_event_id, p_event_type,
    p_provider_order_id, p_provider_payment_id, p_amount_paise, p_currency, 'captured', p_raw_payload
  )
  on conflict (event_id) do nothing;

  get diagnostics v_event_inserted = row_count;

  select * into v_order
  from public.orders
  where id = p_order_id
     or (p_provider_order_id is not null and provider_order_id = p_provider_order_id)
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'order_not_found');
  end if;

  if v_order.amount_paise <> p_amount_paise or v_order.currency <> p_currency then
    return jsonb_build_object('ok', false, 'reason', 'amount_or_currency_mismatch');
  end if;

  -- Never re-activate if already refunded/disputed via verified post-capture event unless dispute won
  if v_order.status in ('refunded', 'disputed') and p_event_type <> 'payment.dispute.won' then
    return jsonb_build_object('ok', true, 'order_id', v_order.id, 'status', v_order.status, 'duplicate_event', not v_event_inserted);
  end if;

  update public.orders
  set
    status = 'paid',
    provider_payment_id = coalesce(public.orders.provider_payment_id, p_provider_payment_id),
    paid_at = coalesce(public.orders.paid_at, now()),
    failure_reason = null
  where id = v_order.id;

  insert into public.entitlements (user_id, book_id, order_id, status, granted_at, revoked_at, revoke_reason)
  values (v_order.user_id, v_order.book_id, v_order.id, 'active', now(), null, null)
  on conflict (user_id, book_id) do update
  set
    order_id = excluded.order_id,
    status = 'active',
    granted_at = now(),
    revoked_at = null,
    revoke_reason = null;

  return jsonb_build_object(
    'ok', true,
    'order_id', v_order.id,
    'user_id', v_order.user_id,
    'book_id', v_order.book_id,
    'status', 'paid',
    'duplicate_event', not v_event_inserted
  );
end;
$$;

revoke all on function public.chitrayan_record_verified_payment(uuid, text, text, integer, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.chitrayan_record_verified_payment(uuid, text, text, integer, text, text, text, jsonb) to service_role;

-- Atomic server-side revocation on refund or dispute
create or replace function public.chitrayan_revoke_order_entitlement(
  p_provider_order_id text,
  p_provider_payment_id text,
  p_next_status text,
  p_reason text,
  p_event_id text,
  p_event_type text,
  p_raw_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_event_inserted boolean := false;
begin
  if p_next_status not in ('refunded', 'disputed') then
    raise exception 'Invalid revocation status: %', p_next_status;
  end if;

  select * into v_order
  from public.orders
  where (p_provider_payment_id is not null and provider_payment_id = p_provider_payment_id)
     or (p_provider_order_id is not null and provider_order_id = p_provider_order_id)
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'order_not_found');
  end if;

  insert into public.payment_events (
    order_id, provider, event_id, event_type,
    provider_order_id, provider_payment_id, status, raw_payload
  )
  values (
    v_order.id, 'razorpay', p_event_id, p_event_type,
    coalesce(p_provider_order_id, v_order.provider_order_id),
    coalesce(p_provider_payment_id, v_order.provider_payment_id),
    p_next_status,
    p_raw_payload
  )
  on conflict (event_id) do nothing;

  get diagnostics v_event_inserted = row_count;

  update public.orders
  set
    status = p_next_status,
    refunded_at = case when p_next_status = 'refunded' then coalesce(refunded_at, now()) else refunded_at end,
    failure_reason = p_reason
  where id = v_order.id;

  update public.entitlements
  set
    status = 'revoked',
    revoked_at = now(),
    revoke_reason = p_reason
  where user_id = v_order.user_id
    and book_id = v_order.book_id
    and order_id = v_order.id;

  return jsonb_build_object(
    'ok', true,
    'order_id', v_order.id,
    'status', p_next_status,
    'duplicate_event', not v_event_inserted
  );
end;
$$;

revoke all on function public.chitrayan_revoke_order_entitlement(text, text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.chitrayan_revoke_order_entitlement(text, text, text, text, text, text, jsonb) to service_role;
