-- Wyłącznie dla odizolowanego projektu tjzbworbytwxmrkbhoee.
-- Globalne uprawnienia MES 2.0: katalog praw, domyślne wartości ról i nadpisania per użytkownik.
begin;
do $$ begin
  if current_setting('app.mes2_isolated_test', true) is distinct from 'yes' then
    raise exception 'Odmowa: wymagane jawne oznaczenie odizolowanego środowiska testowego';
  end if;
end $$;

create table mes2_test.permission_catalog (
  permission_key text primary key,
  module_key text not null,
  section text not null,
  title text not null,
  description text not null default '',
  sort_order integer not null default 0
);
create table mes2_test.role_permissions (
  role text not null check (role in ('operator','owner','admin')),
  permission_key text not null references mes2_test.permission_catalog(permission_key) on delete cascade,
  allowed boolean not null default true,
  primary key(role,permission_key)
);
create table mes2_test.member_permissions (
  user_id uuid not null references mes2_test.members(user_id) on delete cascade,
  permission_key text not null references mes2_test.permission_catalog(permission_key) on delete cascade,
  allowed boolean not null,
  updated_by uuid not null default auth.uid() references auth.users(id),
  updated_at timestamptz not null default now(),
  primary key(user_id,permission_key)
);
create table mes2_test.permission_audit (
  id bigint generated always as identity primary key,
  actor uuid not null references auth.users(id),
  target uuid not null references auth.users(id),
  permission_key text,
  action text not null check(action in ('set','reset','role_reset')),
  old_allowed boolean,
  new_allowed boolean,
  created_at timestamptz not null default now()
);
create table mes2_test.role_permission_audit (
  id bigint generated always as identity primary key,
  actor uuid not null references auth.users(id),
  role text not null check(role in ('operator','owner')),
  permission_key text not null references mes2_test.permission_catalog(permission_key),
  old_allowed boolean,
  new_allowed boolean not null,
  created_at timestamptz not null default now()
);
alter table mes2_test.permission_catalog enable row level security;
alter table mes2_test.role_permissions enable row level security;
alter table mes2_test.member_permissions enable row level security;
alter table mes2_test.permission_audit enable row level security;
alter table mes2_test.role_permission_audit enable row level security;
revoke all on mes2_test.permission_catalog,mes2_test.role_permissions,mes2_test.member_permissions,mes2_test.permission_audit from public,anon,authenticated;
revoke all on mes2_test.role_permission_audit from public,anon,authenticated;

