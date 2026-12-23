-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Wyłącznie odizolowana baza testowa MES2.
begin;
alter table mes2.bobina_corrections add column if not exists transfer_id uuid, add column if not exists note text, add column if not exists system_count bigint, add column if not exists actual_count bigint;
create table if not exists mes2.correction_audit(id uuid primary key default gen_random_uuid(),actor uuid not null,reason text not null,details jsonb not null,created_at timestamptz not null default now());
alter table mes2.correction_audit enable row level security;
revoke all on mes2.correction_audit from public,anon,authenticated;
create or replace function public.mes2_correction_action(p_action text,p_order uuid,p_to uuid,p_quantity bigint,p_reason text,p_note text,p_id uuid)
returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare balance bigint; dest bigint; tid uuid; c mes2.bobina_corrections%rowtype; removed jsonb; k uuid;
begin
 if not mes2.has_permission('bobina.correct') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_reason is null or length(trim(p_reason)) not between 1 and 200 or length(coalesce(p_note,''))>500 then raise exception 'Sprawdź powód i uwagę';end if;
 if p_action='undo' then
  select * into c from mes2.bobina_corrections where id=p_id;
  if not found then raise exception 'Nie znaleziono korekty';end if;
  for k in select distinct order_id from mes2.bobina_corrections where id=p_id or (c.transfer_id is not null and transfer_id=c.transfer_id) order by order_id loop
   perform pg_advisory_xact_lock(hashtextextended(k::text,73459));
  end loop;
  if exists(select 1 from mes2.bobina_corrections x where (x.id=p_id or (c.transfer_id is not null and x.transfer_id=c.transfer_id)) and coalesce((select sum(produced) from mes2.bobina_entries where order_id=x.order_id),0)+coalesce((select sum(delta) from mes2.bobina_corrections where order_id=x.order_id),0)-(select sum(y.delta) from mes2.bobina_corrections y where y.order_id=x.order_id and (y.id=p_id or (c.transfer_id is not null and y.transfer_id=c.transfer_id)))<0) then raise exception 'Cofnięcie spowodowałoby ujemny stan';end if;
  select jsonb_agg(to_jsonb(x)) into removed from mes2.bobina_corrections x where x.id=p_id or (c.transfer_id is not null and x.transfer_id=c.transfer_id);
  insert into mes2.correction_audit(actor,reason,details) values(auth.uid(),trim(p_reason),removed);
  delete from mes2.bobina_corrections where id=p_id or (c.transfer_id is not null and transfer_id=c.transfer_id);
  return;
 end if;
 if p_action not in ('count','transfer') or p_order is null or p_quantity is null or p_quantity<0 or p_quantity>2147483647 then raise exception 'Nieprawidłowe dane';end if;
 if p_action='transfer' and (p_to is null or p_to=p_order or p_quantity=0) then raise exception 'Wybierz dwa różne zlecenia i dodatnią ilość';end if;
 for k in select distinct v from unnest(array[p_order,case when p_action='transfer' then p_to else p_order end]) v order by v loop
  perform pg_advisory_xact_lock(hashtextextended(k::text,73459));
  if not exists(select 1 from mes2.bobina_orders where id=k and deleted_at is null) then raise exception 'Nie znaleziono aktywnego zlecenia';end if;
 end loop;
 select coalesce((select sum(produced) from mes2.bobina_entries where order_id=p_order),0)+coalesce((select sum(delta) from mes2.bobina_corrections where order_id=p_order),0) into balance;
 if p_action='count' then
  if p_quantity=balance or abs(p_quantity-balance)>2147483647 then raise exception 'Stan jest niezmieniony lub poza zakresem';end if;
  insert into mes2.bobina_corrections(order_id,delta,reason,note,system_count,actual_count) values(p_order,(p_quantity-balance)::integer,trim(p_reason),p_note,balance,p_quantity);
 else
  if p_quantity>balance then raise exception 'Ilość przekracza stan źródłowy';end if;
  select coalesce((select sum(produced) from mes2.bobina_entries where order_id=p_to),0)+coalesce((select sum(delta) from mes2.bobina_corrections where order_id=p_to),0) into dest;
  tid:=gen_random_uuid();
  insert into mes2.bobina_corrections(order_id,delta,reason,note,transfer_id,system_count,actual_count) values
   (p_order,-p_quantity::integer,'Transfer',p_note,tid,balance,balance-p_quantity),
   (p_to,p_quantity::integer,'Transfer',p_note,tid,dest,dest+p_quantity);
 end if;
end $$;
revoke all on function public.mes2_correction_action(text,uuid,uuid,bigint,text,text,uuid) from public,anon;
grant execute on function public.mes2_correction_action(text,uuid,uuid,bigint,text,text,uuid) to authenticated;
notify pgrst,'reload schema';
commit;