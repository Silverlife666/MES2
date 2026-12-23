do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Brak zgody na projekt';end if;
end $$;
begin;
-- Tabele poprzedniego MES pozostają dostępne do odczytu i odzyskania przez administratora bazy.
do $$
declare n text; f record;
begin
 foreach n in array array['application_state','bobbin_state','delivery_schedule_state','delivery_schedule_users','karta_state','klejenie_data','klejenie_state','mes_backup','mes_backups','mes_entries','mes_restore_marker','mes_stock','mes_tables','mes_users','mes_users_hist','packing_list_archive','packing_list_state','pakowanie_state','ppwr_documents','ppwr_documents_backup','ppwr_documents_backup_kopia_21_12','ppwr_documents_kopia_21_12','print_orders','print_state','production_schedule_push_tokens','production_schedule_state','production_schedule_users','report_settings','tds_documents','tds_state'] loop
  if to_regclass(format('public.%I',n)) is not null then
   execute format('revoke insert,update,delete,truncate on table public.%I from public,anon,authenticated',n);
  end if;
 end loop;
 for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace s on s.oid=p.pronamespace
 where s.nspname='public' and p.proname in ('create_delivery_schedule_profile','create_production_schedule_profile','mes_backfill','mes_backup_all','mes_backup_restore','mes_backup_take','mes_project_entries','mes_put','mes_restore','mes_stock_put','mes_users_put','register_production_schedule_push_token','save_delivery_schedule','save_production_schedule')
 loop execute format('revoke execute on function %s from public,anon,authenticated',f.signature);end loop;
end $$;
notify pgrst,'reload schema';
commit;
