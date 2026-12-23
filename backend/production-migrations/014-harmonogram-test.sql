-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Harmonogram 2.0 — tylko odizolowany projekt testowy tjzbworbytwxmrkbhoee.
begin;
do $$ begin
  if current_setting('app.mes2_production_approved', true) is distinct from 'yes' then
    raise exception 'Odmowa: wymagane jawne oznaczenie odizolowanego środowiska testowego';
  end if;
end $$;

insert into mes2.permission_catalog(permission_key,module_key,section,title,description,sort_order) values
('harmonogram.plan.view','harmonogram','Plan tygodniowy','Podgląd harmonogramu','Podgląd tygodniowego planu produkcji.',701),
('harmonogram.plan.edit','harmonogram','Plan tygodniowy','Edycja planu','Dodawanie, zmiana, przenoszenie i usuwanie przypisań.',702),
('harmonogram.people.manage','harmonogram','Plan tygodniowy','Pracownicy','Zarządzanie listą pracowników harmonogramu.',703),
('harmonogram.export.pdf','harmonogram','Plan tygodniowy','Eksport PDF','Generowanie PDF harmonogramu.',704)
on conflict(permission_key) do update set module_key=excluded.module_key,section=excluded.section,title=excluded.title,description=excluded.description,sort_order=excluded.sort_order;

insert into mes2.role_permissions(role,permission_key,allowed) values
('operator','module.harmonogram.access',true),('operator','harmonogram.plan.view',true),('operator','harmonogram.export.pdf',true),
('owner','module.harmonogram.access',true),('owner','harmonogram.plan.view',true),('owner','harmonogram.plan.edit',true),('owner','harmonogram.people.manage',true),('owner','harmonogram.export.pdf',true),
('admin','module.harmonogram.access',true),('admin','harmonogram.plan.view',true),('admin','harmonogram.plan.edit',true),('admin','harmonogram.people.manage',true),('admin','harmonogram.export.pdf',true)
on conflict(role,permission_key) do update set allowed=excluded.allowed;

create table if not exists mes2.schedule_state(
  id smallint primary key default 1 check(id=1),
  payload jsonb not null default '{"format":"emburn-mes-2-demo-harmonogram","version":1,"employees":[],"assignments":[]}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
alter table mes2.schedule_state enable row level security;
revoke all on mes2.schedule_state from public,anon,authenticated;
grant select on mes2.schedule_state to authenticated;
drop policy if exists schedule_state_read on mes2.schedule_state;
create policy schedule_state_read on mes2.schedule_state for select to authenticated using (mes2.has_permission('harmonogram.plan.view'));
create or replace view public.mes2_schedule_state with (security_invoker=true) as
  select id,payload,updated_at,updated_by from mes2.schedule_state;
grant select on public.mes2_schedule_state to authenticated;

create or replace function public.mes2_save_schedule(p_payload jsonb) returns void
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
begin
  if not mes2.has_permission('harmonogram.plan.edit') then raise exception 'Brak uprawnienia do edycji planu' using errcode='42501'; end if;
  if jsonb_typeof(p_payload)<>'object' or jsonb_typeof(p_payload->'employees')<>'array' or jsonb_typeof(p_payload->'assignments')<>'array' then
    raise exception 'Nieprawidłowy format harmonogramu' using errcode='22023';
  end if;
  insert into mes2.schedule_state(id,payload,updated_at,updated_by) values(1,p_payload,now(),auth.uid())
  on conflict(id) do update set payload=excluded.payload,updated_at=excluded.updated_at,updated_by=excluded.updated_by;
end;
$$;
revoke all on function public.mes2_save_schedule(jsonb) from public,anon;
grant execute on function public.mes2_save_schedule(jsonb) to authenticated;
commit;