insert into mes2_test.permission_catalog(permission_key,module_key,section,title,description,sort_order) values
('system.permissions.manage','system','Administracja','Zarządzanie użytkownikami i uprawnieniami','Dostęp do globalnych ustawień kont. Zawsze zarezerwowane dla Administratora.',1),
('module.bobina.access','bobina','Moduły','Bobina','Dostęp do modułu Bobina.',10),
('module.pakowanie.access','pakowanie','Moduły','Pakowanie','Dostęp do modułu Pakowanie.',20),
('module.klejenie.access','klejenie','Moduły','Klejenie','Dostęp do modułu Klejenie.',30),
('module.hala.access','hala','Moduły','Hala','Dostęp do podsumowania etapów produkcji.',40),
('module.karta.access','karta','Moduły','Karta pracy','Dostęp do kart i rozliczeń pracy.',50),
('module.atm.access','atm','Moduły','ATM · Cięcie stosów','Dostęp do modułu cięcia stosów.',60),
('module.harmonogram.access','harmonogram','Moduły','Plan produkcji','Dostęp do harmonogramu.',70),
('module.dostawy.access','dostawy','Moduły','Zadania i dostawy','Dostęp do zadań i dostaw.',80),
('module.packing-list.access','packing-list','Moduły','Packing List','Dostęp do Packing List.',90),
('module.zamowienia.access','zamowienia','Moduły','Zamówienia do drukarni','Dostęp do zamówień drukarni.',100),
('module.tds.access','tds','Moduły','TDS','Dostęp do kart technicznych.',110),
('module.ppwr.access','ppwr','Moduły','PPWR','Dostęp do dokumentacji PPWR.',120),
('bobina.entry.add','bobina','Widoki i operacje','Dodawanie wpisów produkcyjnych','Dodawanie wpisów Bobiny.',201),
('bobina.entry.read_own','bobina','Widoki i operacje','Podgląd własnych wpisów','Podgląd wpisów utworzonych przez siebie.',202),
('bobina.entry.read_all','bobina','Widoki i operacje','Podgląd wpisów wszystkich','Podgląd wpisów wszystkich pracowników.',203),
('bobina.entry.edit','bobina','Widoki i operacje','Edycja wpisów','Poprawianie zapisanych wpisów.',204),
('bobina.entry.delete','bobina','Widoki i operacje','Usuwanie wpisów','Usuwanie zapisanych wpisów.',205),
('bobina.order.manage','bobina','Widoki i operacje','Zlecenia','Dodawanie, edycja i zamykanie zleceń.',206),
('bobina.plan.view','bobina','Widoki i operacje','Podgląd planu','Podgląd kolejki i planu produkcji.',207),
('bobina.plan.manage','bobina','Widoki i operacje','Edycja planu','Ustalanie kolejności zleceń w planie.',208),
('bobina.summary.view','bobina','Widoki i operacje','Podsumowania i raporty','Podgląd podsumowań i raportów.',209),
('bobina.remnants','bobina','Widoki i operacje','Resztki bobin','Podgląd i obsługa otwartych bobin.',210),
('bobina.calc','bobina','Widoki i operacje','Kalkulator','Dostęp do kalkulatora kosztu.',211),
('bobina.stock','bobina','Widoki i operacje','Magazyn','Podgląd oraz obsługa magazynu.',212),
('bobina.correct','bobina','Widoki i operacje','Korekty','Dodawanie i obsługa korekt.',213),
('bobina.data','bobina','Widoki i operacje','Import / eksport danych','Kopie i przenoszenie danych.',214),
('bobina.log','bobina','Widoki i operacje','Log zdarzeń','Podgląd historii operacji.',215),
('bobina.config','bobina','Widoki i operacje','Konfiguracja Bobiny','Ustawienia modułu Bobina.',216),
('bobina.export','bobina','Operacje','Eksport raportów','Pobieranie raportów i eksportów.',217),
('bobina.override','bobina','Operacje','Zapis mimo ostrzeżeń','Zatwierdzanie wpisu mimo ostrzeżeń.',218),
('bobina.shift.add','bobina','Widoki i operacje','Rejestrowanie zmian','Zapisywanie czasu pracy dla zmiany.',219),
('bobina.shift.read_own','bobina','Widoki i operacje','Podgląd własnych zmian','Podgląd własnego czasu pracy.',220),
('bobina.shift.read_all','bobina','Widoki i operacje','Podgląd zmian wszystkich','Podgląd czasu wszystkich pracowników.',221),
('pakowanie.entry.add','pakowanie','Wpisy i kolejka','Dodawanie wpisów pakowania','Rejestrowanie spakowanych sztuk, braków rolek, odpadu i przestojów.',301),
('pakowanie.entry.read_own','pakowanie','Wpisy i kolejka','Podgląd własnych wpisów','Podgląd wpisów pakowania własnego pracownika.',302),
('pakowanie.entry.read_all','pakowanie','Wpisy i kolejka','Podgląd wpisów wszystkich','Podgląd wpisów pakowania całego zespołu.',303),
('pakowanie.entry.edit','pakowanie','Wpisy i kolejka','Edycja wpisów','Poprawianie zapisanych wpisów pakowania.',304),
('pakowanie.entry.delete','pakowanie','Wpisy i kolejka','Usuwanie wpisów','Usuwanie zapisanych wpisów pakowania.',305),
('pakowanie.queue.view','pakowanie','Wpisy i kolejka','Kolejka do pakowania','Podgląd zleceń i ilości oczekujących na pakowanie (WIP 1).',306),
('pakowanie.orders.view','pakowanie','Widoki i raporty','Postęp zleceń','Podgląd postępu produkcji, pakowania oraz sald WIP per zlecenie.',307),
('pakowanie.wip.view','pakowanie','Widoki i raporty','Bufory WIP','Podgląd buforów WIP 1 i WIP 2.',308),
('pakowanie.summary.view','pakowanie','Widoki i raporty','Podsumowanie','Podgląd podsumowań ilości, odpadów i wydajności.',309),
('pakowanie.reports.view','pakowanie','Widoki i raporty','Raporty','Podgląd raportów Pakowania.',310),
('pakowanie.reports.export','pakowanie','Widoki i raporty','Eksport raportów','Pobieranie PDF, XLSX, ODS, CSV i XML.',311),
('pakowanie.waste.view','pakowanie','Widoki i raporty','Odpad wg przyczyn','Podgląd zestawień odpadu według przyczyn.',312),
('pakowanie.corrections.view','pakowanie','Kontrola i ustawienia','Podgląd korekt','Podgląd historii korekt Pakowania.',313),
('pakowanie.corrections.add','pakowanie','Kontrola i ustawienia','Dodawanie korekt','Dodawanie korekt spakowanych sztuk i braków rolek.',314),
('pakowanie.config.view','pakowanie','Kontrola i ustawienia','Podgląd konfiguracji','Podgląd konfiguracji Pakowania.',315),
('pakowanie.config.manage','pakowanie','Kontrola i ustawienia','Zmiana konfiguracji','Zmiana pracowników, norm, przyczyn odpadu i ustawień raportu.',316),
('pakowanie.data.import_export','pakowanie','Kontrola i ustawienia','Import / eksport danych','Importowanie i pobieranie kopii danych Pakowania.',317),
('pakowanie.log.view','pakowanie','Kontrola i ustawienia','Dziennik zdarzeń','Podgląd historii operacji Pakowania.',318);

