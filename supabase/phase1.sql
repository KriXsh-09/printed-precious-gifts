-- One-time migration for the existing Giftworld schema. Apply in isolated staging first.
begin;
alter table public.orders enable row level security;
alter table public.products enable row level security;
alter table public.user_roles enable row level security;
alter table public.reviews enable row level security;

revoke all on public.orders, public.products, public.user_roles, public.reviews from public, anon, authenticated;
grant select on public.products, public.reviews to anon, authenticated;
grant select on public.orders to authenticated;
grant insert (user_id,user_name,product_id,product_title,product_image,rating,comment)
  on public.reviews to authenticated;
grant select,insert,update,delete on public.products to service_role;
grant select,insert,update on public.orders to service_role;
grant select on public.user_roles to service_role;

-- Restrictive guards also constrain existing permissive policies.
create policy gw_roles_server_only on public.user_roles as restrictive for all
  to anon, authenticated using (false) with check (false);
create policy gw_orders_owner on public.orders as restrictive for all
  to anon, authenticated using (user_id = (select auth.uid())) with check (false);
create policy gw_orders_read on public.orders for select to authenticated
  using (user_id = (select auth.uid()));
create policy gw_no_order_delete on public.orders as restrictive for delete
  to anon, authenticated using (false);
create policy gw_catalog_read on public.products for select to anon, authenticated using (true);
create policy gw_reviews_read on public.reviews for select to anon, authenticated using (true);
create policy gw_review_insert on public.reviews for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy gw_review_guard on public.reviews as restrictive for insert to anon, authenticated
  with check (user_id = (select auth.uid()) and rating between 1 and 5
    and length(trim(comment)) between 1 and 250 and exists (
      select 1 from public.orders o where o.user_id = (select auth.uid())
        and o.product_id = reviews.product_id and o.payment_status = 'paid' and o.status = 'delivered'));

do $$
begin
  if to_regprocedure('public.ensure_admin_role()') is not null then
    revoke execute on function public.ensure_admin_role() from public, anon, authenticated;
  end if;
end $$;

insert into storage.buckets (id,name,public) values
  ('private-customizations','private-customizations',false),
  ('product-images','product-images',true)
on conflict (id) do nothing;
update storage.buckets set public = false where id in ('private-customizations','user-customizations');
create policy gw_private_objects on storage.objects as restrictive for all to anon, authenticated
  using (bucket_id not in ('private-customizations','user-customizations'))
  with check (bucket_id not in ('private-customizations','user-customizations','product-images'));
create policy gw_catalog_no_delete on storage.objects as restrictive for delete to anon, authenticated
  using (bucket_id <> 'product-images');
create policy gw_catalog_no_update on storage.objects as restrictive for update to anon, authenticated
  using (bucket_id <> 'product-images');
commit;
