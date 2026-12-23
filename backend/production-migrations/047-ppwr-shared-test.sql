-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- PPWR: współdzielony dokument, archiwum i zdjęcia w bazie testowej.
begin;
do $$ begin
 if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe';end if;
end $$;
insert into mes2.permission_catalog(permission_key,module_key,section,title,description,sort_order) values
 ('ppwr.document.edit','ppwr','PPWR','Edycja PPWR','Edycja dokumentu, archiwum i zdjęć PPWR.',1201)
on conflict(permission_key) do update set title=excluded.title,description=excluded.description;
insert into mes2.role_permissions(role,permission_key,allowed)
select role,'ppwr.document.edit',true from (values ('operator'),('owner'),('admin')) r(role)
on conflict(role,permission_key) do nothing;
create table if not exists mes2.ppwr_state(
 id smallint primary key check(id=1),payload jsonb not null,updated_at timestamptz not null,updated_by uuid references auth.users(id)
);
alter table mes2.ppwr_state enable row level security;
revoke all on mes2.ppwr_state from public,anon,authenticated;
create or replace function public.mes2_ppwr_snapshot() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
begin
 if auth.uid() is null or not mes2.has_permission('module.ppwr.access') then raise exception 'Brak dostępu do PPWR' using errcode='42501';end if;
 return coalesce((select jsonb_build_object('payload',payload,'updated_at',updated_at) from mes2.ppwr_state where id=1),jsonb_build_object('payload',null,'updated_at',null));
end $$;
create or replace function public.mes2_ppwr_save(p_payload jsonb,p_expected timestamptz) returns jsonb
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare stamp timestamptz;
begin
 if auth.uid() is null or not mes2.has_permission('module.ppwr.access') or not mes2.has_permission('ppwr.document.edit') then raise exception 'Brak prawa edycji PPWR' using errcode='42501';end if;
 if jsonb_typeof(p_payload) is distinct from 'object' or jsonb_typeof(p_payload->'archive') is distinct from 'array' or jsonb_typeof(p_payload->'components') is distinct from 'array' then raise exception 'Nieprawidłowy dokument PPWR' using errcode='22023';end if;
 perform pg_advisory_xact_lock(734052022);
 select updated_at into stamp from mes2.ppwr_state where id=1;
 if stamp is distinct from p_expected then raise exception 'PPWR zmieniono na innym urządzeniu. Pobierz kopię zmian i wczytaj bazę.' using errcode='40001';end if;
 insert into mes2.ppwr_state values(1,p_payload,clock_timestamp(),auth.uid())
 on conflict(id) do update set payload=excluded.payload,updated_at=excluded.updated_at,updated_by=excluded.updated_by;
 return public.mes2_ppwr_snapshot();
end $$;
revoke all on function public.mes2_ppwr_snapshot() from public,anon;
revoke all on function public.mes2_ppwr_save(jsonb,timestamptz) from public,anon;
grant execute on function public.mes2_ppwr_snapshot() to authenticated;
grant execute on function public.mes2_ppwr_save(jsonb,timestamptz) to authenticated;
commit;