insert into mes2_test.role_permissions(role,permission_key,allowed)
select 'admin',permission_key,true from mes2_test.permission_catalog;
insert into mes2_test.role_permissions(role,permission_key,allowed) values
('owner','module.bobina.access',true),('owner','bobina.entry.add',true),('owner','bobina.entry.read_own',true),('owner','bobina.entry.read_all',true),('owner','bobina.entry.edit',true),('owner','bobina.entry.delete',true),('owner','bobina.order.manage',true),('owner','bobina.plan.view',true),('owner','bobina.plan.manage',true),('owner','bobina.summary.view',true),('owner','bobina.remnants',true),('owner','bobina.calc',true),('owner','bobina.stock',true),('owner','bobina.correct',true),('owner','bobina.export',true),('owner','bobina.override',true),('owner','bobina.shift.add',true),('owner','bobina.shift.read_own',true),('owner','bobina.shift.read_all',true),
('operator','module.bobina.access',true),('operator','bobina.entry.add',true),('operator','bobina.entry.read_own',true),('operator','bobina.plan.view',true),('operator','bobina.shift.add',true),('operator','bobina.shift.read_own',true);
insert into mes2_test.role_permissions(role,permission_key,allowed)
select 'owner',permission_key,true from mes2_test.permission_catalog where permission_key like 'module.%'
on conflict(role,permission_key) do update set allowed=excluded.allowed;
insert into mes2_test.role_permissions(role,permission_key,allowed)
select 'owner',permission_key,true from mes2_test.permission_catalog where module_key='pakowanie'
on conflict(role,permission_key) do nothing;
insert into mes2_test.role_permissions(role,permission_key,allowed) values
('operator','module.pakowanie.access',true),
('operator','pakowanie.entry.add',true),
('operator','pakowanie.entry.read_own',true),
('operator','pakowanie.queue.view',true)
on conflict(role,permission_key) do nothing;
insert into mes2_test.role_permissions(role,permission_key,allowed)
select 'admin',permission_key,true from mes2_test.permission_catalog where module_key='pakowanie'
on conflict(role,permission_key) do nothing;

create function mes2_test.has_permission(p_permission_key text) returns boolean
language sql stable security definer set search_path=pg_catalog,mes2_test
as $$
 select coalesce((
  select case
   when p_permission_key='system.permissions.manage' then m.role='admin'
   else coalesce(mp.allowed,rp.allowed,false)
  end
  from mes2_test.members m
  left join mes2_test.member_permissions mp on mp.user_id=m.user_id and mp.permission_key=p_permission_key
  left join mes2_test.role_permissions rp on rp.role=m.role and rp.permission_key=p_permission_key
  where m.user_id=auth.uid() and m.active
 ),false)
$$;
revoke all on function mes2_test.has_permission(text) from public,anon;
grant execute on function mes2_test.has_permission(text) to authenticated;

