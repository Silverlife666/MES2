-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Import archiwum Bobiny 1.0 do odizolowanego środowiska testowego.
begin;
do $$ begin
  if current_setting('app.mes2_production_approved', true) is distinct from 'yes' then
    raise exception 'Odmowa: wymagane jawne oznaczenie odizolowanego środowiska testowego';
  end if;
end $$;

create table if not exists mes2.bobina_import_sources(
 source_key text primary key,
 source_kind text not null check(source_kind in ('entry','correction','shift')),
 created_at timestamptz not null default now(),
 imported_by uuid not null references auth.users(id)
);
alter table mes2.bobina_import_sources enable row level security;
revoke all on mes2.bobina_import_sources from public,anon,authenticated;

create or replace function public.mes2_bobina_import_members()
returns table(user_id uuid,email text)
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
begin
 if not mes2.has_permission('bobina.data') then raise exception 'Brak uprawnienia do importu Bobiny' using errcode='42501';end if;
 return query select m.user_id,u.email::text from mes2.members m join auth.users u on u.id=m.user_id where m.active order by lower(u.email);
end $$;

create or replace function public.mes2_import_bobina_archive(p_archive jsonb,p_employee_map jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare payload jsonb;settings jsonb;item jsonb;order_item jsonb;v_source_key text;employee_name text;employee_uuid uuid;order_name text;order_uuid uuid;order_map jsonb:='{}'::jsonb;imported_plan jsonb:='{}'::jsonb;entry_count integer:=0;correction_count integer:=0;shift_count integer:=0;skipped_count integer:=0;plan_count integer:=0;matched_order_count integer:=0;existing_count integer;cfg jsonb;
begin
 if not mes2.has_permission('bobina.data') or not mes2.has_permission('bobina.order.manage') or not mes2.has_permission('bobina.entry.add') then raise exception 'Import wymaga praw do danych, zleceń i wpisów Bobiny' using errcode='42501';end if;
 if p_archive is null or octet_length(p_archive::text)>5242880 then raise exception 'Plik archiwum jest pusty albo przekracza 5 MB';end if;
 payload:=coalesce(p_archive->'data',p_archive);
 if jsonb_typeof(payload)<>'object' or jsonb_typeof(payload->'orders')<>'array' or jsonb_typeof(payload->'entries')<>'array' then raise exception 'Nieprawidłowy format archiwum Bobiny 1.0';end if;
 if jsonb_array_length(payload->'orders')>500 or jsonb_array_length(payload->'entries')>20000 then raise exception 'Archiwum przekracza limit 500 zleceń lub 20 000 wpisów';end if;
 if jsonb_typeof(coalesce(p_employee_map,'{}'::jsonb))<>'object' then raise exception 'Brak mapowania pracowników';end if;
 for order_item in select value from jsonb_array_elements(payload->'orders') loop
  order_name:=trim(coalesce(order_item->>'name',''));
  if length(order_name) not between 1 and 100 then raise exception 'Archiwum zawiera zlecenie bez poprawnej nazwy';end if;
  select count(*) into existing_count from mes2.bobina_orders where lower(name)=lower(order_name);
  if existing_count=1 then select id into order_uuid from mes2.bobina_orders where lower(name)=lower(order_name); end if;
  if existing_count>1 then raise exception 'W bazie testowej są zduplikowane zlecenia o nazwie %',order_name;end if;
  if existing_count=0 then
   insert into mes2.bobina_orders(name,target,paper,capacity,roll_length,due,closed,created_by)
   values(order_name,greatest(1,coalesce(nullif(order_item->>'target','')::integer,1)),coalesce(order_item->>'paper',''),greatest(0,coalesce(nullif(order_item->>'cap','')::numeric,0)),greatest(0,coalesce(nullif(order_item->>'len','')::numeric,0)),nullif(order_item->>'due','')::date,coalesce((order_item->>'closed')::boolean,false),auth.uid()) returning id into order_uuid;
  else
   matched_order_count:=matched_order_count+1;
  end if;
  order_map:=jsonb_set(order_map,array[lower(order_name)],to_jsonb(order_uuid::text),true);
  if jsonb_typeof(order_item->'aliases')='array' then
   for item in select value from jsonb_array_elements(order_item->'aliases') loop if length(trim(coalesce(item#>>'{}','')))>0 then order_map:=jsonb_set(order_map,array[lower(trim(item#>>'{}'))],to_jsonb(order_uuid::text),true);end if;end loop;
  end if;
 end loop;
 for item in select value from jsonb_array_elements(payload->'entries') where value->>'kind'='plan' loop
  if length(trim(coalesce(item->>'machine',''))) between 1 and 100 then
   imported_plan:=jsonb_set(imported_plan,array[trim(item->>'machine')],coalesce((select jsonb_agg(to_jsonb(order_map->>lower(trim(q#>>'{}')))) from jsonb_array_elements(coalesce(item->'queue','[]'::jsonb)) q where order_map ? lower(trim(q#>>'{}'))),'[]'::jsonb),true);
   plan_count:=plan_count+1;
  end if;
 end loop;
 for item in select value from jsonb_array_elements(payload->'entries') order by case when value->>'kind'='corr' then 2 else 1 end loop
  if coalesce(item->>'kind','entry')='corr' and item->>'corr_field'='produced' then
   v_source_key:='corr:'||coalesce(nullif(item->>'uid',''),md5(item::text));
   if exists(select 1 from mes2.bobina_import_sources s where s.source_key=v_source_key) then skipped_count:=skipped_count+1;continue;end if;
   order_name:=lower(trim(coalesce(item->>'order','')));order_uuid:=nullif(order_map->>order_name,'')::uuid;
   if order_uuid is null then raise exception 'Korekta nie pasuje do zlecenia: %',coalesce(item->>'order','');end if;
   insert into mes2.bobina_corrections(order_id,delta,reason,created_by) values(order_uuid,coalesce(nullif(item->>'corr_cnt','')::integer,0)-coalesce(nullif(item->>'corr_sys','')::integer,0),coalesce(nullif(trim(item->>'corr_reason'),''),'Korekta zaimportowana z Bobiny 1.0'),auth.uid());
   insert into mes2.bobina_import_sources(source_key,source_kind,imported_by) values(v_source_key,'correction',auth.uid());correction_count:=correction_count+1;
  elsif coalesce(item->>'kind','entry')='shift' then
   v_source_key:='shift:'||coalesce(nullif(item->>'uid',''),md5(item::text));
   if exists(select 1 from mes2.bobina_import_sources s where s.source_key=v_source_key) then skipped_count:=skipped_count+1;continue;end if;
   employee_name:=coalesce(nullif(trim(item->>'employee'),''),nullif(trim(item->>'by'),''),'');
   if employee_name<>'' then employee_uuid:=nullif(p_employee_map->>employee_name,'')::uuid;else employee_uuid:=auth.uid();end if;
   if employee_uuid is null or not exists(select 1 from mes2.members where user_id=employee_uuid and active) then raise exception 'Brakuje aktywnego konta dla pracownika ze zmiany: %',employee_name;end if;
   insert into mes2.bobina_shifts(employee_id,day,shift,machine,hours) values(employee_uuid,(item->>'date')::date,greatest(1,least(3,coalesce(nullif(item->>'shift','')::smallint,1))),coalesce(item->>'machine',''),greatest(.01,least(24,coalesce(nullif(item->>'hours','')::numeric,8))));
   insert into mes2.bobina_import_sources(source_key,source_kind,imported_by) values(v_source_key,'shift',auth.uid());shift_count:=shift_count+1;
  elsif coalesce(item->>'kind','entry') in ('entry','') then
   v_source_key:='entry:'||coalesce(nullif(item->>'uid',''),md5(item::text));
   if exists(select 1 from mes2.bobina_import_sources s where s.source_key=v_source_key) then skipped_count:=skipped_count+1;continue;end if;
   employee_name:=coalesce(nullif(trim(item->>'employee'),''),nullif(trim(item->>'by'),''),'');
   employee_uuid:=nullif(p_employee_map->>employee_name,'')::uuid;
   if employee_uuid is null or not exists(select 1 from mes2.members where user_id=employee_uuid and active) then raise exception 'Brakuje aktywnego konta dla pracownika: %',employee_name;end if;
   order_name:=lower(trim(coalesce(item->>'order','')));order_uuid:=nullif(order_map->>order_name,'')::uuid;
   if order_uuid is null then raise exception 'Wpis nie pasuje do zlecenia: %',coalesce(item->>'order','');end if;
   insert into mes2.bobina_entries(order_id,employee_id,day,machine,shift,produced,downtime_minutes,paper,capacity,roll_length,bobbin,remaining,done,waste,waste_reason,down_reason,notes)
   values(order_uuid,employee_uuid,(item->>'date')::date,coalesce(item->>'machine',''),greatest(1,least(3,coalesce(nullif(item->>'shift','')::smallint,1))),greatest(0,coalesce(nullif(item->>'produced','')::integer,0)),greatest(0,coalesce(nullif(item->>'down_min','')::integer,0)),coalesce(item->>'paper',''),greatest(0,coalesce(nullif(item->>'capacity','')::numeric,nullif(item->>'bobbin_m','')::numeric,0)),greatest(0,coalesce(nullif(item->>'roll_length_m','')::numeric,nullif(item->>'length','')::numeric,0)),coalesce(nullif(item->>'bobbin_id',''),nullif(item->>'bobbin_index',''),''),greatest(0,coalesce(nullif(item->>'remaining_m','')::numeric,nullif(item->>'carry_m','')::numeric,0)),coalesce(lower(item->>'completed') in ('true','t','yes','y','tak','1'),lower(item->>'done') in ('true','t','yes','y','tak','1'),false),greatest(0,coalesce(nullif(item->>'waste','')::integer,0)),coalesce(item->>'waste_reason',''),coalesce(item->>'down_reason',''),coalesce(item->>'notes',''));
   insert into mes2.bobina_import_sources(source_key,source_kind,imported_by) values(v_source_key,'entry',auth.uid());entry_count:=entry_count+1;
  end if;
 end loop;
 settings:=coalesce(payload->'settings','{}'::jsonb);
 cfg:=jsonb_build_object('machines',coalesce(settings->'machines','[]'::jsonb),'shift',coalesce(settings->'default_shift','"1"'::jsonb));
 insert into mes2.bobina_settings(id,config,plan,updated_at,updated_by) values(1,cfg,imported_plan,now(),auth.uid())
 on conflict(id) do update set config=excluded.config,plan=case when plan_count>0 then excluded.plan else mes2.bobina_settings.plan end,updated_at=now(),updated_by=auth.uid();
 return jsonb_build_object('orders',jsonb_array_length(payload->'orders'),'matchedOrders',matched_order_count,'entries',entry_count,'corrections',correction_count,'shifts',shift_count,'plannedMachines',plan_count,'skipped',skipped_count);
end $$;

revoke all on function public.mes2_bobina_import_members(),public.mes2_import_bobina_archive(jsonb,jsonb) from public,anon;
grant execute on function public.mes2_bobina_import_members(),public.mes2_import_bobina_archive(jsonb,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
