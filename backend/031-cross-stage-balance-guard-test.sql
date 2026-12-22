-- Kontrola sald pomiędzy etapami, wyłącznie baza testowa.
begin;
do $$ begin
 if current_setting('app.mes2_isolated_test',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe';end if;
end $$;
create or replace function mes2_test.lock_stage_order() returns trigger
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
declare a uuid; b uuid; k uuid;
begin
 if TG_OP<>'INSERT' then a:=OLD.order_id;end if;
 if TG_OP<>'DELETE' then b:=NEW.order_id;end if;
 for k in select distinct x from unnest(array[a,b]) x where x is not null order by x loop
  perform pg_advisory_xact_lock(hashtextextended(k::text,73459));
 end loop;
 if TG_TABLE_NAME in ('packing_entries','packing_corrections','glue_entries','glue_corrections') and b is not null then
  if not exists(select 1 from mes2_test.bobina_orders where id=b and deleted_at is null) then
   raise exception 'Zlecenie jest niedostępne dla kolejnego etapu';
  end if;
 end if;
 if TG_OP='DELETE' then return OLD;end if;return NEW;
end $$;
create or replace function mes2_test.check_bobina_packing_balance() returns trigger
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
declare a uuid; b uuid; k uuid; made bigint; consumed bigint;
begin
 if TG_OP<>'INSERT' then a:=OLD.order_id;end if;
 if TG_OP<>'DELETE' then b:=NEW.order_id;end if;
 for k in select distinct x from unnest(array[a,b]) x where x is not null loop
  select coalesce((select sum(produced) from mes2_test.bobina_entries where order_id=k),0)
   +coalesce((select sum(delta) from mes2_test.bobina_corrections where order_id=k),0) into made;
  select coalesce((select sum((data->>'packed')::bigint+(data->>'shortage')::bigint) from mes2_test.packing_entries where order_id=k),0)
   +coalesce((select sum((data->>'delta')::bigint) from mes2_test.packing_corrections where order_id=k and data->>'field' in ('packed','shortage')),0) into consumed;
  if made<0 or consumed>made then raise exception 'Stan Bobiny jest mniejszy niż ilość rozliczona w Pakowaniu';end if;
 end loop;
 return null;
end $$;
drop trigger if exists stage_lock on mes2_test.bobina_entries;
create trigger stage_lock before insert or update or delete on mes2_test.bobina_entries for each row execute function mes2_test.lock_stage_order();
drop trigger if exists stage_lock on mes2_test.bobina_corrections;
create trigger stage_lock before insert or update or delete on mes2_test.bobina_corrections for each row execute function mes2_test.lock_stage_order();
drop trigger if exists stage_balance on mes2_test.bobina_entries;
create constraint trigger stage_balance after insert or update or delete on mes2_test.bobina_entries deferrable initially deferred for each row execute function mes2_test.check_bobina_packing_balance();
drop trigger if exists stage_balance on mes2_test.bobina_corrections;
create constraint trigger stage_balance after insert or update or delete on mes2_test.bobina_corrections deferrable initially deferred for each row execute function mes2_test.check_bobina_packing_balance();
drop trigger if exists stage_lock on mes2_test.packing_entries;
create trigger stage_lock before insert or update or delete on mes2_test.packing_entries for each row execute function mes2_test.lock_stage_order();
drop trigger if exists stage_lock on mes2_test.packing_corrections;
create trigger stage_lock before insert or update or delete on mes2_test.packing_corrections for each row execute function mes2_test.lock_stage_order();
drop trigger if exists stage_lock on mes2_test.glue_entries;
create trigger stage_lock before insert or update or delete on mes2_test.glue_entries for each row execute function mes2_test.lock_stage_order();
drop trigger if exists stage_lock on mes2_test.glue_corrections;
create trigger stage_lock before insert or update or delete on mes2_test.glue_corrections for each row execute function mes2_test.lock_stage_order();
create or replace function mes2_test.guard_downstream_order() returns trigger
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
begin
 if old.deleted_at is null and new.deleted_at is not null then
  perform pg_advisory_xact_lock(hashtextextended(old.id::text,73459));
  if exists(select 1 from mes2_test.packing_entries where order_id=old.id)
   or exists(select 1 from mes2_test.packing_corrections where order_id=old.id)
   or exists(select 1 from mes2_test.glue_entries where order_id=old.id)
   or exists(select 1 from mes2_test.glue_corrections where order_id=old.id) then
   raise exception 'Zlecenie ma historię Pakowania lub Klejenia i nie może zostać usunięte';
  end if;
 end if;
 return new;
end $$;
drop trigger if exists downstream_order_guard on mes2_test.bobina_orders;
create trigger downstream_order_guard before update of deleted_at on mes2_test.bobina_orders for each row execute function mes2_test.guard_downstream_order();
revoke all on function mes2_test.lock_stage_order(),mes2_test.check_bobina_packing_balance(),mes2_test.guard_downstream_order() from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
