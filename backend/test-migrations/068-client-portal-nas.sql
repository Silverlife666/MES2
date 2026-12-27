-- TYLKO projekt testowy: tjzbworbytwxmrkbhoee / schemat mes2_test.
-- Łącznik NAS: ustawienia firm, tokeny urządzeń, statusy plików. Nie zmienia istniejących tabel ani polityk.
begin;
do $$ begin
 if current_setting('app.mes2_test_target',true) is distinct from 'tjzbworbytwxmrkbhoee'
 or current_setting('app.mes2_test_approved',true) is distinct from 'yes' then
  raise exception 'Odmowa: wymagany zatwierdzony projekt testowy';
 end if;
end $$;

create table mes2_test.portal_nas_settings(
 company_id uuid primary key references mes2_test.client_companies(id),
 folder text not null check(length(folder) between 1 and 300 and folder !~ '(^/|/$|//|\\|(^|/)\.\.?(/|$))'),
 client_to_nas boolean not null default false,
 nas_to_client boolean not null default false,
 updated_at timestamptz not null default now(),
 updated_by uuid not null references auth.users(id)
);
create table mes2_test.portal_nas_tokens(
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(trim(name)) between 1 and 100),
 token_hash text not null unique check(token_hash ~ '^[0-9a-f]{64}$'),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 created_by uuid not null references auth.users(id),
 last_seen_at timestamptz
);
create table mes2_test.portal_nas_files(
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references mes2_test.client_companies(id),
 direction text not null check(direction in ('to_nas','to_portal')),
 source_key text not null check(length(source_key) between 1 and 600),
 sha256 text not null default '',
 size_bytes bigint not null default 0 check(size_bytes>=0),
 status text not null check(status in ('Oczekuje','Przesyłanie','Zsynchronizowany','Błąd','Pominięty')),
 error text not null default '',
 next_attempt_at timestamptz,
 project_id uuid references mes2_test.portal_projects(id),
 document_id uuid references mes2_test.portal_documents(id) on delete set null,
 updated_at timestamptz not null default now(),
 unique(company_id,direction,source_key,sha256)
);
alter table mes2_test.portal_nas_settings enable row level security;
alter table mes2_test.portal_nas_tokens enable row level security;
alter table mes2_test.portal_nas_files enable row level security;
-- Brak polityk i uprawnień do tabel: dostęp wyłącznie przez funkcje poniżej.
revoke all on mes2_test.portal_nas_settings,mes2_test.portal_nas_tokens,mes2_test.portal_nas_files from public,anon,authenticated;

-- PANEL ADMINISTRATORA
create function public.mes2_test_nas_admin_snapshot() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2_test as $$
begin
 if auth.uid() is null or not mes2_test.is_portal_manager() then raise exception 'Brak dostępu' using errcode='42501'; end if;
 return jsonb_build_object(
  'settings',(select coalesce(jsonb_agg(to_jsonb(s)),'[]'::jsonb) from mes2_test.portal_nas_settings s),
  'tokens',(select coalesce(jsonb_agg(to_jsonb(t)-'token_hash' order by t.created_at desc),'[]'::jsonb) from mes2_test.portal_nas_tokens t),
  'files',(select coalesce(jsonb_agg(to_jsonb(f) order by f.updated_at desc),'[]'::jsonb) from (select * from mes2_test.portal_nas_files order by updated_at desc limit 200) f));
end $$;

create function public.mes2_test_nas_save_settings(p_company uuid,p_folder text,p_client_to_nas boolean,p_nas_to_client boolean) returns boolean
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
begin
 if auth.uid() is null or not mes2_test.is_portal_manager() then raise exception 'Brak dostępu' using errcode='42501'; end if;
 lock table mes2_test.portal_nas_settings in share row exclusive mode;
 -- Katalogi firm nie mogą się pokrywać ani zawierać w sobie.
 if exists(select 1 from mes2_test.portal_nas_settings s where s.company_id<>p_company
   and (starts_with(lower(s.folder)||'/',lower(p_folder)||'/') or starts_with(lower(p_folder)||'/',lower(s.folder)||'/'))) then
  raise exception 'Ten katalog pokrywa się z katalogiem innej firmy' using errcode='22023';
 end if;
 insert into mes2_test.portal_nas_settings(company_id,folder,client_to_nas,nas_to_client,updated_by)
 values(p_company,p_folder,coalesce(p_client_to_nas,false),coalesce(p_nas_to_client,false),auth.uid())
 on conflict(company_id) do update set folder=excluded.folder,client_to_nas=excluded.client_to_nas,
  nas_to_client=excluded.nas_to_client,updated_at=now(),updated_by=excluded.updated_by;
 return true;
end $$;

create function public.mes2_test_nas_create_token(p_name text,p_token_hash text) returns uuid
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
declare v_id uuid;
begin
 if auth.uid() is null or not mes2_test.is_portal_manager() then raise exception 'Brak dostępu' using errcode='42501'; end if;
 insert into mes2_test.portal_nas_tokens(name,token_hash,created_by) values(trim(p_name),p_token_hash,auth.uid()) returning id into v_id;
 return v_id;
end $$;

create function public.mes2_test_nas_revoke_token(p_id uuid) returns boolean
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
begin
 if auth.uid() is null or not mes2_test.is_portal_manager() then raise exception 'Brak dostępu' using errcode='42501'; end if;
 update mes2_test.portal_nas_tokens set active=false where id=p_id;
 return found;
end $$;

