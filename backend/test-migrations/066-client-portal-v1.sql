-- Panel Klienta v1: konta, publikacja dokumentów i projekty klientów.
-- Ta kopia jest przeznaczona wyłącznie do projektu testowego.
begin;
do $$ begin
 if current_setting('app.mes2_test_target',true) is distinct from 'tjzbworbytwxmrkbhoee'
 or current_setting('app.mes2_test_approved',true) is distinct from 'yes' then
  raise exception 'Odmowa: wymagany zatwierdzony projekt testowy';
 end if;
end $$;

insert into mes2_test.permission_catalog(permission_key,module_key,section,title,description,sort_order) values
 ('module.client-portal.access','client-portal','Moduły','Panel Klienta','Dostęp do zarządzania portalem klientów',180),
 ('client-portal.manage','client-portal','Publikacja i konta','Zarządzanie portalem','Publikowanie dokumentów i obsługa kont klientów',1801)
on conflict(permission_key) do nothing;
insert into mes2_test.role_permissions(role,permission_key,allowed)
select r.role,c.permission_key,true from (values ('admin'),('owner')) r(role)
cross join mes2_test.permission_catalog c where c.module_key='client-portal'
on conflict(role,permission_key) do nothing;

create table if not exists mes2_test.client_companies(
 id uuid primary key default gen_random_uuid(),
 name text not null unique check(length(trim(name)) between 2 and 180),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 created_by uuid references auth.users(id)
);
create table if not exists mes2_test.portal_accounts(
 user_id uuid primary key references auth.users(id) on delete cascade,
 company_id uuid not null references mes2_test.client_companies(id),
 contact_name text not null default '',
 active boolean not null default true,
 created_at timestamptz not null default now(),
 created_by uuid references auth.users(id)
);
create table if not exists mes2_test.portal_documents(
 id uuid primary key default gen_random_uuid(),
 company_id uuid references mes2_test.client_companies(id),
 title text not null check(length(trim(title)) between 1 and 200),
 category text not null default 'Dokument',
 storage_path text not null unique,
 published boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 created_by uuid not null references auth.users(id)
);
create table if not exists mes2_test.portal_projects(
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references mes2_test.client_companies(id),
 user_id uuid not null references auth.users(id),
 title text not null check(length(trim(title)) between 1 and 200),
 notes text not null default '',
 storage_path text not null unique,
 status text not null default 'Nowy' check(status in ('Nowy','W trakcie','Wymaga uwag','Zatwierdzony')),
 admin_note text not null default '',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table mes2_test.client_companies enable row level security;
alter table mes2_test.portal_accounts enable row level security;
alter table mes2_test.portal_documents enable row level security;
alter table mes2_test.portal_projects enable row level security;
revoke all on mes2_test.client_companies,mes2_test.portal_accounts,mes2_test.portal_documents,mes2_test.portal_projects from public,anon,authenticated;
grant usage on schema mes2_test to authenticated;
grant select,insert,update on mes2_test.portal_documents to authenticated;
grant update on mes2_test.portal_projects to authenticated;

create or replace function mes2_test.is_portal_manager() returns boolean
language sql stable security definer set search_path=pg_catalog,mes2_test as $$
 select mes2_test.has_permission('module.client-portal.access') and mes2_test.has_permission('client-portal.manage')
$$;
create or replace function mes2_test.portal_company_for_user() returns uuid
language sql stable security definer set search_path=pg_catalog,mes2_test as $$
 select a.company_id from mes2_test.portal_accounts a join mes2_test.client_companies c on c.id=a.company_id and c.active
 where a.user_id=auth.uid() and a.active
$$;
create or replace function mes2_test.portal_can_read_object(p_name text) returns boolean
language sql stable security definer set search_path=pg_catalog,mes2_test as $$
 select auth.uid() is not null and (
  mes2_test.is_portal_manager()
  or exists(select 1 from mes2_test.portal_documents d where d.storage_path=p_name and d.published and (d.company_id is null or d.company_id=mes2_test.portal_company_for_user()))
  or (split_part(p_name,'/',1)='projects' and split_part(p_name,'/',2)=auth.uid()::text and mes2_test.portal_company_for_user() is not null)
  or (split_part(p_name,'/',1)='projects' and mes2_test.is_portal_manager())
 )
$$;
revoke all on function mes2_test.is_portal_manager(),mes2_test.portal_company_for_user(),mes2_test.portal_can_read_object(text) from public,anon;
grant execute on function mes2_test.is_portal_manager(),mes2_test.portal_company_for_user(),mes2_test.portal_can_read_object(text) to authenticated;

create policy client_portal_manager_documents on mes2_test.portal_documents for all to authenticated
 using(mes2_test.is_portal_manager()) with check(mes2_test.is_portal_manager());
create policy client_portal_manager_projects on mes2_test.portal_projects for select to authenticated using(mes2_test.is_portal_manager());
create policy client_portal_manager_update_projects on mes2_test.portal_projects for update to authenticated
 using(mes2_test.is_portal_manager()) with check(mes2_test.is_portal_manager());

create or replace function public.mes2_test_client_portal_admin_snapshot() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2_test,auth as $$
begin
 if auth.uid() is null or not mes2_test.is_portal_manager() then raise exception 'Brak dostępu' using errcode='42501'; end if;
 return jsonb_build_object(
  'companies',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'active',active) order by lower(name)),'[]'::jsonb) from mes2_test.client_companies),
  'accounts',(select coalesce(jsonb_agg(jsonb_build_object('user_id',a.user_id,'company_id',a.company_id,'company',c.name,'email',u.email,'contact_name',a.contact_name,'active',a.active) order by lower(u.email)),'[]'::jsonb) from mes2_test.portal_accounts a join mes2_test.client_companies c on c.id=a.company_id join auth.users u on u.id=a.user_id),
  'documents',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'company_id',company_id,'title',title,'category',category,'published',published,'created_at',created_at) order by created_at desc),'[]'::jsonb) from mes2_test.portal_documents),
  'projects',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'company',c.name,'email',u.email,'title',p.title,'notes',p.notes,'status',p.status,'admin_note',p.admin_note,'storage_path',p.storage_path,'created_at',p.created_at) order by p.created_at desc),'[]'::jsonb) from mes2_test.portal_projects p join mes2_test.client_companies c on c.id=p.company_id join auth.users u on u.id=p.user_id)
 );
