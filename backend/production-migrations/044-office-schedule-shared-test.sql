-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Harmonogram Biuro: wspólny zapis w odizolowanej bazie testowej.
begin;
do $$ begin
 if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe'; end if;
end $$;
create table if not exists mes2.office_schedule_state(
 id smallint primary key check(id=1),payload jsonb not null,updated_at timestamptz not null,updated_by uuid references auth.users(id)
);
alter table mes2.office_schedule_state enable row level security;
revoke all on mes2.office_schedule_state from public,anon,authenticated;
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
create or replace function public.mes2_office_save(p_payload jsonb,p_expected timestamptz) returns jsonb
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare old_payload jsonb; old_time timestamptz;
begin
 if not mes2.has_permission('module.dostawy.access') or not mes2.has_permission('dostawy.plan.view') then raise exception 'Brak dostępu do harmonogramu' using errcode='42501';end if;
 if jsonb_typeof(p_payload) is distinct from 'object' or jsonb_typeof(p_payload->'employees') is distinct from 'array' or jsonb_typeof(p_payload->'assignments') is distinct from 'array' then raise exception 'Nieprawidłowy format harmonogramu' using errcode='22023';end if;
 perform pg_advisory_xact_lock(734052019);
 select payload,updated_at into old_payload,old_time from mes2.office_schedule_state where id=1 for update;
 if old_time is distinct from p_expected then raise exception 'Harmonogram zmieniła inna osoba. Ponów zmianę po odświeżeniu.' using errcode='40001';end if;
 old_payload:=coalesce(old_payload,'{"employees":[],"assignments":[],"workSaturday":false}'::jsonb);
 if ((p_payload->'assignments') is distinct from (old_payload->'assignments') or coalesce(p_payload->'workSaturday','false'::jsonb) is distinct from coalesce(old_payload->'workSaturday','false'::jsonb)) and not mes2.has_permission('dostawy.plan.edit') then raise exception 'Brak prawa edycji harmonogramu' using errcode='42501';end if;
 if (p_payload->'employees') is distinct from (old_payload->'employees') and not mes2.has_permission('dostawy.people.manage') then raise exception 'Brak prawa zarządzania osobami' using errcode='42501';end if;
 if not mes2.has_permission('dostawy.plan.edit') and not mes2.has_permission('dostawy.people.manage') then raise exception 'Brak prawa zapisu' using errcode='42501';end if;
 insert into mes2.office_schedule_state(id,payload,updated_at,updated_by) values(1,
  jsonb_build_object('format','emburn-mes-2-office-schedule','version',1,'employees',p_payload->'employees','assignments',p_payload->'assignments','workSaturday',coalesce(p_payload->'workSaturday','false'::jsonb)),clock_timestamp(),auth.uid())
 on conflict(id) do update set payload=excluded.payload,updated_at=excluded.updated_at,updated_by=excluded.updated_by;
 return public.mes2_office_snapshot();
end $$;
revoke all on function public.mes2_office_snapshot() from public,anon;
revoke all on function public.mes2_office_save(jsonb,timestamptz) from public,anon;
grant execute on function public.mes2_office_snapshot() to authenticated;
grant execute on function public.mes2_office_save(jsonb,timestamptz) to authenticated;
commit;
