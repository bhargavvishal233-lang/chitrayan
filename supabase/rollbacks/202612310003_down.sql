-- Rollback 0003: Remove seeded rows (safe only in non-production / clean teardown).
delete from public.book_protected_pages
where book_id in (select id from public.books where slug in ('samudra-ke-us-paar','arjuns-aim','little-krishna','the-forest-exile'));

delete from public.book_preview_pages
where book_id in (select id from public.books where slug in ('samudra-ke-us-paar','arjuns-aim','little-krishna','the-forest-exile'));

delete from public.books
where slug in ('samudra-ke-us-paar','arjuns-aim','little-krishna','the-forest-exile')
  and not exists (select 1 from public.orders o where o.book_id = public.books.id);
