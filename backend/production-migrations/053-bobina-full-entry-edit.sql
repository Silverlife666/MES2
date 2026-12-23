-- Edycja pełnych danych wpisu Bobiny.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi' or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Brak wskazania projektu produkcyjnego';end if;
end $$;
begin;
create or replace function public.mes2_edit_bobina_entry(p_id uuid,p_data jsonb,p_reason text)
returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare
 oldrow mes2.bobina_entries%rowtype;
 d date; m text; sh smallint; emp uuid; pap text; cap numeric; len numeric;
 prod integer; wast integer; finished boolean; downtime integer; ident text; idx integer; related integer; later boolean;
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
 if d is null or length(coalesce(m,'')) not between 1 and 100 or sh is null or sh not between 1 and 3
 or cap is null or len is null or cap<=0 or len<=0 or len>cap or length(pap)>100
 or prod is null or prod<0 or wast is null or wast<0 or finished is null or downtime is null or downtime not between 0 and 1440
 or length(coalesce(p_data->>'notes',''))>1000 or length(coalesce(p_data->>'waste_reason',''))>500 or length(coalesce(p_data->>'down_reason',''))>500
 then raise exception 'Sprawdź dane wpisu';end if;
 if emp is distinct from oldrow.employee_id and not exists(select 1 from mes2.members where user_id=emp and active)
 then raise exception 'Wybierz aktywnego pracownika';end if;
 select count(*),coalesce(bool_or((created_at,id)>(oldrow.created_at,oldrow.id)),false) into related,later
 from mes2.bobina_entries where order_id=oldrow.order_id and bobbin=oldrow.bobbin and id<>p_id;
 if related>0 and (d is distinct from oldrow.day or m is distinct from oldrow.machine or pap is distinct from oldrow.paper or cap is distinct from oldrow.capacity or len is distinct from oldrow.roll_length)
 then raise exception 'Bobina ma powiązane wpisy. Datę, maszynę i materiał można zmienić tylko dla pojedynczego wpisu.';end if;
 if later and finished is distinct from oldrow.done then raise exception 'Status zmień w ostatnim wpisie bobiny';end if;
 ident:=oldrow.bobbin;
 if d is distinct from oldrow.day or m is distinct from oldrow.machine then
  idx:=mes2.bobina_next_index(oldrow.order_id,d,m);
  ident:=(select name from mes2.bobina_orders where id=oldrow.order_id)||'|'||d::text||'|'||m||'|'||idx::text;
 end if;
 update mes2.bobina_entries set day=d,machine=m,shift=sh,employee_id=emp,paper=pap,capacity=cap,roll_length=len,bobbin=ident,
 downtime_minutes=downtime,waste_reason=coalesce(p_data->>'waste_reason',''),down_reason=coalesce(p_data->>'down_reason',''),notes=coalesce(p_data->>'notes','')
 where id=p_id;
 perform public.mes2_update_entry(p_id,prod,wast,finished,trim(p_reason));
 if ident is distinct from oldrow.bobbin then perform mes2.refresh_bobina_history(oldrow.order_id,oldrow.bobbin,trim(p_reason));end if;
 insert into mes2.entry_audit(actor,entry_id,action,reason,before_data,after_data)
 values(auth.uid(),p_id,'update',trim(p_reason),to_jsonb(oldrow),(select to_jsonb(e) from mes2.bobina_entries e where e.id=p_id));
end $$;
revoke all on function public.mes2_edit_bobina_entry(uuid,jsonb,text) from public,anon;
grant execute on function public.mes2_edit_bobina_entry(uuid,jsonb,text) to authenticated;
notify pgrst,'reload schema';
commit;

