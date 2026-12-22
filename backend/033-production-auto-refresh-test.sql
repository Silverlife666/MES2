-- Wspólny znacznik zmian danych produkcyjnych w środowisku testowym.
begin;
do $$ begin
 if current_setting('app.mes2_isolated_test',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe';end if;
end $$;
create sequence if not exists mes2_test.production_revision;
revoke all on sequence mes2_test.production_revision from public,anon,authenticated;
create or replace function mes2_test.bump_production_revision() returns trigger
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
begin
 perform nextval('mes2_test.production_revision'::regclass);
 return null;
end $$;
revoke all on function mes2_test.bump_production_revision() from public,anon,authenticated;
do $$ declare t text; begin
 foreach t in array array['bobina_orders','bobina_entries','bobina_corrections','bobina_shifts','bobina_stock','bobina_settings','schedule_state','packing_entries','packing_corrections','packing_settings','glue_entries','glue_corrections','glue_settings'] loop
  execute format('drop trigger if exists production_revision_changed on mes2_test.%I',t);
  execute format('create trigger production_revision_changed after insert or update or delete or truncate on mes2_test.%I for each statement execute function mes2_test.bump_production_revision()',t);
 end loop;
end $$;
create or replace function public.mes2_test_production_revision(p_stage text) returns bigint
language plpgsql stable security definer set search_path=pg_catalog,mes2_test as $$
declare v bigint;
begin
 if p_stage is null or p_stage not in ('bobina','pakowanie','klejenie') then raise exception 'Nieprawidłowy etap' using errcode='42501';end if;
 if not mes2_test.has_permission('module.'||p_stage||'.access') then raise exception 'Brak dostępu' using errcode='42501';end if;
 select last_value into v from mes2_test.production_revision;
 return v;
end $$;
revoke all on function public.mes2_test_production_revision(text) from public,anon;
grant execute on function public.mes2_test_production_revision(text) to authenticated;
commit;
