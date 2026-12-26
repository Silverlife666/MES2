-- Kandydat produkcyjny. Uruchomić dopiero po odrębnej zgodzie.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
  raise exception 'Brak wskazania i zgody dla projektu produkcyjnego';
 end if;
end $$;
begin;
create or replace function public.mes2_update_order(p_id uuid,p_name text,p_target integer,p_due date,p_closed boolean,p_reason text)
returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare
 previous mes2.bobina_orders%rowtype;
 blockers text;
begin
 if not mes2.has_permission('bobina.order.manage') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_id is null or p_name is null or length(trim(p_name)) not between 1 and 100 or p_target is null or p_target<1
 or p_closed is null or p_reason is null or length(trim(p_reason)) not between 1 and 500 then
  raise exception 'Sprawdź nazwę, ilość, status zlecenia i powód zmiany';
 end if;
 select * into previous from mes2.bobina_orders where id=p_id for update;
 if not found or previous.deleted_at is not null then raise exception 'Nie znaleziono aktywnego zlecenia';end if;
 perform pg_advisory_xact_lock(617268421);
 if lower(trim(previous.name))<>lower(trim(p_name)) and exists(
  select 1 from mes2.bobina_orders where id<>p_id and deleted_at is null and lower(trim(name))=lower(trim(p_name))
 ) then raise exception 'Zlecenie o tej nazwie już istnieje';end if;
 if p_closed and not previous.closed then
  select string_agg(
   format('• Bobina %s — %s, maszyna %s, zmiana %s, pozostało %s m',
    coalesce(nullif(split_part(active.bobbin,'|',4),''),active.bobbin),
    to_char(active.day,'DD.MM.YYYY'),active.machine,active.shift,active.remaining),
   E'\n' order by active.day,active.shift,active.bobbin
  ) into blockers
  from (
   select distinct on(e.bobbin)
    e.bobbin,e.done,e.record_status,e.day,e.machine,e.shift,e.remaining,e.created_at,e.id
   from mes2.bobina_entries e
   where e.order_id=p_id and e.bobbin<>''
   order by e.bobbin,e.day desc,e.shift desc,e.created_at desc,e.done desc,e.id desc
  ) active
  where not active.done and active.record_status not in ('inventory','order_remnant');
  if blockers is not null then
   raise exception using message='Nie można zamknąć zlecenia. Zakończ poniższe bobiny albo oznacz je jako Inwentaryzacja lub Resztka po zamknięciu zlecenia:'||E'\n'||blockers;
  end if;
 end if;
 update mes2.bobina_orders set name=trim(p_name),target=p_target,due=p_due,closed=p_closed where id=p_id;
 insert into mes2.order_audit(actor,order_id,reason,before_data,after_data)
 values(auth.uid(),p_id,trim(p_reason),to_jsonb(previous),(select to_jsonb(o) from mes2.bobina_orders o where o.id=p_id));
end $$;
revoke all on function public.mes2_update_order(uuid,text,integer,date,boolean,text) from public,anon;
grant execute on function public.mes2_update_order(uuid,text,integer,date,boolean,text) to authenticated;
notify pgrst,'reload schema';
commit;