-- ŁĄCZNIK (wywołuje wyłącznie funkcja serwerowa z service_role)
create function public.mes2_test_nas_work(p_token_hash text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
begin
 update mes2_test.portal_nas_tokens set last_seen_at=now() where token_hash=p_token_hash and active;
 if not found then raise exception 'Nieprawidłowy token' using errcode='42501'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object(
   'company_id',s.company_id,'folder',s.folder,'client_to_nas',s.client_to_nas,'nas_to_client',s.nas_to_client,
   'projects',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'storage_path',p.storage_path) order by p.created_at),'[]'::jsonb)
     from mes2_test.portal_projects p where s.client_to_nas and p.company_id=s.company_id
     and not exists(select 1 from mes2_test.portal_nas_files f where f.project_id=p.id and f.direction='to_nas' and f.status in ('Zsynchronizowany','Pominięty'))),
   'sent',(select coalesce(jsonb_agg(jsonb_build_object('source_key',f.source_key,'sha256',f.sha256)),'[]'::jsonb)
     from mes2_test.portal_nas_files f where f.company_id=s.company_id and f.direction='to_portal' and f.status='Zsynchronizowany')
  )),'[]'::jsonb)
  from mes2_test.portal_nas_settings s join mes2_test.client_companies c on c.id=s.company_id and c.active
  where s.client_to_nas or s.nas_to_client);
end $$;

create function public.mes2_test_nas_report(p_token_hash text,p_company uuid,p_direction text,p_source_key text,p_sha256 text,p_size bigint,
 p_status text,p_error text default '',p_next_attempt timestamptz default null,p_project uuid default null) returns boolean
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
begin
 if not exists(select 1 from mes2_test.portal_nas_tokens where token_hash=p_token_hash and active) then raise exception 'Nieprawidłowy token' using errcode='42501'; end if;
 if not exists(select 1 from mes2_test.portal_nas_settings s join mes2_test.client_companies c on c.id=s.company_id and c.active
   where s.company_id=p_company and ((p_direction='to_nas' and s.client_to_nas) or (p_direction='to_portal' and s.nas_to_client))) then
  raise exception 'Ten kierunek synchronizacji jest wyłączony' using errcode='42501';
 end if;
 if p_project is not null and not exists(select 1 from mes2_test.portal_projects where id=p_project and company_id=p_company) then
  raise exception 'Projekt nie należy do firmy' using errcode='42501';
 end if;
 insert into mes2_test.portal_nas_files(company_id,direction,source_key,sha256,size_bytes,status,error,next_attempt_at,project_id)
 values(p_company,p_direction,p_source_key,coalesce(p_sha256,''),coalesce(p_size,0),p_status,left(coalesce(p_error,''),2000),p_next_attempt,p_project)
 on conflict(company_id,direction,source_key,sha256) do update set size_bytes=excluded.size_bytes,status=excluded.status,
  error=excluded.error,next_attempt_at=excluded.next_attempt_at,updated_at=now();
 return true;
end $$;

-- Plik z NAS zawsze trafia do portalu jako NIEOPUBLIKOWANY szkic.
create function public.mes2_test_nas_register_document(p_token_hash text,p_company uuid,p_source_key text,p_sha256 text,p_size bigint,p_title text,p_storage_path text) returns uuid
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
declare v_admin uuid; v_doc uuid;
begin
 select created_by into v_admin from mes2_test.portal_nas_tokens where token_hash=p_token_hash and active;
 if v_admin is null then raise exception 'Nieprawidłowy token' using errcode='42501'; end if;
 if not starts_with(coalesce(p_storage_path,''),'documents/nas/'||p_company::text||'/') or coalesce(p_sha256,'') !~ '^[0-9a-f]{64}$' then
  raise exception 'Nieprawidłowy dokument' using errcode='22023';
 end if;
 perform public.mes2_test_nas_report(p_token_hash,p_company,'to_portal',p_source_key,p_sha256,p_size,'Przesyłanie');
 select document_id into v_doc from mes2_test.portal_nas_files
  where company_id=p_company and direction='to_portal' and source_key=p_source_key and sha256=p_sha256 for update;
 if v_doc is null then
  insert into mes2_test.portal_documents(company_id,title,category,storage_path,published,created_by)
  values(p_company,left(trim(p_title),200),'Inne',p_storage_path,false,v_admin) returning id into v_doc;
 end if;
 update mes2_test.portal_nas_files set document_id=v_doc,status='Zsynchronizowany',updated_at=now()
  where company_id=p_company and direction='to_portal' and source_key=p_source_key and sha256=p_sha256;
 return v_doc;
end $$;

revoke all on function public.mes2_test_nas_admin_snapshot(),public.mes2_test_nas_save_settings(uuid,text,boolean,boolean),
 public.mes2_test_nas_create_token(text,text),public.mes2_test_nas_revoke_token(uuid),public.mes2_test_nas_work(text),
 public.mes2_test_nas_report(text,uuid,text,text,text,bigint,text,text,timestamptz,uuid),
 public.mes2_test_nas_register_document(text,uuid,text,text,bigint,text,text) from public,anon,authenticated;
grant execute on function public.mes2_test_nas_admin_snapshot(),public.mes2_test_nas_save_settings(uuid,text,boolean,boolean),
 public.mes2_test_nas_create_token(text,text),public.mes2_test_nas_revoke_token(uuid) to authenticated;
grant execute on function public.mes2_test_nas_work(text),
 public.mes2_test_nas_report(text,uuid,text,text,text,bigint,text,text,timestamptz,uuid),
 public.mes2_test_nas_register_document(text,uuid,text,text,bigint,text,text) to service_role;
commit;