create function public.mes2_test_admin_permissions() returns jsonb
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
begin
 if not mes2_test.has_permission('system.permissions.manage') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 return jsonb_build_object(
  'catalog',(select coalesce(jsonb_agg(jsonb_build_object('key',c.permission_key,'module',c.module_key,'section',c.section,'title',c.title,'description',c.description,'sort',c.sort_order) order by c.sort_order),'[]'::jsonb) from mes2_test.permission_catalog c),
  'roles',(select coalesce(jsonb_agg(jsonb_build_object('role',r.role,'permissions',coalesce((select jsonb_object_agg(rp.permission_key,rp.allowed) from mes2_test.role_permissions rp where rp.role=r.role),'{}'::jsonb)) order by r.role),'[]'::jsonb) from (select distinct role from mes2_test.role_permissions) r),
  'users',(select coalesce(jsonb_agg(jsonb_build_object('user_id',m.user_id,'email',u.email,'role',m.role,'active',m.active,'overrides',coalesce((select jsonb_object_agg(mp.permission_key,mp.allowed) from mes2_test.member_permissions mp where mp.user_id=m.user_id),'{}'::jsonb)) order by m.role,u.email),'[]'::jsonb) from mes2_test.members m join auth.users u on u.id=m.user_id)
 );
end $$;
create function public.mes2_test_admin_set_permission(p_user uuid,p_permission_key text,p_allowed boolean) returns void
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
declare old_allowed boolean; permission_exists boolean;
begin
 if not mes2_test.has_permission('system.permissions.manage') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_user is null or p_permission_key is null or p_allowed is null or p_permission_key='system.permissions.manage' then raise exception 'Nieprawidłowe uprawnienie';end if;
 select exists(select 1 from mes2_test.permission_catalog where permission_key=p_permission_key) into permission_exists;
 if not permission_exists or not exists(select 1 from mes2_test.members where user_id=p_user) then raise exception 'Nieznany użytkownik lub zakres uprawnienia';end if;
 select allowed into old_allowed from mes2_test.member_permissions where user_id=p_user and permission_key=p_permission_key;
 insert into mes2_test.member_permissions(user_id,permission_key,allowed,updated_by,updated_at) values(p_user,p_permission_key,p_allowed,auth.uid(),now())
 on conflict(user_id,permission_key) do update set allowed=excluded.allowed,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
 insert into mes2_test.permission_audit(actor,target,permission_key,action,old_allowed,new_allowed) values(auth.uid(),p_user,p_permission_key,'set',old_allowed,p_allowed);
end $$;
create function public.mes2_test_admin_reset_permissions(p_user uuid) returns void
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
begin
 if not mes2_test.has_permission('system.permissions.manage') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_user is null or not exists(select 1 from mes2_test.members where user_id=p_user) then raise exception 'Nieznany użytkownik';end if;
 insert into mes2_test.permission_audit(actor,target,action,old_allowed,new_allowed) values(auth.uid(),p_user,'reset',true,false);
 delete from mes2_test.member_permissions where user_id=p_user;
end $$;

create function public.mes2_test_admin_set_role_permission(p_role text,p_permission_key text,p_allowed boolean) returns void
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
declare old_value boolean;
begin
 if not mes2_test.has_permission('system.permissions.manage') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_role not in ('operator','owner') or p_permission_key is null or p_allowed is null or p_permission_key='system.permissions.manage' then raise exception 'Nieprawidłowe ustawienie roli';end if;
 if not exists(select 1 from mes2_test.permission_catalog where permission_key=p_permission_key) then raise exception 'Nieznane uprawnienie';end if;
 select allowed into old_value from mes2_test.role_permissions where role=p_role and permission_key=p_permission_key;
 insert into mes2_test.role_permissions(role,permission_key,allowed) values(p_role,p_permission_key,p_allowed)
 on conflict(role,permission_key) do update set allowed=excluded.allowed;
 insert into mes2_test.role_permission_audit(actor,role,permission_key,old_allowed,new_allowed) values(auth.uid(),p_role,p_permission_key,old_value,p_allowed);
end $$;

create function public.mes2_test_my_permissions() returns text[]
language sql stable security definer set search_path=pg_catalog,mes2_test
as $$
 select coalesce(array_agg(c.permission_key order by c.sort_order),array[]::text[])
 from mes2_test.members m
 join mes2_test.permission_catalog c on true
 left join mes2_test.member_permissions mp on mp.user_id=m.user_id and mp.permission_key=c.permission_key
 left join mes2_test.role_permissions rp on rp.role=m.role and rp.permission_key=c.permission_key
 where m.user_id=auth.uid() and m.active
   and case when c.permission_key='system.permissions.manage' then m.role='admin' else coalesce(mp.allowed,rp.allowed,false) end