end $$;

create or replace function public.mes2_test_client_portal_register_client(p_user uuid,p_company text,p_contact text default '') returns jsonb
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
declare v_company uuid;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Operacja wyłącznie serwerowa' using errcode='42501'; end if;
 if p_user is null or length(trim(coalesce(p_company,''))) not between 2 and 180 then raise exception 'Nieprawidłowe dane klienta' using errcode='22023'; end if;
 insert into mes2_test.client_companies(name) values(trim(p_company)) on conflict(name) do update set active=true returning id into v_company;
 insert into mes2_test.portal_accounts(user_id,company_id,contact_name,created_by) values(p_user,v_company,trim(coalesce(p_contact,'')),null)
 on conflict(user_id) do update set company_id=excluded.company_id,contact_name=excluded.contact_name,active=true;
 return jsonb_build_object('company_id',v_company,'user_id',p_user);
end $$;

create or replace function public.mes2_test_client_portal_documents() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2_test as $$
declare v_company uuid;
begin
 v_company:=mes2_test.portal_company_for_user();
 if auth.uid() is null or v_company is null then raise exception 'Konto nie ma aktywnego dostępu do portalu' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'title',d.title,'category',d.category,'created_at',d.created_at,'storage_path',d.storage_path) order by d.created_at desc)
  from mes2_test.portal_documents d where d.published and (d.company_id is null or d.company_id=v_company)),'[]'::jsonb);
end $$;
create or replace function public.mes2_test_client_portal_projects() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2_test as $$
declare v_company uuid;
begin
 v_company:=mes2_test.portal_company_for_user();
 if auth.uid() is null or v_company is null then raise exception 'Konto nie ma aktywnego dostępu do portalu' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'notes',p.notes,'status',p.status,'admin_note',p.admin_note,'created_at',p.created_at) order by p.created_at desc)
  from mes2_test.portal_projects p where p.company_id=v_company and p.user_id=auth.uid()),'[]'::jsonb);
