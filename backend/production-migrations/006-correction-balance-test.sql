-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Wyłącznie emburn-mes2-test. Blokada ujemnego stanu po korekcie.
begin;
do $$ begin if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Brak flagi izolacji'; end if; end $$;
create function mes2.check_correction_balance() returns trigger language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare current_balance bigint;
begin
 perform pg_advisory_xact_lock(hashtextextended(new.order_id::text, 73459));
 select coalesce((select sum(produced) from mes2.bobina_entries where order_id=new.order_id),0) + coalesce((select sum(delta) from mes2.bobina_corrections where order_id=new.order_id),0) into current_balance;
 if current_balance+new.delta<0 then raise exception 'Korekta spowodowałaby ujemny stan zlecenia' using errcode='23514';end if;
 return new;
end $$;
revoke all on function mes2.check_correction_balance() from public,anon,authenticated;
create trigger mes2_correction_balance before insert on mes2.bobina_corrections for each row execute function mes2.check_correction_balance();
commit;
