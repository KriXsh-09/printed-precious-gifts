-- Serialize new checkout attempts for one account, including concurrent tabs.
create function public.guard_checkout() returns trigger
language plpgsql set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 4));
  if exists(select 1 from public.orders where user_id=new.user_id
    and razorpay_order_id<>new.razorpay_order_id
    and payment_status='pending' and reserved_until>clock_timestamp()) then
    raise sqlstate 'PT423' using message='Resume checkout from My Orders';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_checkout() from public,anon,authenticated;
create trigger checkout_guard before insert on public.orders
for each row execute function public.guard_checkout();
