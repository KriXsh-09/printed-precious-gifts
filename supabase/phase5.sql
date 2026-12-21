-- Operations on individual order lines. Notes and staff identities stay private.
alter table public.orders
  add column ops_version integer not null default 0,
  add column paused boolean not null default false,
  add column carrier text,
  add column tracking text,
  add column replacement text,
  add column replacement_carrier text,
  add column replacement_tracking text,
  add column refunded numeric(14,2) not null default 0 check(refunded between 0 and price*quantity),
  add column due_date date;

create table public.order_events(
  id uuid primary key default gen_random_uuid(),
  line_id uuid not null references public.orders,
  occurred_at timestamptz not null default clock_timestamp(),
  actor uuid, action text not null, note text, amount numeric(14,2) not null default 0
);
alter table public.order_events enable row level security;
revoke all on public.order_events from public,anon,authenticated,service_role;
grant select,insert on public.order_events to service_role;
create index events_line on public.order_events(line_id,occurred_at);
create index events_day on public.order_events(occurred_at);
create unique index capture_once on public.order_events(line_id) where action='capture';
insert into public.order_events(line_id,occurred_at,action,amount,note)
select id,created_at,'capture',price*quantity,'Imported using order creation date'
from public.orders where payment_status in ('paid','review');

create function public.record_capture() returns trigger language plpgsql set search_path='' as $$
begin
  insert into public.order_events(line_id,action,amount) values(new.id,'capture',new.price*new.quantity);
  return new;
end;
$$;
revoke all on function public.record_capture() from public,anon,authenticated;
create trigger record_capture after update of payment_status on public.orders
for each row when(old.payment_status='pending' and new.payment_status in ('paid','review'))
execute function public.record_capture();

create function public.staff_action(line uuid, staff uuid, expected integer, op text,
  reason text, value_inr numeric, courier text, waybill text, deadline date)
returns void language plpgsql security invoker set search_path='' as $$
declare
  r public.orders%rowtype;
  credit numeric:=0;
  remaining numeric;
  simulation boolean;
begin
  if not exists(select 1 from public.user_roles where user_id=staff and role='admin') then
    raise sqlstate 'PT403' using message='Admin required';
  end if;
  select * into r from public.orders where id=line for update;
  if not found or r.ops_version is distinct from expected or r.payment_status not in ('paid','review') then
    raise sqlstate 'PT409' using message='Reload order';
  end if;
  remaining:=r.price*r.quantity-r.refunded;
  simulation:=r.razorpay_order_id ~ '^sim_[a-f0-9]{32}$';
  if (r.payment_status='review' and op<>'cancel') or
     (r.paused and op not in ('resume','cancel')) or
     (op in ('pause','refund','cancel','replace','schedule') and coalesce(length(trim(reason)),0)<3)
     or length(reason)>500 then
    raise sqlstate 'PT409' using message='Check state or reason';
  end if;
  if op in ('ship','ship replacement') and
     (coalesce(length(trim(courier)),0) not between 2 and 60 or coalesce(waybill,'') !~ '^[A-Za-z0-9_-]{3,80}$') then
    raise sqlstate 'PT400' using message='Tracking required';
  end if;
  case
    when op='schedule' and deadline is not null and r.status not in ('cancelled','delivered','shipped') then
      r.due_date:=deadline;
    when op='pause' and r.status not in ('shipped','delivered','cancelled') then r.paused:=true;
    when op='resume' and r.paused then r.paused:=false;
    when op='approve' and r.status='processing' and r.selected_size<>'Standard' and r.custom_photo_url is not null then
      r.status:='approved';
    when op='print' and r.status='approved' then r.status:='printing';
    when op='inspect' and (r.status='printing' or (r.status='processing' and r.selected_size='Standard')) then
      r.status:='quality check';
    when op='pack' and r.status='quality check' then r.status:='packed';
    when op='ship' and r.status='packed' then
      r.status:='shipped'; r.carrier:=trim(courier); r.tracking:=waybill;
    when op='deliver' and r.status='shipped' then r.status:='delivered';
    when op='cancel' and simulation and r.status in ('pending','processing','approved','printing','quality check','packed') then
      credit:=remaining; r.status:='cancelled'; r.paused:=false;
    when op='refund' and simulation and r.status in ('shipped','delivered') and r.replacement is null
      and value_inr>0 and value_inr<=remaining and round(value_inr,2)=value_inr then credit:=value_inr;
    when op='replace' and r.status='delivered' and r.replacement is null and r.refunded=0 then
      -- One damaged unit per case. The existing stock guard blocks edits during holds.
      perform 1 from public.products where id=r.product_id for update;
      if exists(select 1 from public.products where id=r.product_id and stock=0) then
        raise sqlstate 'PT409' using message='No replacement stock';
      end if;
      update public.products set stock=stock-1,revision=revision+1 where id=r.product_id and stock is not null;
      r.replacement:='preparing';
    when op='ship replacement' and r.replacement='preparing' then
      r.replacement:='shipped'; r.replacement_carrier:=trim(courier); r.replacement_tracking:=waybill;
    when op='deliver replacement' and r.replacement='shipped' then r.replacement:='delivered';
    else raise sqlstate 'PT409' using message='Action unavailable';
  end case;
  update public.orders set ops_version=expected+1,status=r.status,paused=r.paused,carrier=r.carrier,
    tracking=r.tracking,replacement=r.replacement,replacement_tracking=r.replacement_tracking,
    replacement_carrier=r.replacement_carrier,due_date=r.due_date,refunded=r.refunded+credit where id=line;
  insert into public.order_events(line_id,actor,action,note,amount)
    values(line,staff,op,concat_ws(' · ',nullif(trim(reason),''),courier,waybill,deadline::text),-credit);
end;
$$;
revoke all on function public.staff_action from public,anon,authenticated;
grant execute on function public.staff_action to service_role;

create function public.daily_finance(day_ist date)
returns table(reference text, gross numeric, refunds numeric, net numeric)
language sql stable security invoker set search_path='' as $$
  select o.razorpay_order_id, sum(greatest(e.amount,0)),sum(greatest(-e.amount,0)),sum(e.amount)
  from public.order_events e join public.orders o on o.id=e.line_id
  where e.occurred_at>=day_ist::timestamp at time zone 'Asia/Kolkata'
    and e.occurred_at<(day_ist+1)::timestamp at time zone 'Asia/Kolkata' and e.amount<>0
  group by o.razorpay_order_id order by o.razorpay_order_id;
$$;
revoke all on function public.daily_finance from public,anon,authenticated;
grant execute on function public.daily_finance to service_role;
