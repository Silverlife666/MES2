-- TYLKO osobny projekt TESTOWY. Nie uruchamiać w projekcie produkcyjnym.
begin;
do $$ begin
  if current_setting('app.mes2_isolated_test', true) is distinct from 'yes' then raise exception 'Odmowa: brak flagi izolacji'; end if;
end $$;
create view public.mes2_test_members with (security_invoker=true) as select user_id,role,active from mes2_test.members;
create view public.mes2_test_orders with (security_invoker=true) as select id,name,target,created_at,created_by from mes2_test.bobina_orders;
create view public.mes2_test_entries with (security_invoker=true) as select id,order_id,employee_id,day,machine,shift,produced,downtime_minutes,created_at from mes2_test.bobina_entries;
revoke all on public.mes2_test_members,public.mes2_test_orders,public.mes2_test_entries from public,anon;
grant select on public.mes2_test_members to authenticated;
grant select,insert on public.mes2_test_orders,public.mes2_test_entries to authenticated;
commit;
