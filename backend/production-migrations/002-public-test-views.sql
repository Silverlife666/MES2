-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- TYLKO osobny projekt TESTOWY. Nie uruchamiać w projekcie produkcyjnym.
begin;
do $$ begin
  if current_setting('app.mes2_production_approved', true) is distinct from 'yes' then raise exception 'Odmowa: brak flagi izolacji'; end if;
end $$;
create view public.mes2_members with (security_invoker=true) as select user_id,role,active from mes2.members;
create view public.mes2_orders with (security_invoker=true) as select id,name,target,created_at,created_by from mes2.bobina_orders;
create view public.mes2_entries with (security_invoker=true) as select id,order_id,employee_id,day,machine,shift,produced,downtime_minutes,created_at from mes2.bobina_entries;
revoke all on public.mes2_members,public.mes2_orders,public.mes2_entries from public,anon;
grant select on public.mes2_members to authenticated;
grant select,insert on public.mes2_orders,public.mes2_entries to authenticated;
commit;
