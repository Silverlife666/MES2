-- WYŁĄCZNIE ODIZOLOWANY PROJEKT TESTOWY SUPABASE. Nie uruchamiać w produkcji.
-- W sesji testowej najpierw: SET app.mes2_isolated_test = 'yes';
begin;
do $$ begin
  if current_setting('app.mes2_isolated_test', true) is distinct from 'yes' then
    raise exception 'Odmowa: wymagane jawne oznaczenie odizolowanego środowiska testowego';
  end if;
end $$;
create schema mes2_test;
revoke all on schema mes2_test from public, anon, authenticated;
grant usage on schema mes2_test to authenticated;
create table mes2_test.members (
 user_id uuid primary key references auth.users(id) on delete cascade,
 role text not null check (role in ('operator','owner','admin')),
 active boolean not null default true
);
create table mes2_test.bobina_orders (
 id uuid primary key default gen_random_uuid(), name text not null, target integer not null check (target > 0),
 created_at timestamptz not null default now(), created_by uuid not null default auth.uid() references auth.users(id)
);
create table mes2_test.bobina_entries (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references mes2_test.bobina_orders(id),
 employee_id uuid not null default auth.uid() references auth.users(id), day date not null,
 machine text not null, shift smallint not null check (shift between 1 and 3), produced integer not null check (produced >= 0),
 downtime_minutes integer not null default 0 check (downtime_minutes >= 0), created_at timestamptz not null default now()
);
alter table mes2_test.members enable row level security;
alter table mes2_test.bobina_orders enable row level security;
alter table mes2_test.bobina_entries enable row level security;
-- Właścicielem funkcji jest rola migracji; użytkownik nie może sam zmieniać tabeli członkostwa.
create function mes2_test.has_role(allowed text[]) returns boolean
language sql stable security definer set search_path = pg_catalog, mes2_test
as $$ select exists(select 1 from mes2_test.members m where m.user_id=auth.uid() and m.active and m.role=any(allowed)) $$;
revoke all on function mes2_test.has_role(text[]) from public, anon;
grant execute on function mes2_test.has_role(text[]) to authenticated;
grant select on mes2_test.members to authenticated;
create policy members_self on mes2_test.members for select to authenticated using (user_id=auth.uid());
grant select,insert on mes2_test.bobina_orders to authenticated;
grant update (name,target) on mes2_test.bobina_orders to authenticated;
create policy orders_view on mes2_test.bobina_orders for select to authenticated using (mes2_test.has_role(array['operator','owner','admin']));
create policy orders_insert on mes2_test.bobina_orders for insert to authenticated with check (created_by=auth.uid() and mes2_test.has_role(array['owner','admin']));
create policy orders_update on mes2_test.bobina_orders for update to authenticated using (mes2_test.has_role(array['owner','admin'])) with check (mes2_test.has_role(array['owner','admin']));
grant select,insert on mes2_test.bobina_entries to authenticated;
create policy entries_view on mes2_test.bobina_entries for select to authenticated using (mes2_test.has_role(array['owner','admin']) or (employee_id=auth.uid() and mes2_test.has_role(array['operator'])));
create policy entries_insert on mes2_test.bobina_entries for insert to authenticated with check (employee_id=auth.uid() and mes2_test.has_role(array['operator','owner','admin']));
-- Brak uprawnień UPDATE/DELETE dla wpisów: korekty i administrator wymagają osobnego audytowanego projektu.
commit;
