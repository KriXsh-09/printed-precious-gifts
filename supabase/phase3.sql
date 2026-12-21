-- Apply once before deploying the phase 3 API. NULL stock means untracked.
alter table public.products
  add column size_prices jsonb check (size_prices is null or
    (collection_id in ('divine','singles','couples') and jsonb_typeof(size_prices)='object' and size_prices <> '{}'::jsonb)),
  add column stock integer check (stock >= 0),
  add column is_available boolean not null default true,
  add column revision bigint not null default 0;

alter table public.orders add column reserved_until timestamptz,
  add column stock_debited boolean not null default false;
create index orders_active_holds on public.orders(product_id,reserved_until)
  where payment_status='pending' and status='pending';

-- The product row serializes competing checkouts. Expired holds are ignored
-- automatically. Late captures must still fit alongside other active holds.
create function public.manage_inventory() returns trigger
language plpgsql set search_path='' as $$
declare
  p public.products%rowtype;
  held bigint;
  expected numeric;
  height text;
begin
  if tg_op='UPDATE' then
    if new.status='cancelled' and old.stock_debited then
      update public.products set stock=stock+old.quantity, revision=revision+1
        where id=old.product_id and stock is not null;
      new.stock_debited := false;
      return new;
    end if;
    if old.payment_status <> 'pending' or new.payment_status <> 'paid' then
      return new;
    end if;
  end if;

  select * into strict p from public.products where id=new.product_id for update;
  if tg_op='INSERT' then
    if p.collection_id in ('vault','lamps','readymade') then
      if new.selected_size='Standard' and new.custom_photo_url is null then expected:=p.price; end if;
    elsif right(new.selected_size,1)='"' and new.custom_photo_url is not null then
      height:=left(new.selected_size,-1);
      if p.size_prices is not null then
        expected:=(p.size_prices->>height)::numeric;
      else
        expected:=case height when '4' then coalesce(p.price_4in,p.price)
          when '6' then coalesce(p.price_6in,p.price*1.5)
          when '8' then coalesce(p.price_8in,p.price*2) end;
      end if;
    end if;
    if not p.is_available or expected is distinct from new.price or new.payment_status <> 'pending' then
      raise sqlstate 'PT409' using message='Catalog changed';
    end if;
    new.reserved_until:=clock_timestamp()+interval '15 minutes';
  else
    new.reserved_until:=null;
  end if;

  if p.stock is not null then
    select coalesce(sum(quantity),0) into held from public.orders
      where product_id=p.id and id<>new.id and payment_status='pending'
        and status='pending' and reserved_until>clock_timestamp();
    if p.stock < held+new.quantity then
      raise sqlstate 'PT409' using message='Insufficient capacity';
    end if;
    if tg_op='UPDATE' then
      update public.products set stock=stock-new.quantity,revision=revision+1 where id=p.id;
      new.stock_debited:=true;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.manage_inventory() from public,anon,authenticated;
create trigger order_inventory before insert or update of payment_status,status
on public.orders for each row execute function public.manage_inventory();

-- Prevent manual inventory edits from invalidating live checkouts.
create function public.check_inventory_edit() returns trigger
language plpgsql set search_path='' as $$
begin
  if exists(select 1 from public.orders where product_id=new.id
    and payment_status='pending' and status='pending' and reserved_until>clock_timestamp()) then
    raise sqlstate 'PT409' using message='Active checkout, retry later';
  end if;
  return new;
end;
$$;
revoke all on function public.check_inventory_edit() from public,anon,authenticated;
create trigger inventory_edit before update of stock on public.products
for each row when (pg_trigger_depth()=0 and old.stock is distinct from new.stock)
execute function public.check_inventory_edit();
