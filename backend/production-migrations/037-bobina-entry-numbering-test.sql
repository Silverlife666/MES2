-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Formularz i numerowanie Bobiny według dnia, maszyny i zlecenia.
begin;
do $$ begin
 if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe';end if;
end $$;
create or replace function public.mes2_bobina_settings() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
declare settings mes2.bobina_settings%rowtype;
begin
 if not mes2.has_permission('module.bobina.access') then raise exception 'Brak dostępu do Bobiny' using errcode='42501';end if;
 select * into settings from mes2.bobina_settings where id=1;
 return jsonb_build_object(
 'config',case when mes2.has_permission('bobina.config') then coalesce(settings.config,'{}'::jsonb)
 else (select coalesce(jsonb_object_agg(k,settings.config->k),'{}'::jsonb) from unnest(array['papers','defaultPaper','machines','defaultMachine','capacities','defaultCapacity','lengths','defaultLength','reasons','downReasons','shift']) k where settings.config ? k) end,
 'plan',case when mes2.has_permission('bobina.plan.view') then coalesce(settings.plan,'{}'::jsonb) else '{}'::jsonb end,
 'employeeNames',coalesce((select jsonb_object_agg(t.employee_id::text,t.name) from (
 select distinct e.employee_id,coalesce(nullif(trim(u.raw_user_meta_data->>'full_name'),''),nullif(trim(u.raw_user_meta_data->>'name'),''),nullif(u.email::text,''),'Konto usunięte') name
 from mes2.bobina_entries e left join auth.users u on u.id=e.employee_id
 where mes2.has_permission('bobina.entry.read_all') or (e.employee_id=auth.uid() and mes2.has_permission('bobina.entry.read_own'))
 ) t),'{}'::jsonb),'updated_at',settings.updated_at);
end $$;
create or replace function mes2.bobina_next_index(p_order uuid,p_day date,p_machine text) returns integer
language sql stable set search_path=pg_catalog,mes2 as $$
 select coalesce(max(case when array_length(parts,1)=4 and parts[2]=p_day::text and parts[3]=p_machine and parts[4] ~ '^[0-9]{1,8}$' then parts[4]::integer else 0 end),0)+1
 from (select string_to_array(e.bobbin,'|') parts from mes2.bobina_entries e where e.order_id=p_order) q;
$$;
create or replace function public.mes2_bobina_next_index(p_order uuid,p_day date,p_machine text) returns integer
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
begin
 if not mes2.has_permission('bobina.entry.add') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_day is null or nullif(trim(p_machine),'') is null or not exists(select 1 from mes2.bobina_orders where id=p_order and not closed and deleted_at is null) then return null;end if;
 return mes2.bobina_next_index(p_order,p_day,trim(p_machine));
end $$;
create or replace function public.mes2_add_bobina_entry(p_entry jsonb,p_resume text default null) returns text
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare oid uuid:=(p_entry->>'order_id')::uuid; d date:=(p_entry->>'day')::date; m text:=trim(p_entry->>'machine'); o mes2.bobina_orders%rowtype; prior mes2.bobina_entries%rowtype; idx integer; ident text; cap numeric; len numeric; produced integer:=(p_entry->>'produced')::integer; waste integer:=(p_entry->>'waste')::integer; finished boolean:=(p_entry->>'done')::boolean; used integer:=0; remaining numeric;
begin
 if not mes2.has_permission('bobina.entry.add') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if d is null or nullif(m,'') is null or length(m)>100 or produced is null or produced<0 or waste is null or waste<0 or finished is null then raise exception 'Nieprawidłowe dane wpisu';end if;
 perform pg_advisory_xact_lock(hashtextextended(oid::text,73459));
 select * into o from mes2.bobina_orders where id=oid and not closed and deleted_at is null;
 if not found then raise exception 'Zlecenie jest niedostępne';end if;
 if nullif(p_resume,'') is not null then
  select * into prior from mes2.bobina_entries where order_id=oid and bobbin=p_resume order by created_at desc,id desc limit 1;
  if not found or prior.done or prior.machine<>m then raise exception 'Bobina nie jest dostępna do wznowienia na tej maszynie';end if;
  ident:=prior.bobbin;cap:=prior.capacity;len:=prior.roll_length;
  select coalesce(sum(e.produced+e.waste),0)::integer into used from mes2.bobina_entries e where e.order_id=oid and e.bobbin=ident;
 else
  idx:=mes2.bobina_next_index(oid,d,m);
  ident:=o.name||'|'||d::text||'|'||m||'|'||idx::text;
  cap:=(p_entry->>'capacity')::numeric;len:=(p_entry->>'roll_length')::numeric;
 end if;
 if cap is null or len is null or cap<=0 or len<=0 or used+produced+waste>floor(cap/len) then raise exception 'Produkcja przekracza pojemność bobiny';end if;
 if finished then waste:=greatest(waste,floor(cap/len)::integer-used-produced);end if;
 finished:=finished or used+produced+waste>=floor(cap/len);
 remaining:=case when finished then 0 else greatest(0,cap-(used+produced+waste)*len) end;
 insert into mes2.bobina_entries(order_id,employee_id,day,machine,shift,produced,downtime_minutes,paper,capacity,roll_length,bobbin,remaining,done,waste,waste_reason,down_reason,notes)
 values(oid,auth.uid(),d,m,(p_entry->>'shift')::smallint,produced,(p_entry->>'downtime_minutes')::integer,
 coalesce(prior.paper,p_entry->>'paper',''),cap,len,ident,remaining,finished,waste,coalesce(p_entry->>'waste_reason',''),coalesce(p_entry->>'down_reason',''),coalesce(p_entry->>'notes',''));
 return ident;
end $$;
revoke all on function mes2.bobina_next_index(uuid,date,text) from public,anon,authenticated;
revoke all on function public.mes2_bobina_next_index(uuid,date,text),public.mes2_add_bobina_entry(jsonb,text) from public,anon;
grant execute on function public.mes2_bobina_next_index(uuid,date,text),public.mes2_add_bobina_entry(jsonb,text) to authenticated;
notify pgrst,'reload schema';
commit;
