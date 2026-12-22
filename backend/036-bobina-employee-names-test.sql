-- Nazwy pracowników przy wpisach dostępnych w Bobinie.
begin;
do $$ begin
 if current_setting('app.mes2_isolated_test',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe'; end if;
end $$;
create or replace function public.mes2_test_bobina_settings() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2_test as $$
declare settings mes2_test.bobina_settings%rowtype;
begin
 if not mes2_test.has_permission('module.bobina.access') then raise exception 'Brak dostępu do Bobiny' using errcode='42501';end if;
 select * into settings from mes2_test.bobina_settings where id=1;
 return jsonb_build_object(
 'config',case when mes2_test.has_permission('bobina.config') then coalesce(settings.config,'{}'::jsonb)
 else jsonb_build_object('papers',coalesce(settings.config->'papers','[]'::jsonb),'defaultPaper',coalesce(settings.config->>'defaultPaper','')) end,
 'plan',case when mes2_test.has_permission('bobina.plan.view') then coalesce(settings.plan,'{}'::jsonb) else '{}'::jsonb end,
 'employeeNames',coalesce((select jsonb_object_agg(t.employee_id::text,t.name) from (
 select distinct e.employee_id,coalesce(nullif(trim(u.raw_user_meta_data->>'full_name'),''),nullif(trim(u.raw_user_meta_data->>'name'),''),nullif(u.email::text,''),'Konto usunięte') name
 from mes2_test.bobina_entries e left join auth.users u on u.id=e.employee_id
 where mes2_test.has_permission('bobina.entry.read_all') or (e.employee_id=auth.uid() and mes2_test.has_permission('bobina.entry.read_own'))
 ) t),'{}'::jsonb),
 'updated_at',settings.updated_at);
end $$;
revoke all on function public.mes2_test_bobina_settings() from public,anon;
grant execute on function public.mes2_test_bobina_settings() to authenticated;
commit;
