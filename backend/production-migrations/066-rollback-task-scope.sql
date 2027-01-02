create or replace function public.mes2_schedule_snapshot() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
begin
 if not mes2.has_permission('module.harmonogram.access') or not mes2.has_permission('harmonogram.plan.view') then
  raise exception 'Brak dostępu do planu produkcji' using errcode='42501';
 end if;
 return coalesce((select jsonb_build_object('payload',s.payload,'updated_at',s.updated_at,
  'updated_by',coalesce((select u.email from auth.users u where u.id=s.updated_by),'—'))
  from mes2.schedule_state s where s.id=1),
  jsonb_build_object('payload',jsonb_build_object('format','emburn-mes-2-demo-harmonogram','version',1,'employees','[]'::jsonb,'assignments','[]'::jsonb,'workSaturday',false),'updated_at',null,'updated_by','—'));
end $$;
create or replace function public.mes2_office_snapshot() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
begin
 if not mes2.has_permission('module.dostawy.access') or not mes2.has_permission('dostawy.plan.view') then
  raise exception 'Brak dostępu do harmonogramu' using errcode='42501';end if;
 return coalesce((select jsonb_build_object('payload',s.payload,'updated_at',s.updated_at,
  'updated_by',coalesce((select u.email from auth.users u where u.id=s.updated_by),'—'))
  from mes2.office_schedule_state s where id=1),
  jsonb_build_object('payload',jsonb_build_object('employees','[]'::jsonb,'assignments','[]'::jsonb,'workSaturday',false),'updated_at',null,'updated_by','—'));
end $$;
drop function mes2.task_snapshot(jsonb);