$$;

-- Zmiana roli przywraca domyślne wartości roli, tak jak w systemie 1.0.
create or replace function public.mes2_test_admin_set_member(p_user uuid,p_role text,p_active boolean) returns void
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
declare previous mes2_test.members%rowtype;
begin
 if not mes2_test.has_permission('system.permissions.manage') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_role is null or p_role not in ('operator','owner','admin') or p_active is null then raise exception 'Nieprawidłowa rola';end if;
 perform pg_advisory_xact_lock(617268420);select * into previous from mes2_test.members where user_id=p_user for update;
 if not found then raise exception 'Nieznany członek';end if;
 if previous.role='admin' and previous.active and (p_role<>'admin' or not p_active) and (select count(*) from mes2_test.members where role='admin' and active)<=1 then raise exception 'Nie można usunąć ostatniego administratora';end if;
 update mes2_test.members set role=p_role,active=p_active where user_id=p_user;
 if previous.role<>p_role then
   insert into mes2_test.permission_audit(actor,target,action,old_allowed,new_allowed) values(auth.uid(),p_user,'role_reset',true,false);
   delete from mes2_test.member_permissions where user_id=p_user;
 end if;
 insert into mes2_test.access_audit(actor,target,old_role,new_role,old_active,new_active) values(auth.uid(),p_user,previous.role,p_role,previous.active,p_active);
end $$;

-- Bootstrap nowego konta może wywołać wyłącznie funkcja Edge używająca service_role.
create function public.mes2_test_admin_register_invited_member(p_user uuid,p_role text,p_actor uuid) returns void
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Operacja dostępna wyłącznie dla funkcji serwerowej' using errcode='42501';end if;
 if p_user is null or p_actor is null or p_role not in ('operator','owner','admin') then raise exception 'Nieprawidłowe konto lub rola';end if;
 insert into mes2_test.members(user_id,role,active) values(p_user,p_role,true);
 insert into mes2_test.access_audit(actor,target,old_role,new_role,old_active,new_active) values(p_actor,p_user,null,p_role,null,true);
end $$;

