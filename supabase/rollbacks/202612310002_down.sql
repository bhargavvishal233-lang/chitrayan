-- Rollback 0002: Remove RLS policies, storage policy, and role helper.
drop policy if exists book_assets_entitled_read on storage.objects;

drop policy if exists bookmarks_self_delete on public.bookmarks;
drop policy if exists bookmarks_entitled_insert on public.bookmarks;
drop policy if exists bookmarks_self_select on public.bookmarks;

drop policy if exists reading_progress_entitled_update on public.reading_progress;
drop policy if exists reading_progress_entitled_insert on public.reading_progress;
drop policy if exists reading_progress_self_select on public.reading_progress;

drop policy if exists wishlists_self_delete on public.wishlists;
drop policy if exists wishlists_self_insert on public.wishlists;
drop policy if exists wishlists_self_select on public.wishlists;

drop policy if exists entitlements_self_or_admin_select on public.entitlements;
drop policy if exists payment_events_admin_select on public.payment_events;
drop policy if exists orders_self_or_admin_select on public.orders;

drop policy if exists profiles_self_update on public.profiles;
drop policy if exists profiles_self_or_admin_select on public.profiles;

drop policy if exists protected_pages_entitled_select on public.book_protected_pages;
drop policy if exists preview_pages_public_select on public.book_preview_pages;
drop policy if exists books_public_select on public.books;

drop function if exists private.is_admin();
