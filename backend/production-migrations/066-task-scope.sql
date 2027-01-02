-- Preserve the full document for authorized editors. Operators receive only their rows.
create or replace function mes2.task_snapshot(doc jsonb) returns jsonb
language plpgsql stable security invoker set search_path=pg_catalog,mes2 as $$
declare login text; alias_name text; can_view_all boolean; mine jsonb;
begin
  select lower(trim(u.email)), m.role in ('admin','owner') into login,can_view_all
    from mes2.members m join auth.users u on u.id=m.user_id where m.user_id=auth.uid() and m.active;
  if coalesce(login,'')='' then raise exception 'Brak aktywnego konta' using errcode='42501'; end if;
  alias_name:=case login
    when 'szubertxxx@gmail.com' then 'Adrian'
    when 'aneta@emburn.pl' then 'Aneta'
    when 'bozena@emburn.pl' then 'Bożena'
    when 'jolanta@emburn.pl' then 'Jolanta'
    when 'kamila@emburn.pl' then 'Kamila'
    when 'klaudia@emburn.pl' then 'Klaudia'
    when 'oliwia@emburn.pl' then 'Oliwia'
    when 'paulna@emburn.pl' then 'Paulina'
    when 'julia@emburn.pl' then 'Julia'
    when 'maja@emburn.pl' then 'Maja'
    when 'kasia@emburn.pl' then 'Kasia'
    when 'info@emburn.pl' then 'Dariusz'
    else null end;
  if not coalesce(can_view_all,false) then
    select coalesce(jsonb_agg(a order by pos),'[]'::jsonb) into mine
      from jsonb_array_elements(doc#>'{payload,assignments}') with ordinality as tasks(a,pos)
      where lower(trim(a->>'employee')) in (login,lower(alias_name),case when login='kasia@emburn.pl' then 'katarzyna' end);
    doc:=jsonb_set(doc,'{payload,assignments}',mine);
  end if;
  return doc || jsonb_build_object('task_alias',alias_name);
end $$;
revoke all on function mes2.task_snapshot(jsonb) from public,anon,authenticated;
create or replace function public.mes2_schedule_snapshot() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
begin
 if not mes2.has_permission('module.harmonogram.access') or not mes2.has_permission('harmonogram.plan.view') then
  raise exception 'Brak dostępu do planu produkcji' using errcode='42501';
 end if;
 return mes2.task_snapshot(coalesce((select jsonb_build_object('payload',s.payload,'updated_at',s.updated_at,
  'updated_by',coalesce((select u.email from auth.users u where u.id=s.updated_by),'—'))
  from mes2.schedule_state s where s.id=1),
  jsonb_build_object('payload',jsonb_build_object('format','emburn-mes-2-demo-harmonogram','version',1,'employees','[]'::jsonb,'assignments','[]'::jsonb,'workSaturday',false),'updated_at',null,'updated_by','—')));
end $$;
create or replace function public.mes2_office_snapshot() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
begin
 if not mes2.has_permission('module.dostawy.access') or not mes2.has_permission('dostawy.plan.view') then
  raise exception 'Brak dostępu do harmonogramu' using errcode='42501';end if;
 return mes2.task_snapshot(coalesce((select jsonb_build_object('payload',s.payload,'updated_at',s.updated_at,
  'updated_by',coalesce((select u.email from auth.users u where u.id=s.updated_by),'—'))
  from mes2.office_schedule_state s where id=1),
  jsonb_build_object('payload',jsonb_build_object('employees','[]'::jsonb,'assignments','[]'::jsonb,'workSaturday',false),'updated_at',null,'updated_by','—')));
end $$;
