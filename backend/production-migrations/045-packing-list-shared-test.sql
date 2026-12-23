-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Packing List: dokumenty współdzielone i osobne szkice użytkowników.
begin;
do $$ begin
 if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe';end if;
end $$;
insert into mes2.permission_catalog(permission_key,module_key,section,title,description,sort_order) values
('packinglist.document.edit','packing-list','Packing List','Edycja dokumentu','Tworzenie i edycja własnego szkicu.',901),
('packinglist.archive.manage','packing-list','Packing List','Archiwum','Zapisywanie i usuwanie dokumentów archiwum.',902),
('packinglist.dictionary.manage','packing-list','Packing List','Słownik','Zarządzanie słownikiem produktów.',903),
('packinglist.settings.manage','packing-list','Packing List','Ustawienia','Zmiana profilu sprzedawcy i ustawień.',904),
('packinglist.export','packing-list','Packing List','Eksport','Pobieranie dokumentów i etykiet.',905)
on conflict(permission_key) do update set title=excluded.title,description=excluded.description;
insert into mes2.role_permissions(role,permission_key,allowed)
select r.role,p.permission_key,true from (values ('operator'),('owner'),('admin')) r(role)
cross join (values ('packinglist.document.edit'),('packinglist.archive.manage'),('packinglist.export')) p(permission_key)
on conflict(role,permission_key) do nothing;
insert into mes2.role_permissions(role,permission_key,allowed)
select r.role,p.permission_key,true from (values ('owner'),('admin')) r(role)
cross join (values ('packinglist.dictionary.manage'),('packinglist.settings.manage')) p(permission_key)
on conflict(role,permission_key) do nothing;
create table if not exists mes2.packing_list_shared(
 id smallint primary key check(id=1),payload jsonb not null,updated_at timestamptz not null,updated_by uuid references auth.users(id)
);
create table if not exists mes2.packing_list_drafts(
 user_id uuid primary key references auth.users(id),payload jsonb not null,updated_at timestamptz not null
);
alter table mes2.packing_list_shared enable row level security;
alter table mes2.packing_list_drafts enable row level security;
revoke all on mes2.packing_list_shared,mes2.packing_list_drafts from public,anon,authenticated;
create or replace function public.mes2_packing_list_snapshot() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
begin
 if auth.uid() is null or not mes2.has_permission('module.packing-list.access') then raise exception 'Brak dostępu do Packing List' using errcode='42501';end if;
 return jsonb_build_object(
 'shared',coalesce((select payload from mes2.packing_list_shared where id=1),'{"docs":[],"dict":[],"seller":null,"cap":0}'::jsonb),
 'shared_version',(select updated_at from mes2.packing_list_shared where id=1),
 'draft',(select payload from mes2.packing_list_drafts where user_id=auth.uid()),
 'draft_version',(select updated_at from mes2.packing_list_drafts where user_id=auth.uid()));
end $$;
create or replace function public.mes2_packing_list_save(p_draft jsonb,p_shared jsonb,p_draft_version timestamptz,p_shared_version timestamptz) returns jsonb
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare old_shared jsonb; sv timestamptz; dv timestamptz; uid uuid:=auth.uid();
begin
 if uid is null or not mes2.has_permission('module.packing-list.access') then raise exception 'Brak dostępu do Packing List' using errcode='42501';end if;
 perform pg_advisory_xact_lock(734052020);
 select payload,updated_at into old_shared,sv from mes2.packing_list_shared where id=1;
 select updated_at into dv from mes2.packing_list_drafts where user_id=uid;
 old_shared:=coalesce(old_shared,'{"docs":[],"dict":[],"seller":null,"cap":0}'::jsonb);
 if p_draft is not null then
  if not mes2.has_permission('packinglist.document.edit') then raise exception 'Brak prawa edycji dokumentu' using errcode='42501';end if;
  if jsonb_typeof(p_draft) is distinct from 'object' or jsonb_typeof(p_draft->'items') is distinct from 'array' or jsonb_typeof(p_draft->'pallets') is distinct from 'array' then raise exception 'Nieprawidłowy szkic' using errcode='22023';end if;
  if dv is distinct from p_draft_version then raise exception 'Szkic zmienił się w innej karcie. Pobierz kopię i odśwież dane.' using errcode='40001';end if;
  insert into mes2.packing_list_drafts values(uid,p_draft,clock_timestamp()) on conflict(user_id) do update set payload=excluded.payload,updated_at=excluded.updated_at;
 end if;
 if p_shared is not null then
  if jsonb_typeof(p_shared->'docs') is distinct from 'array' or jsonb_typeof(p_shared->'dict') is distinct from 'array' then raise exception 'Nieprawidłowe archiwum' using errcode='22023';end if;
  if sv is distinct from p_shared_version then raise exception 'Archiwum zmieniło się w innej karcie. Pobierz kopię i odśwież dane.' using errcode='40001';end if;
  if p_shared->'docs' is distinct from old_shared->'docs' and not mes2.has_permission('packinglist.archive.manage') then raise exception 'Brak prawa zarządzania archiwum' using errcode='42501';end if;
  if p_shared->'dict' is distinct from old_shared->'dict' and not mes2.has_permission('packinglist.dictionary.manage') then raise exception 'Brak prawa zarządzania słownikiem' using errcode='42501';end if;
  if (p_shared->'seller' is distinct from old_shared->'seller' or p_shared->'cap' is distinct from old_shared->'cap') and not mes2.has_permission('packinglist.settings.manage') then raise exception 'Brak prawa zmiany ustawień' using errcode='42501';end if;
  insert into mes2.packing_list_shared values(1,p_shared,clock_timestamp(),uid) on conflict(id) do update set payload=excluded.payload,updated_at=excluded.updated_at,updated_by=excluded.updated_by;
 end if;
 return public.mes2_packing_list_snapshot();
end $$;
revoke all on function public.mes2_packing_list_snapshot() from public,anon;
revoke all on function public.mes2_packing_list_save(jsonb,jsonb,timestamptz,timestamptz) from public,anon;
grant execute on function public.mes2_packing_list_snapshot() to authenticated;
grant execute on function public.mes2_packing_list_save(jsonb,jsonb,timestamptz,timestamptz) to authenticated;
commit;
