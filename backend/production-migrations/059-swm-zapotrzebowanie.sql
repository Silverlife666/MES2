-- Wspólne dane Calc_SWM i Zapotrzebowania. Uruchom po migracji 058.
begin;
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: wymagany projekt firmowy i zatwierdzenie'; end if;
end $$;
insert into mes2.permission_catalog(permission_key,module_key,section,title,description,sort_order)
select 'module.'||k||'.access',k,'Moduły',n,'Dostęp do modułu '||n,ord
from (values ('calc-swm','Calc SWM',130),('zapotrzebowanie','Zapotrzebowanie',140)) m(k,n,ord)
on conflict(permission_key) do nothing;
insert into mes2.permission_catalog(permission_key,module_key,section,title,description,sort_order)
select k||'.'||p,k,'Widoki i operacje',t,t,ord+n
from (values ('calc-swm',1400),('zapotrzebowanie',1500)) m(k,ord)
cross join (values ('edit','Edycja danych',1),('delete','Usuwanie danych',2),('configure','Konfiguracja i import',3)) a(p,t,n)
on conflict(permission_key) do nothing;
insert into mes2.role_permissions(role,permission_key,allowed)
select r.role,c.permission_key,true from (values ('owner'),('admin')) r(role)
cross join mes2.permission_catalog c where c.module_key in ('calc-swm','zapotrzebowanie')
on conflict(role,permission_key) do nothing;
insert into mes2.role_permissions(role,permission_key,allowed)
select 'operator',permission_key,true from mes2.permission_catalog
where permission_key in ('module.calc-swm.access','module.zapotrzebowanie.access','calc-swm.edit','zapotrzebowanie.edit')
on conflict(role,permission_key) do nothing;
create table if not exists mes2.workspace_data(
 module text primary key check(module in ('calc-swm','zapotrzebowanie')),
 payload jsonb not null, version bigint not null default 1, updated_at timestamptz not null default now()
);
create table if not exists mes2.workspace_history(
 id bigint generated always as identity primary key, module text not null,
 version bigint not null, payload jsonb not null, actor uuid not null, created_at timestamptz not null default now()
);
alter table mes2.workspace_data enable row level security;
alter table mes2.workspace_history enable row level security;
revoke all on mes2.workspace_data,mes2.workspace_history from public,anon,authenticated;
create or replace function public.mes2_workspace_snapshot(p_module text) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
begin
 if p_module is null or p_module not in ('calc-swm','zapotrzebowanie') or auth.uid() is null
 or not mes2.has_permission('module.'||p_module||'.access') then
 raise exception 'Brak dostępu' using errcode='42501'; end if;
 return coalesce((select jsonb_build_object('data',payload,'version',version) from mes2.workspace_data where module=p_module),
 '{"data":null,"version":0}'::jsonb);
end $$;
create or replace function public.mes2_workspace_save(p_module text,p_data jsonb,p_version bigint,p_config boolean default false) returns jsonb
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare old jsonb; v bigint; k text; a jsonb; b jsonb;
begin
 if p_module is null or p_module not in ('calc-swm','zapotrzebowanie') or auth.uid() is null
 or not mes2.has_permission('module.'||p_module||'.access')
 or not mes2.has_permission(p_module||'.edit') then raise exception 'Brak prawa edycji' using errcode='42501'; end if;
 if p_config and not mes2.has_permission(p_module||'.configure') then raise exception 'Brak prawa konfiguracji' using errcode='42501'; end if;
 if jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>5000000 then raise exception 'Nieprawidłowe dane'; end if;
 foreach k in array array['records','stock','orders','archive'] loop
  if jsonb_typeof(p_data->k) is distinct from 'array' then raise exception 'Nieprawidłowa lista: %',k; end if;
  if exists(select 1 from jsonb_array_elements(p_data->k) x where jsonb_typeof(x) is distinct from 'object' or nullif(x->>'id','') is null)
   or (select count(*)<>count(distinct x->>'id') from jsonb_array_elements(p_data->k) x) then
   raise exception 'Nieprawidłowe identyfikatory: %',k;
  end if;
 end loop;
 foreach k in array array['relations','conversions'] loop
  if p_data ? k then
   if jsonb_typeof(p_data->k) is distinct from 'array' or exists
    (select 1 from jsonb_array_elements(p_data->k) x where nullif(x->>'id','') is null) then
    raise exception 'Nieprawidłowa lista: %',k; end if;
  end if;
 end loop;
 perform pg_advisory_xact_lock(hashtext(p_module)::bigint);
 select payload,version into old,v from mes2.workspace_data where module=p_module;
 v:=coalesce(v,0);
 if p_version is distinct from v then raise exception 'Dane zmieniły się w innej sesji. Odśwież i ponów zmianę.' using errcode='40001'; end if;
 -- Zmiana kalibracji lub słowników wymaga prawa konfiguracji również przy bezpośrednim wywołaniu.
 if (p_data->'calibrations' is distinct from old->'calibrations' or
     p_data->'dictionary' is distinct from old->'dictionary')
 and not mes2.has_permission(p_module||'.configure') then raise exception 'Brak prawa konfiguracji' using errcode='42501'; end if;
 foreach k in array array['records','stock','orders','archive','relations','conversions'] loop
  a:=old->k; b:=p_data->k;
  if a is not null and jsonb_typeof(a)='array' and jsonb_typeof(b)='array' then
   if exists(select 1 from jsonb_array_elements(a) x where not exists
    (select 1 from jsonb_array_elements(b) y where y->>'id'=x->>'id'))
    and not mes2.has_permission(p_module||'.delete') then raise exception 'Brak prawa usuwania' using errcode='42501'; end if;
  elsif a is not null and jsonb_typeof(a)='array' and jsonb_array_length(a)>0 and b is null
   and not mes2.has_permission(p_module||'.delete') then raise exception 'Brak prawa usuwania' using errcode='42501';
  end if;
 end loop;
 v:=v+1;
 insert into mes2.workspace_data(module,payload,version) values(p_module,p_data,v)
 on conflict(module) do update set payload=excluded.payload,version=excluded.version,updated_at=now();
 insert into mes2.workspace_history(module,version,payload,actor) values(p_module,v,p_data,auth.uid());
 return jsonb_build_object('data',p_data,'version',v);
end $$;
revoke all on function public.mes2_workspace_snapshot(text) from public,anon;
revoke all on function public.mes2_workspace_save(text,jsonb,bigint,boolean) from public,anon;
grant execute on function public.mes2_workspace_snapshot(text) to authenticated;
grant execute on function public.mes2_workspace_save(text,jsonb,bigint,boolean) to authenticated;
commit;
