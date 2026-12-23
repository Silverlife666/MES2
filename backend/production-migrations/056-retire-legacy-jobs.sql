do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Brak zgody na projekt';end if;
end $$;
begin;
-- Zachowaj zadania do ewentualnego ponownego włączenia.
select cron.alter_job(jobid,active:=false) from cron.job
where jobname in ('mes-backup-daily','weekly-report-hourly') and active;
commit;
