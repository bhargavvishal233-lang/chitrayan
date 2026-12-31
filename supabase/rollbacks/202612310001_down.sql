-- Rollback 0001: Drop Chitrayan schema tables, functions, triggers, and private schema.
drop trigger if exists on_auth_user_created on auth.users;

drop function if exists public.chitrayan_revoke_order_entitlement(text, text, text, text, text, text, jsonb);
drop function if exists public.chitrayan_record_verified_payment(uuid, text, text, integer, text, text, text, jsonb);
drop function if exists public.chitrayan_check_rate_limit(text, integer, integer);

drop table if exists private.rate_limits;
drop table if exists public.bookmarks;
drop table if exists public.reading_progress;
drop table if exists public.wishlists;
drop table if exists public.entitlements;
drop table if exists public.payment_events;
drop table if exists public.orders;
drop table if exists public.book_protected_pages;
drop table if exists public.book_preview_pages;
drop table if exists public.books;
drop table if exists public.profiles;

drop function if exists private.validate_book_page_bounds();
drop function if exists private.guard_profile_role_change();
drop function if exists private.handle_new_user();
drop function if exists private.touch_updated_at();
drop schema if exists private;
