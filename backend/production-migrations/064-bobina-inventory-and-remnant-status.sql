-- Kandidat migracji produkcyjnej. Nie uruchamiać bez odrębnej zgody.
-- Dodaje jawne oznaczenia wpisów inwentaryzacyjnych i resztek po zamknięciu zlecenia.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
  raise exception 'Brak wskazania i zgody dla projektu produkcyjnego';
 end if;
end $$;
begin;
alter table mes2.bobina_entries
 add column record_status text not null default 'production'
 check (record_status in ('production','inventory','order_remnant'));

create or replace view public.mes2_entries with (security_invoker=true) as
 select id,order_id,employee_id,day,machine,shift,produced,downtime_minutes,created_at,
        paper,capacity,roll_length,bobbin,remaining,done,waste,waste_reason,down_reason,notes,
        record_status
 from mes2.bobina_entries;

create or replace function public.mes2_edit_bobina_entry(p_id uuid,p_data jsonb,p_reason text)
returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare
 oldrow mes2.bobina_entries%rowtype;
 d date; m text; sh smallint; emp uuid; pap text; cap numeric; len numeric;
 prod integer; wast integer; finished boolean; downtime integer; ident text; idx integer; related integer; later boolean;
 new_status text;
begin
 if not mes2.has_permission('bobina.entry.edit') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_reason is null or length(trim(p_reason)) not between 1 and 500 or jsonb_typeof(p_data) is distinct from 'object' then raise exception 'Podaj powód i dane korekty';end if;
 select * into oldrow from mes2.bobina_entries where id=p_id;
 if not found then raise exception 'Nie znaleziono wpisu';end if;
 perform pg_advisory_xact_lock(hashtextextended(oldrow.order_id::text,73459));
 select * into oldrow from mes2.bobina_entries where id=p_id for update;
 if not found then raise exception 'Nie znaleziono wpisu';end if;
 d:=(p_data->>'day')::date;m:=trim(p_data->>'machine');sh:=(p_data->>'shift')::smallint;
 emp:=(p_data->>'employee_id')::uuid;pap:=trim(coalesce(p_data->>'paper',''));
 cap:=(p_data->>'capacity')::numeric;len:=(p_data->>'length')::numeric;
 prod:=(p_data->>'produced')::integer;wast:=(p_data->>'waste')::integer;
 finished:=(p_data->>'done')::boolean;downtime:=(p_data->>'downtime_minutes')::integer;
 new_status:=coalesce(nullif(p_data->>'record_status',''),oldrow.record_status);
 if d is null or length(coalesce(m,'')) not between 1 and 100 or sh is null or sh not between 1 and 3
 or cap is null or len is null or cap<=0 or len<=0 or len>cap or length(pap)>100
 or prod is null or prod<0 or wast is null or wast<0 or finished is null or downtime is null or downtime not between 0 and 1440
 or new_status not in ('production','inventory','order_remnant')
 or length(coalesce(p_data->>'notes',''))>1000 or length(coalesce(p_data->>'waste_reason',''))>500 or length(coalesce(p_data->>'down_reason',''))>500
 then raise exception 'Sprawdź dane wpisu';end if;
 if new_status is distinct from oldrow.record_status and not mes2.has_role(array['admin','owner']) then
  raise exception 'Status wpisu może zmienić administrator lub właściciel' using errcode='42501';
 end if;
 if new_status='order_remnant' and finished then raise exception 'Resztka po zamknięciu zlecenia musi pozostać niezakończoną bobiną';end if;
 if emp is distinct from oldrow.employee_id and not exists(select 1 from mes2.members where user_id=emp and active)
 then raise exception 'Wybierz aktywnego pracownika';end if;
 select count(*),coalesce(bool_or((created_at,id)>(oldrow.created_at,oldrow.id)),false) into related,later
 from mes2.bobina_entries where order_id=oldrow.order_id and bobbin=oldrow.bobbin and id<>p_id;
 if new_status='order_remnant' and later then raise exception 'Oznaczenie resztki ustaw w ostatnim wpisie tej bobiny';end if;
 if related>0 and (d is distinct from oldrow.day or m is distinct from oldrow.machine or pap is distinct from oldrow.paper or cap is distinct from oldrow.capacity or len is distinct from oldrow.roll_length)
 then raise exception 'Bobina ma powiązane wpisy. Datę, maszynę i materiał można zmienić tylko dla pojedynczego wpisu.';end if;
 if later and finished is distinct from oldrow.done then raise exception 'Status zmień w ostatnim wpisie bobiny';end if;
 ident:=oldrow.bobbin;
 if d is distinct from oldrow.day or m is distinct from oldrow.machine then
  idx:=mes2.bobina_next_index(oldrow.order_id,d,m);
  ident:=(select name from mes2.bobina_orders where id=oldrow.order_id)||'|'||d::text||'|'||m||'|'||idx::text;
 end if;
 update mes2.bobina_entries set day=d,machine=m,shift=sh,employee_id=emp,paper=pap,capacity=cap,roll_length=len,bobbin=ident,
  downtime_minutes=downtime,waste_reason=coalesce(p_data->>'waste_reason',''),down_reason=coalesce(p_data->>'down_reason',''),
  notes=coalesce(p_data->>'notes',''),record_status=new_status
 where id=p_id;
 perform public.mes2_update_entry(p_id,prod,wast,finished,trim(p_reason));
 if ident is distinct from oldrow.bobbin then perform mes2.refresh_bobina_history(oldrow.order_id,oldrow.bobbin,trim(p_reason));end if;
 insert into mes2.entry_audit(actor,entry_id,action,reason,before_data,after_data)
 values(auth.uid(),p_id,'update',trim(p_reason),to_jsonb(oldrow),(select to_jsonb(e) from mes2.bobina_entries e where e.id=p_id));
end $$;
revoke all on function public.mes2_edit_bobina_entry(uuid,jsonb,text) from public,anon;
grant execute on function public.mes2_edit_bobina_entry(uuid,jsonb,text) to authenticated;

create or replace function public.mes2_update_order(p_id uuid,p_name text,p_target integer,p_due date,p_closed boolean,p_reason text)
returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare previous mes2.bobina_orders%rowtype;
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
 if p_closed and not previous.closed and exists(
  select 1 from (
   select distinct on(e.bobbin) e.bobbin,e.done,e.record_status
   from mes2.bobina_entries e where e.order_id=p_id and e.bobbin<>''
   order by e.bobbin,e.day desc,e.shift desc,e.created_at desc,e.id desc
  ) active_rolls
  where not active_rolls.done and active_rolls.record_status<>'order_remnant'
 ) then raise exception 'Oznacz pozostałą bobinę jako „Resztka po zamknięciu zlecenia” albo zakończ bobinę';end if;
 update mes2.bobina_orders set name=trim(p_name),target=p_target,due=p_due,closed=p_closed where id=p_id;
 insert into mes2.order_audit(actor,order_id,reason,before_data,after_data)
 values(auth.uid(),p_id,trim(p_reason),to_jsonb(previous),(select to_jsonb(o) from mes2.bobina_orders o where o.id=p_id));
end $$;
revoke all on function public.mes2_update_order(uuid,text,integer,date,boolean,text) from public,anon;
grant execute on function public.mes2_update_order(uuid,text,integer,date,boolean,text) to authenticated;
notify pgrst,'reload schema';
commit;
