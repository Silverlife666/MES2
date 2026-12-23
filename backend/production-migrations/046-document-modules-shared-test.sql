-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Wspólny magazyn dokumentów Zamówienia i TDS w projekcie testowym.
begin;
do $$ begin
 if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe';end if;
end $$;
insert into mes2.permission_catalog(permission_key,module_key,section,title,description,sort_order)
select m.k||'.'||p.k,m.k,m.label,p.title,p.title, m.base+p.n
from (values ('zamowienia','Zamówienia do drukarni',1000),('tds','TDS',1100)) m(k,label,base)
cross join (values ('document.edit','Edycja własnego szkicu',1),('archive.manage','Zarządzanie archiwum',2),('dictionary.manage','Zarządzanie słownikiem',3)) p(k,title,n)
on conflict(permission_key) do update set title=excluded.title,description=excluded.description;
insert into mes2.role_permissions(role,permission_key,allowed)
select r.role,m.k||'.'||p.k,true from (values ('operator'),('owner'),('admin')) r(role)
cross join (values ('zamowienia'),('tds')) m(k)
cross join (values ('document.edit'),('archive.manage')) p(k)
on conflict(role,permission_key) do nothing;
insert into mes2.role_permissions(role,permission_key,allowed)
select r.role,m.k||'.dictionary.manage',true from (values ('owner'),('admin')) r(role)
cross join (values ('zamowienia'),('tds')) m(k)
on conflict(role,permission_key) do nothing;
create table if not exists mes2.document_module_shared(
 module text primary key check(module in ('zamowienia','tds')),payload jsonb not null,updated_at timestamptz not null
);
create table if not exists mes2.document_module_drafts(
 module text not null check(module in ('zamowienia','tds')),user_id uuid not null references auth.users(id),
 payload jsonb not null,updated_at timestamptz not null,primary key(module,user_id)
);
alter table mes2.document_module_shared enable row level security;
alter table mes2.document_module_drafts enable row level security;
revoke all on mes2.document_module_shared,mes2.document_module_drafts from public,anon,authenticated;
create or replace function public.mes2_document_snapshot(p_module text) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
begin
 if p_module is null or p_module not in ('zamowienia','tds') or auth.uid() is null or not mes2.has_permission('module.'||p_module||'.access') then
  raise exception 'Brak dostępu do dokumentów' using errcode='42501';end if;
 return jsonb_build_object(
 'shared',coalesce((select payload from mes2.document_module_shared where module=p_module),'{"docs":[],"dict":{}}'::jsonb),
 'shared_version',(select updated_at from mes2.document_module_shared where module=p_module),
 'draft',(select payload from mes2.document_module_drafts where module=p_module and user_id=auth.uid()),
 'draft_version',(select updated_at from mes2.document_module_drafts where module=p_module and user_id=auth.uid()));
end $$;
create or replace function public.mes2_document_save(p_module text,p_draft jsonb,p_shared jsonb,p_draft_version timestamptz,p_shared_version timestamptz) returns jsonb
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare old_shared jsonb; sv timestamptz; dv timestamptz; uid uuid:=auth.uid();
begin
 if p_module is null or p_module not in ('zamowienia','tds') or uid is null or not mes2.has_permission('module.'||p_module||'.access') then raise exception 'Brak dostępu do dokumentów' using errcode='42501';end if;
 perform pg_advisory_xact_lock(734052021);
 select payload,updated_at into old_shared,sv from mes2.document_module_shared where module=p_module;
 select updated_at into dv from mes2.document_module_drafts where module=p_module and user_id=uid;
 old_shared:=coalesce(old_shared,'{"docs":[],"dict":{}}'::jsonb);
 if p_draft is not null then
  if not mes2.has_permission(p_module||'.document.edit') then raise exception 'Brak prawa edycji szkicu' using errcode='42501';end if;
  if jsonb_typeof(p_draft) is distinct from 'object' then raise exception 'Nieprawidłowy szkic' using errcode='22023';end if;
  if dv is distinct from p_draft_version then raise exception 'Szkic zmienił się w innej karcie. Pobierz kopię i odśwież dane.' using errcode='40001';end if;
  insert into mes2.document_module_drafts values(p_module,uid,p_draft,clock_timestamp()) on conflict(module,user_id) do update set payload=excluded.payload,updated_at=excluded.updated_at;
 end if;
 if p_shared is not null then
  if jsonb_typeof(p_shared->'docs') is distinct from 'array' or jsonb_typeof(p_shared->'dict') is distinct from 'object' then raise exception 'Nieprawidłowe archiwum' using errcode='22023';end if;
  if sv is distinct from p_shared_version then raise exception 'Archiwum zmieniło się w innej karcie. Pobierz kopię i odśwież dane.' using errcode='40001';end if;
  if p_shared->'docs' is distinct from old_shared->'docs' and not mes2.has_permission(p_module||'.archive.manage') then raise exception 'Brak prawa zarządzania archiwum' using errcode='42501';end if;
  if p_shared->'dict' is distinct from old_shared->'dict' and not mes2.has_permission(p_module||'.dictionary.manage') then raise exception 'Brak prawa zarządzania słownikiem' using errcode='42501';end if;
  insert into mes2.document_module_shared values(p_module,p_shared,clock_timestamp()) on conflict(module) do update set payload=excluded.payload,updated_at=excluded.updated_at;
 end if;
 return public.mes2_document_snapshot(p_module);
end $$;
revoke all on function public.mes2_document_snapshot(text) from public,anon;
revoke all on function public.mes2_document_save(text,jsonb,jsonb,timestamptz,timestamptz) from public,anon;
grant execute on function public.mes2_document_snapshot(text) to authenticated;
grant execute on function public.mes2_document_save(text,jsonb,jsonb,timestamptz,timestamptz) to authenticated;
commit;