end $$;
create or replace function public.mes2_test_client_portal_submit_project(p_title text,p_notes text,p_storage_path text) returns uuid
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
declare v_company uuid; v_id uuid;
begin
 v_company:=mes2_test.portal_company_for_user();
 if auth.uid() is null or v_company is null or length(trim(coalesce(p_title,''))) not between 1 and 200
 or split_part(coalesce(p_storage_path,''),'/',1)<>'projects' or split_part(p_storage_path,'/',2)<>auth.uid()::text then
  raise exception 'Nieprawidłowe zgłoszenie projektu' using errcode='42501';
 end if;
 insert into mes2_test.portal_projects(company_id,user_id,title,notes,storage_path) values(v_company,auth.uid(),trim(p_title),left(coalesce(p_notes,''),4000),p_storage_path) returning id into v_id;
 return v_id;
end $$;
create or replace function public.mes2_test_client_portal_set_project_status(p_id uuid,p_status text,p_note text default '') returns boolean
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
begin
 if auth.uid() is null or not mes2_test.is_portal_manager() or p_status not in ('Nowy','W trakcie','Wymaga uwag','Zatwierdzony') then raise exception 'Brak dostępu lub nieprawidłowy status' using errcode='42501'; end if;
 update mes2_test.portal_projects set status=p_status,admin_note=left(coalesce(p_note,''),4000),updated_at=now() where id=p_id;
 return found;
end $$;
create or replace function public.mes2_test_client_portal_set_document(p_id uuid,p_published boolean) returns boolean
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
begin
 if auth.uid() is null or not mes2_test.is_portal_manager() then raise exception 'Brak dostępu' using errcode='42501'; end if;
 update mes2_test.portal_documents set published=coalesce(p_published,false),updated_at=now() where id=p_id;
 return found;
end $$;
create or replace function public.mes2_test_client_portal_add_document(p_company uuid,p_title text,p_category text,p_storage_path text) returns uuid
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
declare v_id uuid;
begin
 if auth.uid() is null or not mes2_test.is_portal_manager() or length(trim(coalesce(p_title,''))) not between 1 and 200
 or split_part(coalesce(p_storage_path,''),'/',1)<>'documents' then raise exception 'Brak dostępu lub nieprawidłowy dokument' using errcode='42501'; end if;
 if p_company is not null and not exists(select 1 from mes2_test.client_companies where id=p_company and active) then raise exception 'Nieznana lub nieaktywna firma' using errcode='22023'; end if;
 insert into mes2_test.portal_documents(company_id,title,category,storage_path,created_by)
 values(p_company,trim(p_title),left(trim(coalesce(p_category,'Dokument')),80),p_storage_path,auth.uid()) returning id into v_id;
 return v_id;
end $$;

revoke all on function public.mes2_test_client_portal_admin_snapshot(),public.mes2_test_client_portal_register_client(uuid,text,text),public.mes2_test_client_portal_documents(),public.mes2_test_client_portal_projects(),public.mes2_test_client_portal_submit_project(text,text,text),public.mes2_test_client_portal_set_project_status(uuid,text,text),public.mes2_test_client_portal_set_document(uuid,boolean),public.mes2_test_client_portal_add_document(uuid,text,text,text) from public,anon;
grant execute on function public.mes2_test_client_portal_admin_snapshot(),public.mes2_test_client_portal_documents(),public.mes2_test_client_portal_projects(),public.mes2_test_client_portal_submit_project(text,text,text),public.mes2_test_client_portal_set_project_status(uuid,text,text),public.mes2_test_client_portal_set_document(uuid,boolean),public.mes2_test_client_portal_add_document(uuid,text,text,text) to authenticated;
grant execute on function public.mes2_test_client_portal_register_client(uuid,text,text) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('portal-private','portal-private',false,52428800,array['application/pdf','image/png','image/jpeg','image/webp','application/zip','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/octet-stream'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create policy portal_private_read on storage.objects for select to authenticated using(
 bucket_id='portal-private' and mes2_test.portal_can_read_object(name));
create policy portal_private_insert on storage.objects for insert to authenticated with check(
 bucket_id='portal-private' and ((mes2_test.is_portal_manager() and split_part(name,'/',1)='documents') or (split_part(name,'/',1)='projects' and split_part(name,'/',2)=auth.uid()::text and exists(select 1 from mes2_test.portal_accounts a where a.user_id=auth.uid() and a.active)))
);
create policy portal_private_update on storage.objects for update to authenticated using(bucket_id='portal-private' and mes2_test.is_portal_manager()) with check(bucket_id='portal-private' and mes2_test.is_portal_manager());
create policy portal_private_delete on storage.objects for delete to authenticated using(bucket_id='portal-private' and mes2_test.is_portal_manager());
commit;
