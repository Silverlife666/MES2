-- E-Order i Box Paleta: współdzielone projekty i historia zmian.
begin;
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Wymagany zatwierdzony projekt firmowy'; end if;
end $$;
insert into mes2.permission_catalog(permission_key,module_key,section,title,description,sort_order)
select 'module.'||k||'.access',k,'Moduły',n,'Dostęp do modułu '||n,ord
from (values ('e-order','E-Order',160),('box-paleta','Box Paleta',170)) m(k,n,ord)
on conflict(permission_key) do nothing;
insert into mes2.permission_catalog(permission_key,module_key,section,title,description,sort_order)
select k||'.edit',k,'Widoki i operacje','Edycja danych','Edycja danych',ord
from (values ('e-order',1601),('box-paleta',1701)) m(k,ord)
on conflict(permission_key) do nothing;
insert into mes2.role_permissions(role,permission_key,allowed)
select r.role,c.permission_key,true from (values ('owner'),('admin')) r(role)
cross join mes2.permission_catalog c where c.module_key in ('e-order','box-paleta')
on conflict(role,permission_key) do nothing;
create table if not exists mes2.tool_projects(
 module text primary key check(module in ('e-order','box-paleta')),
 payload jsonb, version bigint not null, updated_at timestamptz not null default now());
create table if not exists mes2.tool_project_history(
 module text not null, version bigint not null, payload jsonb, actor uuid not null,
 created_at timestamptz not null default now(), primary key(module,version));
alter table mes2.tool_projects enable row level security;
alter table mes2.tool_project_history enable row level security;
revoke all on mes2.tool_projects,mes2.tool_project_history from public,anon,authenticated;
create or replace function public.mes2_tool_snapshot(p_module text) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
begin
 if p_module is null or p_module not in ('e-order','box-paleta') or auth.uid() is null
 or not mes2.has_permission('module.'||p_module||'.access') then
 raise exception 'Brak dostępu' using errcode='42501'; end if;
 return coalesce((select jsonb_build_object('data',payload,'version',version)
 from mes2.tool_projects where module=p_module),'{"data":null,"version":0}'::jsonb);
end $$;
create or replace function public.mes2_tool_save(p_module text,p_data jsonb,p_version bigint) returns jsonb
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare v bigint;
begin
 if p_module is null or p_module not in ('e-order','box-paleta') or auth.uid() is null
 or not mes2.has_permission('module.'||p_module||'.access')
 or not mes2.has_permission(p_module||'.edit') then
 raise exception 'Brak prawa edycji' using errcode='42501'; end if;
 if p_data is not null and jsonb_typeof(p_data) is distinct from 'object' then
 raise exception 'Nieprawidłowe dane projektu' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtext('mes2-tool-'||p_module)::bigint);
 select version into v from mes2.tool_projects where module=p_module;
 v:=coalesce(v,0);
 if p_version is distinct from v then raise exception 'Dane zmieniono na innym urządzeniu. Pobierz kopię i odśwież.' using errcode='40001'; end if;
 v:=v+1;
 insert into mes2.tool_projects values(p_module,p_data,v,clock_timestamp())
 on conflict(module) do update set payload=excluded.payload,version=excluded.version,updated_at=excluded.updated_at;
 insert into mes2.tool_project_history(module,version,payload,actor) values(p_module,v,p_data,auth.uid());
 return jsonb_build_object('data',p_data,'version',v);
end $$;
revoke all on function public.mes2_tool_snapshot(text),public.mes2_tool_save(text,jsonb,bigint) from public,anon;
grant execute on function public.mes2_tool_snapshot(text),public.mes2_tool_save(text,jsonb,bigint) to authenticated;
commit;
