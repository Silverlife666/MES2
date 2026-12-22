-- Nowe wpisy Pakowania są przypisane do zalogowanego konta.
begin;
do $$ begin
 if current_setting('app.mes2_isolated_test',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe';end if;
end $$;
create or replace function mes2_test.packing_entry_identity() returns trigger
language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
declare account_email text;
begin
 if tg_op='UPDATE' then
  new.employee_id:=old.employee_id;
  new.data:=(new.data-'legacyImport')||jsonb_build_object('employees',coalesce(old.data->'employees','[]'::jsonb),'people',coalesce(old.data->'people','1'::jsonb));
  return new;
 end if;
 if coalesce(new.data->>'legacyImport','false')='true' and mes2_test.has_permission('pakowanie.data.import_export') then
  new.data:=new.data-'legacyImport';return new;
 end if;
 if auth.uid() is null then raise exception 'Wymagane zalogowane konto' using errcode='42501';end if;
 select email::text into account_email from auth.users where id=auth.uid();
 if account_email is null then raise exception 'Brak adresu konta' using errcode='42501';end if;
 new.employee_id:=auth.uid();
 new.data:=(new.data-'legacyImport')||jsonb_build_object('employees',jsonb_build_array(account_email),'people',1);
 return new;
end $$;
revoke all on function mes2_test.packing_entry_identity() from public,anon,authenticated;
drop trigger if exists packing_entry_identity on mes2_test.packing_entries;
create trigger packing_entry_identity before insert or update on mes2_test.packing_entries for each row execute function mes2_test.packing_entry_identity();
commit;
