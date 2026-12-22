-- Wspólne dane Klejenia, wyłącznie projekt testowy MES2.
begin;
do $$ begin
 if current_setting('app.mes2_isolated_test',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe'; end if;
end $$;
create table if not exists mes2_test.glue_entries (
 id uuid primary key, order_id uuid not null references mes2_test.bobina_orders(id),
 employee_id uuid not null references auth.users(id), data jsonb not null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists mes2_test.glue_corrections (
 id uuid primary key, order_id uuid not null references mes2_test.bobina_orders(id),
 employee_id uuid not null references auth.users(id), data jsonb not null, created_at timestamptz not null default now()
);
create table if not exists mes2_test.glue_settings (id int primary key check(id=1), config jsonb not null default '{}');
create table if not exists mes2_test.glue_audit (id uuid primary key default gen_random_uuid(), actor uuid not null, action text not null, created_at timestamptz not null default now());
alter table mes2_test.glue_entries enable row level security;
alter table mes2_test.glue_corrections enable row level security;
alter table mes2_test.glue_settings enable row level security;
alter table mes2_test.glue_audit enable row level security;
revoke all on mes2_test.glue_entries,mes2_test.glue_corrections,mes2_test.glue_settings,mes2_test.glue_audit from public,anon,authenticated;
insert into mes2_test.glue_settings(id) values(1) on conflict do nothing;
create or replace function public.mes2_test_glue_snapshot() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2_test as $$
declare upstream jsonb; result jsonb;
begin
 if not mes2_test.has_permission('module.klejenie.access') then raise exception 'Brak dostępu do Klejenia' using errcode='42501';end if;
 upstream:=public.mes2_test_glue_upstream();
 select jsonb_build_object(
 'plans',upstream->'plans',
 'orders',coalesce((select jsonb_agg(o || jsonb_build_object(
  'glued',coalesce((select sum((e.data->>'produced')::bigint) from mes2_test.glue_entries e where e.order_id=(o->>'id')::uuid and coalesce((e.data->>'wip')::boolean,true)),0)
   +coalesce((select sum((c.data->>'delta')::bigint) from mes2_test.glue_corrections c where c.order_id=(o->>'id')::uuid and c.data->>'field'='produced'),0),
  'wasteWrappers',coalesce((select sum((e.data->>'wasteWrappers')::bigint) from mes2_test.glue_entries e where e.order_id=(o->>'id')::uuid),0)+coalesce((select sum((c.data->>'delta')::bigint) from mes2_test.glue_corrections c where c.order_id=(o->>'id')::uuid and c.data->>'field'='wasteWrappers'),0),
  'wasteCartons',coalesce((select sum((e.data->>'wasteCartons')::bigint) from mes2_test.glue_entries e where e.order_id=(o->>'id')::uuid),0)+coalesce((select sum((c.data->>'delta')::bigint) from mes2_test.glue_corrections c where c.order_id=(o->>'id')::uuid and c.data->>'field'='wasteCartons'),0),
  'wasteFilters',coalesce((select sum((e.data->>'wasteFilters')::bigint) from mes2_test.glue_entries e where e.order_id=(o->>'id')::uuid),0)+coalesce((select sum((c.data->>'delta')::bigint) from mes2_test.glue_corrections c where c.order_id=(o->>'id')::uuid and c.data->>'field'='wasteFilters'),0),
  'wasteDisplay',coalesce((select sum((e.data->>'wasteDisplay')::bigint) from mes2_test.glue_entries e where e.order_id=(o->>'id')::uuid),0)+coalesce((select sum((c.data->>'delta')::bigint) from mes2_test.glue_corrections c where c.order_id=(o->>'id')::uuid and c.data->>'field'='wasteDisplay'),0)
 ) ) from jsonb_array_elements(upstream->'orders') o),'[]'::jsonb),
 'entries',coalesce((select jsonb_agg(e.data||jsonb_build_object('id',e.id,'orderId',e.order_id,'employeeId',e.employee_id) order by e.created_at,e.id) from mes2_test.glue_entries e where mes2_test.has_permission('klejenie.entry.read_all') or (mes2_test.has_permission('klejenie.entry.read_own') and e.employee_id=auth.uid())),'[]'::jsonb),
 'corrections',coalesce((select jsonb_agg(c.data||jsonb_build_object('id',c.id,'orderId',c.order_id) order by c.created_at,c.id) from mes2_test.glue_corrections c where mes2_test.has_permission('klejenie.corrections.view')),'[]'::jsonb),
 'config',coalesce((select config from mes2_test.glue_settings where id=1 and (mes2_test.has_permission('klejenie.config.view') or mes2_test.has_permission('klejenie.config.manage') or mes2_test.has_permission('klejenie.entry.add'))),'{}'::jsonb),
 'log',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'ts',extract(epoch from a.created_at)*1000,'role',a.actor,'action',a.action) order by a.created_at desc) from (select * from mes2_test.glue_audit order by created_at desc limit 1000) a where mes2_test.has_permission('klejenie.log.view')),'[]'::jsonb)
 ) into result;
 return result;
