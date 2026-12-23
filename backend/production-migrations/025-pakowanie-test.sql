-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Wyłącznie odizolowany projekt testowy MES2.
begin;
do $$ begin
 if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe'; end if;
end $$;
create table if not exists mes2.packing_entries(
 id uuid primary key default gen_random_uuid(),order_id uuid not null references mes2.bobina_orders(id),
 employee_id uuid not null references auth.users(id),data jsonb not null,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create table if not exists mes2.packing_corrections(
 id uuid primary key default gen_random_uuid(),order_id uuid not null references mes2.bobina_orders(id),
 employee_id uuid not null references auth.users(id),data jsonb not null,created_at timestamptz not null default now());
create table if not exists mes2.packing_settings(id int primary key check(id=1),config jsonb not null default '{}');
create table if not exists mes2.packing_audit(id uuid primary key default gen_random_uuid(),actor uuid not null,action text not null,created_at timestamptz not null default now());
alter table mes2.packing_entries enable row level security;
alter table mes2.packing_corrections enable row level security;
alter table mes2.packing_settings enable row level security;
alter table mes2.packing_audit enable row level security;
revoke all on mes2.packing_entries,mes2.packing_corrections,mes2.packing_settings,mes2.packing_audit from public,anon,authenticated;
insert into mes2.packing_settings(id) values(1) on conflict do nothing;
create or replace function public.mes2_packing_snapshot() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
declare result jsonb; can_all boolean;
begin
 if not mes2.has_permission('module.pakowanie.access') then raise exception 'Brak dostępu do Pakowania' using errcode='42501';end if;
 can_all:=mes2.has_permission('pakowanie.entry.read_all');
 select jsonb_build_object(
 'orders',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'name',o.name,'target',o.target,'paper',o.paper,'closed',o.closed,'produced',coalesce((select sum(e.produced) from mes2.bobina_entries e where e.order_id=o.id),0)+coalesce((select sum(c.delta) from mes2.bobina_corrections c where c.order_id=o.id),0))) from mes2.bobina_orders o where o.deleted_at is null or exists(select 1 from mes2.packing_entries p where p.order_id=o.id)),'[]'::jsonb),
 'entries',coalesce((select jsonb_agg(p.data||jsonb_build_object('id',p.id,'orderId',p.order_id,'employeeId',p.employee_id) order by p.created_at,p.id) from mes2.packing_entries p where can_all or (mes2.has_permission('pakowanie.entry.read_own') and p.employee_id=auth.uid())),'[]'::jsonb),
 'balances',coalesce((select jsonb_object_agg(t.order_id,jsonb_build_object('packed',t.packed,'shortage',t.shortage)) from (select order_id,sum(packed) packed,sum(shortage) shortage from (select order_id,(data->>'packed')::bigint packed,(data->>'shortage')::bigint shortage from mes2.packing_entries union all select order_id,case when data->>'field'='packed' then (data->>'delta')::bigint else 0 end,case when data->>'field'='shortage' then (data->>'delta')::bigint else 0 end from mes2.packing_corrections) z group by order_id) t),'{}'::jsonb),
 'corrections',coalesce((select jsonb_agg(c.data||jsonb_build_object('id',c.id,'orderId',c.order_id) order by c.created_at,c.id) from mes2.packing_corrections c where mes2.has_permission('pakowanie.corrections.view')),'[]'::jsonb),
 'config',coalesce((select config from mes2.packing_settings where id=1 and (mes2.has_permission('pakowanie.config.view') or mes2.has_permission('pakowanie.config.manage') or mes2.has_permission('pakowanie.entry.add'))),'{}'::jsonb),
 'log',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'ts',extract(epoch from a.created_at)*1000,'role',a.actor,'action',a.action) order by a.created_at desc) from (select * from mes2.packing_audit order by created_at desc limit 1000) a where mes2.has_permission('pakowanie.log.view')),'[]'::jsonb)
 ) into result;return result;
