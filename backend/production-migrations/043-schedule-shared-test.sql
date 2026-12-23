-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Plan produkcji: zapis współdzielony z kontrolą wersji.
begin;
do $$ begin
 if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe'; end if;
end $$;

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

create or replace function public.mes2_save_schedule_checked(p_payload jsonb,p_expected timestamptz) returns jsonb
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare old_payload jsonb; old_time timestamptz; stamp timestamptz; clean jsonb;
begin
 if not mes2.has_permission('module.harmonogram.access') or not mes2.has_permission('harmonogram.plan.view') then
  raise exception 'Brak dostępu do planu produkcji' using errcode='42501';
 end if;
 if jsonb_typeof(p_payload) is distinct from 'object' or jsonb_typeof(p_payload->'employees') is distinct from 'array'
  or jsonb_typeof(p_payload->'assignments') is distinct from 'array' then
  raise exception 'Nieprawidłowy format planu' using errcode='22023';
 end if;
 perform pg_advisory_xact_lock(734052018);
 select payload,updated_at into old_payload,old_time from mes2.schedule_state where id=1 for update;
 if old_time is distinct from p_expected then raise exception 'Plan został zmieniony przez inną osobę. Odśwież dane i ponów zmianę.' using errcode='40001'; end if;
 old_payload:=coalesce(old_payload,'{"employees":[],"assignments":[],"workSaturday":false}'::jsonb);
 if (p_payload->'assignments' is distinct from old_payload->'assignments' or coalesce(p_payload->'workSaturday','false'::jsonb) is distinct from coalesce(old_payload->'workSaturday','false'::jsonb))
  and not mes2.has_permission('harmonogram.plan.edit') then raise exception 'Brak prawa edycji planu' using errcode='42501'; end if;
 if p_payload->'employees' is distinct from old_payload->'employees' and not mes2.has_permission('harmonogram.people.manage') then
  raise exception 'Brak prawa zarządzania pracownikami' using errcode='42501';
 end if;
 if not mes2.has_permission('harmonogram.plan.edit') and not mes2.has_permission('harmonogram.people.manage') then
  raise exception 'Brak prawa zapisu planu' using errcode='42501';
 end if;
 clean:=jsonb_build_object('format','emburn-mes-2-demo-harmonogram','version',1,'employees',p_payload->'employees',
  'assignments',p_payload->'assignments','workSaturday',coalesce(p_payload->'workSaturday','false'::jsonb));
 stamp:=clock_timestamp();
 insert into mes2.schedule_state(id,payload,updated_at,updated_by) values(1,clean,stamp,auth.uid())
 on conflict(id) do update set payload=excluded.payload,updated_at=excluded.updated_at,updated_by=excluded.updated_by;
 return public.mes2_schedule_snapshot();
end $$;
revoke all on function public.mes2_schedule_snapshot() from public,anon;
revoke all on function public.mes2_save_schedule_checked(jsonb,timestamptz) from public,anon;
grant execute on function public.mes2_schedule_snapshot() to authenticated;
grant execute on function public.mes2_save_schedule_checked(jsonb,timestamptz) to authenticated;
-- Wycofaj starszy zapis bez kontroli wersji.
revoke execute on function public.mes2_save_schedule(jsonb) from authenticated;
commit;
