-- One optional default per account. Order snapshots remain independent.
create table public.delivery_defaults (
 user_id uuid primary key references auth.users(id) on delete cascade,
 recipient text not null check(length(trim(recipient)) between 1 and 100),
 mobile text not null check(mobile ~ '^[6-9][0-9]{9}$'),
 street text not null check(length(trim(street)) between 1 and 180),
 area text not null check(length(trim(area)) between 1 and 100),
 landmark text not null default '' check(length(landmark)<=80),
 city text not null check(length(trim(city)) between 1 and 80),
 region text not null check(length(trim(region)) between 1 and 60),
 pin text not null check(pin ~ '^[1-9][0-9]{5}$')
);
alter table public.delivery_defaults enable row level security;
revoke all on public.delivery_defaults from public, anon, authenticated;
grant select,insert,update,delete on public.delivery_defaults to authenticated;
create policy own_delivery_default on public.delivery_defaults for all to authenticated
 using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