revoke all on function public.mes2_test_admin_permissions(),public.mes2_test_admin_set_permission(uuid,text,boolean),public.mes2_test_admin_reset_permissions(uuid),public.mes2_test_admin_set_role_permission(text,text,boolean),public.mes2_test_my_permissions() from public,anon;
grant execute on function public.mes2_test_admin_permissions(),public.mes2_test_admin_set_permission(uuid,text,boolean),public.mes2_test_admin_reset_permissions(uuid),public.mes2_test_admin_set_role_permission(text,text,boolean),public.mes2_test_my_permissions() to authenticated;
revoke all on function public.mes2_test_admin_set_member(uuid,text,boolean) from public,anon;
grant execute on function public.mes2_test_admin_set_member(uuid,text,boolean) to authenticated;
revoke all on function public.mes2_test_admin_register_invited_member(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.mes2_test_admin_register_invited_member(uuid,text,uuid) to service_role;

-- Egzekwuj uprawnienia granularne po stronie serwera dla operacji Bobiny już przeniesionych do bazy testowej.
drop policy orders_view on mes2_test.bobina_orders;
create policy orders_view on mes2_test.bobina_orders for select to authenticated using (mes2_test.has_permission('module.bobina.access'));
drop policy orders_insert on mes2_test.bobina_orders;
create policy orders_insert on mes2_test.bobina_orders for insert to authenticated with check (created_by=auth.uid() and mes2_test.has_permission('bobina.order.manage'));
drop policy orders_update on mes2_test.bobina_orders;
create policy orders_update on mes2_test.bobina_orders for update to authenticated using (mes2_test.has_permission('bobina.order.manage')) with check (mes2_test.has_permission('bobina.order.manage'));
drop policy entries_view on mes2_test.bobina_entries;
create policy entries_view on mes2_test.bobina_entries for select to authenticated using (mes2_test.has_permission('bobina.entry.read_all') or (employee_id=auth.uid() and mes2_test.has_permission('bobina.entry.read_own')));
drop policy entries_insert on mes2_test.bobina_entries;
create policy entries_insert on mes2_test.bobina_entries for insert to authenticated with check (employee_id=auth.uid() and mes2_test.has_permission('bobina.entry.add'));
drop policy shifts_read on mes2_test.bobina_shifts;
create policy shifts_read on mes2_test.bobina_shifts for select to authenticated using (mes2_test.has_permission('bobina.shift.read_all') or (employee_id=auth.uid() and mes2_test.has_permission('bobina.shift.read_own')));
drop policy shifts_insert on mes2_test.bobina_shifts;
create policy shifts_insert on mes2_test.bobina_shifts for insert to authenticated with check (employee_id=auth.uid() and mes2_test.has_permission('bobina.shift.add') and day<=current_date);
drop policy stock_read on mes2_test.bobina_stock;
create policy stock_read on mes2_test.bobina_stock for select to authenticated using (mes2_test.has_permission('bobina.stock'));
drop policy stock_insert on mes2_test.bobina_stock;
create policy stock_insert on mes2_test.bobina_stock for insert to authenticated with check (created_by=auth.uid() and mes2_test.has_permission('bobina.stock'));
drop policy corrections_read on mes2_test.bobina_corrections;
create policy corrections_read on mes2_test.bobina_corrections for select to authenticated using (mes2_test.has_permission('bobina.correct'));
drop policy corrections_insert on mes2_test.bobina_corrections;
create policy corrections_insert on mes2_test.bobina_corrections for insert to authenticated with check (created_by=auth.uid() and mes2_test.has_permission('bobina.correct'));

create or replace function public.mes2_test_create_order(
 p_name text,p_target integer,p_paper text,p_capacity numeric,p_roll_length numeric,p_due date
) returns void language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
begin
 if not mes2_test.has_permission('bobina.order.manage') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_name is null or length(trim(p_name)) not between 1 and 100 or p_target is null or p_target<1 or p_capacity is null or p_capacity<0 or p_roll_length is null or p_roll_length<0 then raise exception 'Sprawdź nazwę, cel i dane bobiny';end if;
 perform pg_advisory_xact_lock(617268421);
 if exists(select 1 from mes2_test.bobina_orders where lower(name)=lower(trim(p_name))) then raise exception 'Zlecenie o tej nazwie już istnieje';end if;
 insert into mes2_test.bobina_orders(name,target,paper,capacity,roll_length,due,created_by) values(trim(p_name),p_target,coalesce(trim(p_paper),''),p_capacity,p_roll_length,p_due,auth.uid());
end $$;
create or replace function public.mes2_test_update_order(p_id uuid,p_name text,p_target integer,p_due date,p_closed boolean,p_reason text) returns void language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
declare previous mes2_test.bobina_orders%rowtype;
begin
 if not mes2_test.has_permission('bobina.order.manage') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_id is null or p_name is null or length(trim(p_name)) not between 1 and 100 or p_target is null or p_target<1 or p_closed is null or p_reason is null or length(trim(p_reason)) not between 1 and 500 then raise exception 'Sprawdź nazwę, ilość, status zlecenia i powód zmiany';end if;
 select * into previous from mes2_test.bobina_orders where id=p_id for update;if not found then raise exception 'Nie znaleziono zlecenia';end if;
 perform pg_advisory_xact_lock(617268421);
 if exists(select 1 from mes2_test.bobina_orders where id<>p_id and lower(name)=lower(trim(p_name))) then raise exception 'Zlecenie o tej nazwie już istnieje';end if;
 if p_closed and exists(select 1 from (select distinct on(e.bobbin) e.bobbin,e.done from mes2_test.bobina_entries e where e.order_id=p_id and e.bobbin<>'' order by e.bobbin,e.created_at desc,e.id desc) active_rolls where not active_rolls.done) then raise exception 'Najpierw zakończ otwarte bobiny tego zlecenia';end if;
 update mes2_test.bobina_orders set name=trim(p_name),target=p_target,due=p_due,closed=p_closed where id=p_id;
 insert into mes2_test.order_audit(actor,order_id,reason,before_data,after_data) values(auth.uid(),p_id,trim(p_reason),to_jsonb(previous),(select to_jsonb(o) from mes2_test.bobina_orders o where o.id=p_id));
end $$;
create or replace function public.mes2_test_update_entry(p_id uuid,p_produced integer,p_waste integer,p_done boolean,p_reason text)
returns void language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
declare old_row mes2_test.bobina_entries%rowtype; expected integer; already integer; unfinished integer; next_done boolean; next_waste integer; next_remaining numeric; before_data jsonb; remaining_total bigint;
begin
 if not mes2_test.has_permission('bobina.entry.edit') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_reason is null or length(trim(p_reason)) not between 1 and 500 or p_produced is null or p_produced<0 or p_waste is null or p_waste<0 or p_done is null then raise exception 'Nieprawidłowe dane korekty wpisu';end if;
 select * into old_row from mes2_test.bobina_entries where id=p_id for update;if not found then raise exception 'Nie znaleziono wpisu';end if;before_data:=to_jsonb(old_row);
 if old_row.capacity<=0 or old_row.roll_length<=0 then raise exception 'Wpis nie ma prawidłowych danych bobiny';end if;
 if exists(select 1 from mes2_test.bobina_entries e where e.order_id=old_row.order_id and e.bobbin=old_row.bobbin and (e.created_at,e.id)>(old_row.created_at,old_row.id)) then raise exception 'Można poprawiać tylko ostatni wpis danej bobiny';end if;
 perform pg_advisory_xact_lock(hashtextextended(old_row.order_id::text,73459));expected:=floor(old_row.capacity/old_row.roll_length);
 select coalesce(sum(e.produced),0)::integer into already from mes2_test.bobina_entries e where e.order_id=old_row.order_id and e.bobbin=old_row.bobbin and e.id<>old_row.id;
 if already+p_produced>expected then raise exception 'Produkcja przekracza pojemność bobiny';end if;
 unfinished:=greatest(expected-already-p_produced,0);next_done:=p_done or unfinished=0;
 if next_done then if p_waste>unfinished then raise exception 'Odpad przekracza pozostałą pojemność bobiny';end if;next_waste:=case when p_waste=0 then unfinished else p_waste end;next_remaining:=0;else next_waste:=0;next_remaining:=unfinished*old_row.roll_length;end if;
 select coalesce(sum(produced),0)-old_row.produced+p_produced+coalesce((select sum(delta) from mes2_test.bobina_corrections where order_id=old_row.order_id),0) into remaining_total from mes2_test.bobina_entries where order_id=old_row.order_id;
 if remaining_total<0 then raise exception 'Korekta spowodowałaby ujemny stan zlecenia';end if;
 update mes2_test.bobina_entries set produced=p_produced,waste=next_waste,done=next_done,remaining=next_remaining where id=p_id returning * into old_row;
 insert into mes2_test.entry_audit(actor,entry_id,action,reason,before_data,after_data) values(auth.uid(),p_id,'update',trim(p_reason),before_data,to_jsonb(old_row));
end $$;
create or replace function public.mes2_test_delete_entry(p_id uuid,p_reason text)
returns void language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
declare old_row mes2_test.bobina_entries%rowtype; remaining_total bigint;
begin
 if not mes2_test.has_permission('bobina.entry.delete') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_reason is null or length(trim(p_reason)) not between 1 and 500 then raise exception 'Podaj powód usunięcia wpisu';end if;
 select * into old_row from mes2_test.bobina_entries where id=p_id for update;if not found then raise exception 'Nie znaleziono wpisu';end if;
 if exists(select 1 from mes2_test.bobina_entries e where e.order_id=old_row.order_id and e.bobbin=old_row.bobbin and (e.created_at,e.id)>(old_row.created_at,old_row.id)) then raise exception 'Można usuwać tylko ostatni wpis danej bobiny';end if;
 perform pg_advisory_xact_lock(hashtextextended(old_row.order_id::text,73459));
 select coalesce(sum(produced),0)+coalesce((select sum(delta) from mes2_test.bobina_corrections where order_id=old_row.order_id),0) into remaining_total from mes2_test.bobina_entries where order_id=old_row.order_id and id<>p_id;
 if remaining_total<0 then raise exception 'Usunięcie spowodowałoby ujemny stan zlecenia';end if;
 insert into mes2_test.entry_audit(actor,entry_id,action,reason,before_data,after_data) values(auth.uid(),p_id,'delete',trim(p_reason),to_jsonb(old_row),null);delete from mes2_test.bobina_entries where id=p_id;
end $$;

-- Odczyt wszystkich praw do ekranu ustawień wymaga zalogowanego administratora.
grant usage on schema mes2_test to authenticated;

notify pgrst,'reload schema';
commit;
