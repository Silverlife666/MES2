-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
begin;
do $$ begin if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe';end if;end $$;
create extension if not exists pg_cron;
create table if not exists mes2.production_backups(id uuid primary key default gen_random_uuid(),created_at timestamptz not null default now(),payload jsonb not null);
alter table mes2.production_backups enable row level security;
revoke all on mes2.production_backups from public,anon,authenticated;
create or replace function mes2.capture_production_backup() returns uuid
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare t text; v jsonb; body jsonb:='{}'; result uuid;
begin
 foreach t in array array['bobina_orders','bobina_entries','bobina_corrections','bobina_stock','bobina_shifts','bobina_settings','packing_entries','packing_corrections','packing_settings','glue_entries','glue_corrections','glue_settings'] loop
 execute format('select coalesce(jsonb_agg(to_jsonb(x)),''[]''::jsonb) from mes2.%I x',t) into v;
 body:=body||jsonb_build_object(t,v);
 end loop;
 insert into mes2.production_backups(payload) values(body) returning id into result;
 delete from mes2.production_backups where created_at<now()-interval '14 days';
 return result;
end $$;
revoke all on function mes2.capture_production_backup() from public,anon,authenticated;
create or replace function public.mes2_backup_list() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
begin
 if not mes2.has_role(array['admin']) then raise exception 'Wymagany administrator' using errcode='42501';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',id,'created_at',created_at) order by created_at desc) from mes2.production_backups),'[]');
end $$;
create or replace function public.mes2_backup_action(p_action text,p_id uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare b jsonb;t text; rows jsonb; cols integer; result jsonb:='{}'; n integer;
begin
 if not mes2.has_role(array['admin']) then raise exception 'Wymagany administrator' using errcode='42501';end if;
 if p_action='create' then return jsonb_build_object('id',mes2.capture_production_backup());end if;
 select payload into b from mes2.production_backups where id=p_id;
 if b is null then raise exception 'Nie znaleziono kopii';end if;
 if p_action='download' then return b;end if;
 if p_action is distinct from 'restore_missing' then raise exception 'Nieznana operacja';end if;
 perform pg_advisory_xact_lock(734052049);
 perform mes2.capture_production_backup();
 foreach t in array array['bobina_orders','bobina_entries','bobina_corrections','bobina_stock','bobina_shifts','bobina_settings','packing_entries','packing_corrections','packing_settings','glue_entries','glue_corrections','glue_settings'] loop
 rows:=b->t;
 if jsonb_typeof(rows) is distinct from 'array' then raise exception 'Niepełna kopia: %',t;end if;
 if t='packing_entries' then
 select coalesce(jsonb_agg(x||jsonb_build_object('data',coalesce(x->'data','{}')||'{"legacyImport":true}'::jsonb)),'[]') into rows from jsonb_array_elements(rows) x;
 end if;
 execute format('insert into mes2.%1$I select r.* from jsonb_populate_recordset(null::mes2.%1$I,$1) r where not exists(select 1 from mes2.%1$I old where old.id=r.id)',t) using rows;
 get diagnostics n=row_count;
 result:=result||jsonb_build_object(t,n);
 end loop;
 return result;
end $$;
revoke all on function public.mes2_backup_list(),public.mes2_backup_action(text,uuid) from public,anon;
grant execute on function public.mes2_backup_list(),public.mes2_backup_action(text,uuid) to authenticated;
select cron.schedule('mes2-production-backup','15 2 * * *','select mes2.capture_production_backup()');
select mes2.capture_production_backup();
notify pgrst,'reload schema';
commit;
