-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Wyłącznie dla odizolowanego projektu tjzbworbytwxmrkbhoee.
begin;
do $$ begin
  if current_setting('app.mes2_production_approved', true) is distinct from 'yes' then
    raise exception 'Odmowa: wymagane jawne oznaczenie odizolowanego środowiska testowego';
  end if;
end $$;

alter table mes2.bobina_orders add column due date;
create table mes2.order_audit (
  id bigint generated always as identity primary key,
  actor uuid not null references auth.users(id),
  order_id uuid not null references mes2.bobina_orders(id),
  reason text not null check(length(trim(reason)) > 0),
  before_data jsonb not null,
  after_data jsonb not null,
  created_at timestamptz not null default now()
);
alter table mes2.order_audit enable row level security;
revoke all on mes2.order_audit from public, anon, authenticated;

create or replace view public.mes2_orders with (security_invoker=true) as
  select id,name,target,created_at,created_by,paper,capacity,roll_length,closed,due
  from mes2.bobina_orders;
revoke all on public.mes2_orders from public,anon;
grant select,insert on public.mes2_orders to authenticated;
revoke insert on mes2.bobina_orders,public.mes2_orders from authenticated;
revoke insert(name,target,paper,capacity,roll_length,closed,due) on mes2.bobina_orders,public.mes2_orders from authenticated;

create or replace function public.mes2_create_order(
  p_name text,p_target integer,p_paper text,p_capacity numeric,p_roll_length numeric,p_due date
) returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
begin
  if not mes2.has_role(array['owner','admin']) then
    raise exception 'Brak uprawnień' using errcode='42501';
  end if;
  if p_name is null or length(trim(p_name)) not between 1 and 100
     or p_target is null or p_target<1
     or p_capacity is null or p_capacity<0
     or p_roll_length is null or p_roll_length<0 then
    raise exception 'Sprawdź nazwę, cel i dane bobiny';
  end if;
  perform pg_advisory_xact_lock(617268421);
  if exists(select 1 from mes2.bobina_orders where lower(name)=lower(trim(p_name))) then
    raise exception 'Zlecenie o tej nazwie już istnieje';
  end if;
  insert into mes2.bobina_orders(name,target,paper,capacity,roll_length,due,created_by)
  values(trim(p_name),p_target,coalesce(trim(p_paper),''),p_capacity,p_roll_length,p_due,auth.uid());
end $$;

create or replace function public.mes2_update_order(
  p_id uuid, p_name text, p_target integer, p_due date, p_closed boolean, p_reason text
) returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare previous mes2.bobina_orders%rowtype;
begin
  if not mes2.has_role(array['owner','admin']) then
    raise exception 'Brak uprawnień' using errcode='42501';
  end if;
  if p_id is null or p_name is null or length(trim(p_name)) not between 1 and 100
     or p_target is null or p_target<1 or p_closed is null
     or p_reason is null or length(trim(p_reason)) not between 1 and 500 then
    raise exception 'Sprawdź nazwę, ilość, status zlecenia i powód zmiany';
  end if;
  select * into previous from mes2.bobina_orders where id=p_id for update;
  if not found then raise exception 'Nie znaleziono zlecenia'; end if;
  perform pg_advisory_xact_lock(617268421);
  if exists(select 1 from mes2.bobina_orders where id<>p_id and lower(name)=lower(trim(p_name))) then
    raise exception 'Zlecenie o tej nazwie już istnieje';
  end if;
  if p_closed and exists(
    select 1 from (
      select distinct on (e.bobbin) e.bobbin,e.done
      from mes2.bobina_entries e
      where e.order_id=p_id and e.bobbin<>''
      order by e.bobbin,e.created_at desc,e.id desc
    ) active_rolls where not active_rolls.done
  ) then raise exception 'Najpierw zakończ otwarte bobiny tego zlecenia'; end if;
  update mes2.bobina_orders set name=trim(p_name),target=p_target,due=p_due,closed=p_closed where id=p_id;
  insert into mes2.order_audit(actor,order_id,reason,before_data,after_data)
  values(auth.uid(),p_id,trim(p_reason),to_jsonb(previous),
    (select to_jsonb(o) from mes2.bobina_orders o where o.id=p_id));
end $$;
revoke all on function public.mes2_update_order(uuid,text,integer,date,boolean,text) from public,anon;
grant execute on function public.mes2_update_order(uuid,text,integer,date,boolean,text) to authenticated;
revoke all on function public.mes2_create_order(text,integer,text,numeric,numeric,date) from public,anon;
grant execute on function public.mes2_create_order(text,integer,text,numeric,numeric,date) to authenticated;
notify pgrst,'reload schema';
commit;