end $$;
create or replace function public.mes2_packing_apply(p_changes jsonb) returns void
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare c jsonb; d jsonb; ident uuid; oid uuid; old mes2.packing_entries%rowtype; op text; produced_total bigint; used bigint; shortage bigint;
begin
 if not mes2.has_permission('module.pakowanie.access') or jsonb_typeof(p_changes)<>'array' or jsonb_array_length(p_changes)>200 then raise exception 'Nieprawidłowa operacja' using errcode='42501';end if;
 -- Wspólna blokada serializuje zmiany salda w Pakowaniu.
 perform pg_advisory_xact_lock(73462001);
 for c in select value from jsonb_array_elements(p_changes) loop
  op:=c->>'op';d:=c->'data';ident:=nullif(d->>'id','')::uuid;oid:=nullif(d->>'orderId','')::uuid;
  if op in ('entry.insert','entry.update') then
   if not mes2.has_permission(case when op='entry.insert' then 'pakowanie.entry.add' else 'pakowanie.entry.edit' end) then raise exception 'Brak uprawnienia do wpisu' using errcode='42501';end if;
   if ident is null or oid is null or not exists(select 1 from mes2.bobina_orders where id=oid and deleted_at is null) then raise exception 'Nieprawidłowe zlecenie';end if;
   if jsonb_typeof(d->'packed')<>'number' or jsonb_typeof(d->'shortage')<>'number' or jsonb_typeof(d->'cartonWaste')<>'number' or (d->>'packed')::numeric<0 or (d->>'shortage')::numeric<0 or (d->>'cartonWaste')::numeric<0 or (d->>'packed')::numeric<>trunc((d->>'packed')::numeric) or (d->>'shortage')::numeric<>trunc((d->>'shortage')::numeric) or (d->>'cartonWaste')::numeric<>trunc((d->>'cartonWaste')::numeric) or coalesce((d->>'hours')::numeric,0) not between 0 and 16 or coalesce((d->>'down')::numeric,0)<0 or coalesce((d->>'down')::numeric,0)>coalesce((d->>'hours')::numeric,0)*60 or coalesce((d->>'shift')::int,0) not between 1 and 3 then raise exception 'Nieprawidłowe ilości lub czas';end if;
   perform pg_advisory_xact_lock(hashtextextended(oid::text,73459));
   if op='entry.insert' then insert into mes2.packing_entries(id,order_id,employee_id,data) values(ident,oid,auth.uid(),d);
   else select * into old from mes2.packing_entries where id=ident for update;if not found or old.order_id<>oid then raise exception 'Nie znaleziono wpisu';end if;
    update mes2.packing_entries set data=d,updated_at=now() where id=ident;end if;
  elsif op='entry.delete' then
   if not mes2.has_permission('pakowanie.entry.delete') then raise exception 'Brak uprawnienia' using errcode='42501';end if;
   select * into old from mes2.packing_entries where id=ident for update;if not found or oid is null or old.order_id<>oid then raise exception 'Nie znaleziono wpisu';end if;
   perform pg_advisory_xact_lock(hashtextextended(oid::text,73459));delete from mes2.packing_entries where id=ident;
  elsif op='correction.insert' then
   if not mes2.has_permission('pakowanie.corrections.add') then raise exception 'Brak uprawnienia' using errcode='42501';end if;
   if oid is null or ident is null or d->>'field' not in ('packed','shortage') or coalesce((d->>'delta')::bigint,0)=0 or not exists(select 1 from mes2.bobina_orders where id=oid and deleted_at is null) or length(trim(coalesce(d->>'reason','')))=0 then raise exception 'Nieprawidłowa korekta';end if;
   perform pg_advisory_xact_lock(hashtextextended(oid::text,73459));
   insert into mes2.packing_corrections(id,order_id,employee_id,data) values(ident,oid,auth.uid(),d);
  elsif op='config.save' then
   if not mes2.has_permission('pakowanie.config.manage') or jsonb_typeof(d)<>'object' or octet_length(d::text)>32768 then raise exception 'Brak uprawnienia lub błędna konfiguracja' using errcode='42501';end if;
   update mes2.packing_settings set config=d where id=1;
  else raise exception 'Nieznana operacja';end if;
  insert into mes2.packing_audit(actor,action) values(auth.uid(),op);
 end loop;
 -- Sprawdź saldo po całej operacji, włącznie z korektami.
 for oid in select distinct (value->'data'->>'orderId')::uuid from jsonb_array_elements(p_changes) where value->'data'->>'orderId' is not null loop
  select coalesce((select sum(produced) from mes2.bobina_entries where order_id=oid),0)+coalesce((select sum(delta) from mes2.bobina_corrections where order_id=oid),0) into produced_total;
  select coalesce(sum((data->>'packed')::bigint),0),coalesce(sum((data->>'shortage')::bigint),0) into used,shortage from mes2.packing_entries where order_id=oid;
  used:=used+coalesce((select sum((data->>'delta')::bigint) from mes2.packing_corrections where order_id=oid and data->>'field'='packed'),0);
  shortage:=shortage+coalesce((select sum((data->>'delta')::bigint) from mes2.packing_corrections where order_id=oid and data->>'field'='shortage'),0);
  if used<0 or shortage<0 or used+shortage>produced_total then raise exception 'Przekroczono dostępny stan WIP 1 dla zlecenia';end if;
 end loop;
end $$;
revoke all on function public.mes2_packing_snapshot(),public.mes2_packing_apply(jsonb) from public,anon;
grant execute on function public.mes2_packing_snapshot(),public.mes2_packing_apply(jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
