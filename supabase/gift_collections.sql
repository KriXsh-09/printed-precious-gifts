-- Preserve retired rows for order history and admin reassignment.
alter table public.products drop constraint products_check,
  add constraint products_check check (size_prices is null or
    (collection_id in ('divine', 'singles', 'couples', 'family', 'pets', 'tribute', 'baby', 'career', 'avatars', 'riders', 'wedding', 'charms', 'chibi', 'diy', 'corporate', 'singles-half', 'couples-half')
      and jsonb_typeof(size_prices)='object' and size_prices <> '{}'::jsonb));