end $$;
create or replace function public.mes2_test_glue_apply(p_changes jsonb) returns void
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
declare change jsonb; d jsonb; op text; oid uuid; ident uuid; old mes2_test.glue_entries%rowtype;
 packed bigint; used bigint; shortage bigint; made bigint; f text; affected uuid[]:=array[]::uuid[];
begin
 if not mes2_test.has_permission('module.klejenie.access') then raise exception 'Brak dostępu' using errcode='42501';end if;
 if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes)>5000 then raise exception 'Nieprawidłowa lista zmian';end if;
 perform pg_advisory_xact_lock(73462001);
 -- Wspólna blokada z Pakowaniem chroni saldo.
 for oid in select distinct (value->'data'->>'orderId')::uuid from jsonb_array_elements(p_changes) where value->'data'->>'orderId' is not null order by 1 loop
  perform pg_advisory_xact_lock(hashtextextended(oid::text,73459)); affected:=array_append(affected,oid);
 end loop;
 for change in select value from jsonb_array_elements(p_changes) loop
  op:=change->>'op'; d:=change->'data'; oid:=(d->>'orderId')::uuid; ident:=(d->>'id')::uuid;
  if op in ('entry.insert','entry.update','entry.import') then
   if not mes2_test.has_permission(case op when 'entry.insert' then 'klejenie.entry.add' when 'entry.update' then 'klejenie.entry.edit' else 'klejenie.data.import_export' end) then raise exception 'Brak uprawnienia' using errcode='42501';end if;
   if oid is null or ident is null or not exists(select 1 from mes2_test.bobina_orders where id=oid and deleted_at is null) then raise exception 'Nieznane zlecenie';end if;
   if coalesce(d->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or (d->>'date')::date is null or coalesce((d->>'shift')::int,0) not between 1 and 3
    or coalesce((d->>'people')::int,0) not between 1 and 2 or jsonb_typeof(d->'employees') is distinct from 'array'
    or jsonb_array_length(d->'employees')<>(d->>'people')::int
    or coalesce((d->>'hours')::numeric,0) not between 0 and 16 or coalesce((d->>'down')::numeric,0)<0
    or coalesce((d->>'down')::numeric,0)>coalesce((d->>'hours')::numeric,0)*60 then raise exception 'Nieprawidłowa data, zmiana lub czas';end if;
   foreach f in array array['produced','wasteWrappers','wasteCartons','wasteFilters','wasteDisplay'] loop
    if coalesce((d->>f)::numeric,0)<0 or coalesce((d->>f)::numeric,0)<>trunc(coalesce((d->>f)::numeric,0)) then raise exception 'Nieprawidłowa ilość';end if;
   end loop;
   if op='entry.import' and exists(select 1 from mes2_test.glue_entries where id=ident) then continue;end if;
   if op='entry.update' then
    select * into old from mes2_test.glue_entries where id=ident for update;
    if not found or old.order_id<>oid then raise exception 'Nie znaleziono wpisu';end if;
    d:=d||jsonb_build_object('wip',coalesce((old.data->>'wip')::boolean,true));
    update mes2_test.glue_entries set data=d,updated_at=now() where id=ident;
   else
    if op='entry.insert' then d:=d||'{"wip":true}'::jsonb;end if;
    insert into mes2_test.glue_entries(id,order_id,employee_id,data) values(ident,oid,auth.uid(),d);
   end if;
  elsif op='entry.delete' then
   if not mes2_test.has_permission('klejenie.entry.delete') then raise exception 'Brak uprawnienia' using errcode='42501';end if;
   delete from mes2_test.glue_entries where id=ident and order_id=oid;
   if not found then raise exception 'Nie znaleziono wpisu';end if;
  elsif op in ('correction.insert','correction.import') then
   if not mes2_test.has_permission(case when op='correction.import' then 'klejenie.data.import_export' else 'klejenie.corrections.add' end) then raise exception 'Brak uprawnienia' using errcode='42501';end if;
   if oid is null or ident is null or not exists(select 1 from mes2_test.bobina_orders where id=oid and deleted_at is null)
    or coalesce(d->>'field','') not in ('produced','wasteWrappers','wasteCartons','wasteFilters','wasteDisplay')
    or coalesce((d->>'delta')::numeric,0)=0 or (d->>'delta')::numeric<>trunc((d->>'delta')::numeric)
    or length(trim(coalesce(d->>'reason','')))=0 then raise exception 'Nieprawidłowa korekta';end if;
   insert into mes2_test.glue_corrections(id,order_id,employee_id,data) values(ident,oid,auth.uid(),d) on conflict(id) do nothing;
  elsif op='config.save' then
   if not mes2_test.has_permission('klejenie.config.manage') and not mes2_test.has_permission('klejenie.data.import_export') then raise exception 'Brak uprawnienia' using errcode='42501';end if;
   if jsonb_typeof(d) is distinct from 'object' or octet_length(d::text)>32768 then raise exception 'Nieprawidłowa konfiguracja';end if;
   update mes2_test.glue_settings set config=d where id=1;
  else raise exception 'Nieznana operacja';end if;
  insert into mes2_test.glue_audit(actor,action) values(auth.uid(),op);
 end loop;
 foreach oid in array affected loop
  select coalesce((select sum((p.data->>'packed')::bigint) from mes2_test.packing_entries p where p.order_id=oid),0)
   +coalesce((select sum((c.data->>'delta')::bigint) from mes2_test.packing_corrections c where c.order_id=oid and c.data->>'field'='packed'),0) into packed;
  select coalesce((select sum((e.data->>'produced')::bigint) from mes2_test.glue_entries e where e.order_id=oid and coalesce((e.data->>'wip')::boolean,true)),0)
   +coalesce((select sum((c.data->>'delta')::bigint) from mes2_test.glue_corrections c where c.order_id=oid and c.data->>'field'='produced'),0) into used;
  if used<0 or used>packed then raise exception 'Przekroczono dostępne WIP 2';end if;
  foreach f in array array['wasteWrappers','wasteCartons','wasteFilters','wasteDisplay'] loop
   if coalesce((select sum((e.data->>f)::bigint) from mes2_test.glue_entries e where e.order_id=oid),0)
    +coalesce((select sum((c.data->>'delta')::bigint) from mes2_test.glue_corrections c where c.order_id=oid and c.data->>'field'=f),0)<0 then raise exception 'Ujemny stan odpadu';end if;
  end loop;
 end loop;
end $$;
create or replace function mes2_test.check_packing_glue_balance() returns trigger
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
declare oid uuid; packed bigint; used bigint;
begin
 for oid in select distinct x from unnest(array[
  case when TG_OP <> 'INSERT' then OLD.order_id end,
  case when TG_OP <> 'DELETE' then NEW.order_id end
 ]) x where x is not null loop
  select coalesce((select sum((p.data->>'packed')::bigint) from mes2_test.packing_entries p where p.order_id=oid),0)
   +coalesce((select sum((c.data->>'delta')::bigint) from mes2_test.packing_corrections c where c.order_id=oid and c.data->>'field'='packed'),0) into packed;
  select coalesce((select sum((e.data->>'produced')::bigint) from mes2_test.glue_entries e where e.order_id=oid and coalesce((e.data->>'wip')::boolean,true)),0)
   +coalesce((select sum((c.data->>'delta')::bigint) from mes2_test.glue_corrections c where c.order_id=oid and c.data->>'field'='produced'),0) into used;
  if used>packed then raise exception 'Pakowanie nie może być mniejsze niż wykonanie Klejenia';end if;
 end loop;
 return null;
end $$;
drop trigger if exists packing_glue_balance on mes2_test.packing_entries;
create constraint trigger packing_glue_balance after insert or update or delete on mes2_test.packing_entries
 deferrable initially deferred for each row execute function mes2_test.check_packing_glue_balance();
drop trigger if exists packing_glue_balance on mes2_test.packing_corrections;
create constraint trigger packing_glue_balance after insert or update or delete on mes2_test.packing_corrections
 deferrable initially deferred for each row execute function mes2_test.check_packing_glue_balance();
revoke all on function public.mes2_test_glue_snapshot(),public.mes2_test_glue_apply(jsonb) from public,anon;
grant execute on function public.mes2_test_glue_snapshot(),public.mes2_test_glue_apply(jsonb) to authenticated;
notify pgrst,'reload schema';
commit;

