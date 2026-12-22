-- Podgląd kolejności Bobiny w Pakowaniu, tylko środowisko testowe.
begin;
do $$ begin
 if current_setting('app.mes2_isolated_test',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe';end if;
end $$;
create or replace function public.mes2_test_packing_plan() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2_test as $$
begin
 if not mes2_test.has_permission('module.pakowanie.access') or not mes2_test.has_permission('pakowanie.orders.view') then
  raise exception 'Brak dostępu do planu Pakowania' using errcode='42501';
 end if;
 return coalesce((select plan from mes2_test.bobina_settings where id=1),'{}'::jsonb);
end $$;
revoke all on function public.mes2_test_packing_plan() from public,anon;
grant execute on function public.mes2_test_packing_plan() to authenticated;
commit;
