-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Wyłącznie emburn-mes2-test. Nie uruchamiać w produkcji.
begin;
do $$ begin if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Brak flagi izolacji'; end if; end $$;
create table mes2.bobina_shifts (id uuid primary key default gen_random_uuid(), employee_id uuid not null default auth.uid() references auth.users(id), day date not null, shift smallint not null check(shift between 1 and 3), machine text not null, hours numeric not null check(hours>0 and hours<=24), created_at timestamptz not null default now());
create table mes2.bobina_stock (id uuid primary key default gen_random_uuid(), paper text not null, capacity numeric not null check(capacity>0), quantity integer not null check(quantity>=0), created_by uuid not null default auth.uid() references auth.users(id), created_at timestamptz not null default now());
create table mes2.bobina_corrections (id uuid primary key default gen_random_uuid(), order_id uuid not null references mes2.bobina_orders(id), delta integer not null check(delta<>0), reason text not null check(length(trim(reason))>0), created_by uuid not null default auth.uid() references auth.users(id), created_at timestamptz not null default now());
create table mes2.access_audit (id bigint generated always as identity primary key, actor uuid not null, target uuid not null, old_role text, new_role text, old_active boolean, new_active boolean, created_at timestamptz not null default now());
alter table mes2.bobina_shifts enable row level security;
alter table mes2.bobina_stock enable row level security;
alter table mes2.bobina_corrections enable row level security;
alter table mes2.access_audit enable row level security;
grant select,insert on mes2.bobina_shifts,mes2.bobina_stock,mes2.bobina_corrections to authenticated;
create policy shifts_read on mes2.bobina_shifts for select to authenticated using (mes2.has_role(array['owner','admin']) or (employee_id=auth.uid() and mes2.has_role(array['operator'])));
create policy shifts_insert on mes2.bobina_shifts for insert to authenticated with check (employee_id=auth.uid() and mes2.has_role(array['operator','owner','admin']) and (mes2.has_role(array['owner','admin']) or ((day + case shift when 1 then interval '14 hours' when 2 then interval '22 hours' else interval '30 hours' end) at time zone 'Europe/Warsaw') + interval '24 hours' >= now()) and day<=current_date);
create policy stock_read on mes2.bobina_stock for select to authenticated using (mes2.has_role(array['owner','admin']));
create policy stock_insert on mes2.bobina_stock for insert to authenticated with check (created_by=auth.uid() and mes2.has_role(array['owner','admin']));
create policy corrections_read on mes2.bobina_corrections for select to authenticated using (mes2.has_role(array['owner','admin']));
create policy corrections_insert on mes2.bobina_corrections for insert to authenticated with check (created_by=auth.uid() and mes2.has_role(array['owner','admin']));
create view public.mes2_shifts with (security_invoker=true) as select * from mes2.bobina_shifts;
create view public.mes2_stock with (security_invoker=true) as select * from mes2.bobina_stock;
create view public.mes2_corrections with (security_invoker=true) as select * from mes2.bobina_corrections;
revoke all on public.mes2_shifts,public.mes2_stock,public.mes2_corrections from public,anon;
grant select,insert on public.mes2_shifts,public.mes2_stock,public.mes2_corrections to authenticated;
create function public.mes2_admin_members() returns table(user_id uuid,role text,active boolean) language plpgsql security definer set search_path=pg_catalog,mes2 as $$ begin if not mes2.has_role(array['admin']) then raise exception 'Brak uprawnień' using errcode='42501';end if;return query select m.user_id,m.role,m.active from mes2.members m;end $$;
create function public.mes2_admin_set_member(p_user uuid,p_role text,p_active boolean) returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare previous mes2.members%rowtype;
begin
 if not mes2.has_role(array['admin']) then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_role is null or p_role not in ('operator','owner','admin') or p_active is null then raise exception 'Nieprawidłowa rola';end if;
 perform pg_advisory_xact_lock(617268420);select * into previous from mes2.members where user_id=p_user for update;
 if not found then raise exception 'Nieznany członek';end if;
 if previous.role='admin' and previous.active and (p_role<>'admin' or not p_active) and (select count(*) from mes2.members where role='admin' and active)<=1 then raise exception 'Nie można usunąć ostatniego administratora';end if;
 update mes2.members set role=p_role,active=p_active where user_id=p_user;
 insert into mes2.access_audit(actor,target,old_role,new_role,old_active,new_active) values(auth.uid(),p_user,previous.role,p_role,previous.active,p_active);
end $$;
revoke all on function public.mes2_admin_members(),public.mes2_admin_set_member(uuid,text,boolean) from public,anon;
grant execute on function public.mes2_admin_members(),public.mes2_admin_set_member(uuid,text,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
