-- Singleton configuration. Existing reservations can still settle during a pause.
create table public.intake (
  id boolean primary key default true check(id),
  paused boolean not null default false,
  daily_units integer check(daily_units between 1 and 100000),
  revision integer not null default 0,
  changed_by uuid, changed_at timestamptz not null default now()
);
insert into public.intake default values;
alter table public.intake enable row level security;
revoke all on public.intake from public,anon,authenticated,service_role;
grant select, update on public.intake to service_role;

create index custom_daily on public.orders(created_at)
  where selected_size <> 'Standard' and status <> 'cancelled';

create function public.check_intake() returns trigger language plpgsql set search_path='' as $$
declare
  config public.intake%rowtype;
  day_start timestamptz;
  taken bigint;
begin
  if tg_op='UPDATE' and (old.payment_status<>'pending' or new.payment_status<>'paid') then
    return new;
  end if;
  if tg_op='UPDATE' and old.reserved_until>clock_timestamp() then return new; end if;
  select * into strict config from public.intake where id for update;
  if tg_op='INSERT' and config.paused then
    raise sqlstate 'PT503' using message='New checkout paused';
  end if;
  if config.daily_units is null or new.selected_size='Standard' then return new; end if;
  day_start:=date_trunc('day',new.created_at at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  select coalesce(sum(quantity),0) into taken from public.orders
    where created_at>=day_start and created_at<day_start+interval '24 hours'
      and id<>new.id and selected_size<>'Standard' and status<>'cancelled'
      and (payment_status='paid' or (payment_status='pending' and reserved_until>clock_timestamp()));
  if taken+new.quantity>config.daily_units then
    raise sqlstate 'PT409' using message='Daily custom capacity reached';
  end if;
  return new;
end;
$$;
revoke all on function public.check_intake() from public,anon,authenticated;
create trigger intake_check before insert or update of payment_status on public.orders
for each row execute function public.check_intake();
