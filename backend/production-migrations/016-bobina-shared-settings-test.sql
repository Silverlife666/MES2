-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Ustawienia i kolejka Bobiny współdzielone w odizolowanym środowisku testowym.
begin;
do $$ begin
  if current_setting('app.mes2_production_approved', true) is distinct from 'yes' then
    raise exception 'Odmowa: wymagane jawne oznaczenie odizolowanego środowiska testowego';
  end if;
end $$;

insert into mes2.permission_catalog(permission_key,module_key,section,title,description,sort_order) values
('bobina.config','bobina','Konfiguracja','Konfiguracja Bobiny','Zmiana współdzielonych ustawień maszyn i zmian.',216),
('bobina.plan.view','bobina','Plan produkcji','Podgląd planu','Podgląd wspólnej kolejki zleceń Bobiny.',207),
('bobina.plan.manage','bobina','Plan produkcji','Edycja planu','Zmiana wspólnej kolejki zleceń Bobiny.',208)
on conflict(permission_key) do update set module_key=excluded.module_key,section=excluded.section,title=excluded.title,description=excluded.description,sort_order=excluded.sort_order;

insert into mes2.role_permissions(role,permission_key,allowed) values
('owner','bobina.config',true),('owner','bobina.plan.view',true),('owner','bobina.plan.manage',true),
('operator','bobina.plan.view',true),
('admin','bobina.config',true),('admin','bobina.plan.view',true),('admin','bobina.plan.manage',true)
on conflict(role,permission_key) do update set allowed=excluded.allowed;

create table if not exists mes2.bobina_settings(
 id smallint primary key default 1 check(id=1),
 config jsonb not null default '{"machines":[],"shift":"1"}'::jsonb,
 plan jsonb not null default '{}'::jsonb,
 updated_at timestamptz not null default now(),
 updated_by uuid references auth.users(id)
);
insert into mes2.bobina_settings(id) values(1) on conflict(id) do nothing;
alter table mes2.bobina_settings enable row level security;
revoke all on mes2.bobina_settings from public,anon,authenticated;

create or replace function public.mes2_bobina_settings() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
declare settings mes2.bobina_settings%rowtype;
begin
 if not mes2.has_permission('module.bobina.access') then raise exception 'Brak dostępu do Bobiny' using errcode='42501';end if;
 select * into settings from mes2.bobina_settings where id=1;
 return jsonb_build_object(
  'config',case when mes2.has_permission('bobina.config') then settings.config else '{}'::jsonb end,
  'plan',case when mes2.has_permission('bobina.plan.view') then settings.plan else '{}'::jsonb end,
  'updated_at',settings.updated_at
 );
end $$;

create or replace function public.mes2_save_bobina_config(p_config jsonb) returns void
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
begin
 if not mes2.has_permission('bobina.config') then raise exception 'Brak uprawnienia do konfiguracji Bobiny' using errcode='42501';end if;
 if jsonb_typeof(p_config)<>'object' or octet_length(p_config::text)>32768 or jsonb_typeof(coalesce(p_config->'machines','[]'::jsonb))<>'array' then raise exception 'Nieprawidłowa konfiguracja Bobiny';end if;
 if jsonb_array_length(coalesce(p_config->'machines','[]'::jsonb))>100 or exists(select 1 from jsonb_array_elements(coalesce(p_config->'machines','[]'::jsonb)) x where jsonb_typeof(x)<>'string' or length(trim(x#>>'{}')) not between 1 and 100) then raise exception 'Nieprawidłowa lista maszyn';end if;
 if coalesce(p_config->>'shift','1') not in ('1','2','3') then raise exception 'Nieprawidłowy numer zmiany';end if;
 insert into mes2.bobina_settings(id,config,updated_at,updated_by) values(1,p_config,now(),auth.uid())
 on conflict(id) do update set config=excluded.config,updated_at=excluded.updated_at,updated_by=excluded.updated_by;
end $$;

create or replace function public.mes2_save_bobina_plan(p_plan jsonb) returns void
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
begin
 if not mes2.has_permission('bobina.plan.manage') then raise exception 'Brak uprawnienia do edycji planu Bobiny' using errcode='42501';end if;
 if jsonb_typeof(p_plan)<>'object' or octet_length(p_plan::text)>65536 or (select count(*) from jsonb_each(p_plan))>100 then raise exception 'Nieprawidłowa kolejka Bobiny';end if;
 if exists(select 1 from jsonb_each(p_plan) e where jsonb_typeof(e.value)<>'array' or jsonb_array_length(case when jsonb_typeof(e.value)='array' then e.value else '[]'::jsonb end)>1000 or exists(select 1 from jsonb_array_elements_text(case when jsonb_typeof(e.value)='array' then e.value else '[]'::jsonb end) as q(order_id) where not exists(select 1 from mes2.bobina_orders o where o.id::text=q.order_id and not o.closed)) or (select count(*) from jsonb_array_elements_text(case when jsonb_typeof(e.value)='array' then e.value else '[]'::jsonb end))<>(select count(distinct q.order_id) from jsonb_array_elements_text(case when jsonb_typeof(e.value)='array' then e.value else '[]'::jsonb end) as q(order_id))) then raise exception 'Kolejka zawiera nieprawidłowe, zamknięte lub powtórzone zlecenie';end if;
 insert into mes2.bobina_settings(id,plan,updated_at,updated_by) values(1,p_plan,now(),auth.uid())
 on conflict(id) do update set plan=excluded.plan,updated_at=excluded.updated_at,updated_by=excluded.updated_by;
end $$;

revoke all on function public.mes2_bobina_settings(),public.mes2_save_bobina_config(jsonb),public.mes2_save_bobina_plan(jsonb) from public,anon;
grant execute on function public.mes2_bobina_settings(),public.mes2_save_bobina_config(jsonb),public.mes2_save_bobina_plan(jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
