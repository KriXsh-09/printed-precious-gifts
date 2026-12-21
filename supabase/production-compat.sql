-- Existing production schema only. Apply under the same transaction as phases 1,3-6 and customer_address.
alter table public.orders
 add column legacy boolean not null default true,
 alter column user_email drop not null,
 drop constraint orders_payment_status_check,
 drop constraint orders_status_check;
alter table public.orders
 alter column legacy set default false,
 add constraint orders_payment_status_check check (payment_status in ('pending','paid','failed','review')),
 add constraint orders_status_check check (status in ('pending','processing','shipped','delivered','cancelled','approved','printing','quality check','packed'));
