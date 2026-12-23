-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- ATM: wspólne wpisy, przezbrojenia i konfiguracja w projekcie testowym.
begin;
do $$ begin
 if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe';end if;
end $$;
create table if not exists mes2.atm_records(
 kind text not null check(kind in ('entry','co')),id text not null,actor uuid not null references auth.users(id),
 data jsonb not null,updated_at timestamptz not null default now(),primary key(kind,id)
);
create table if not exists mes2.atm_settings(id integer primary key check(id=1),config jsonb not null default '{}');
create table if not exists mes2.atm_audit(id uuid primary key default gen_random_uuid(),actor uuid not null references auth.users(id),action text not null,info text,created_at timestamptz not null default now());
alter table mes2.atm_records enable row level security;
alter table mes2.atm_settings enable row level security;
alter table mes2.atm_audit enable row level security;
revoke all on mes2.atm_records,mes2.atm_settings,mes2.atm_audit from public,anon,authenticated;
insert into mes2.atm_settings(id) values(1) on conflict do nothing;
create or replace function public.mes2_atm_snapshot() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
begin
 if not mes2.has_permission('module.atm.access') then raise exception 'Brak dostępu do ATM' using errcode='42501';end if;
 return jsonb_build_object(
 'entries',coalesce((select jsonb_agg(data||jsonb_build_object('id',id) order by updated_at,id) from mes2.atm_records where kind='entry'),'[]'::jsonb),
 'changeovers',coalesce((select jsonb_agg(data||jsonb_build_object('id',id) order by updated_at,id) from mes2.atm_records where kind='co'),'[]'::jsonb),
 'config',coalesce((select config from mes2.atm_settings where id=1),'{}'::jsonb),
 'log',coalesce((select jsonb_agg(jsonb_build_object('at',extract(epoch from a.created_at)*1000,'role',coalesce(u.email::text,''),'action',a.action,'info',a.info) order by a.created_at desc)
 from (select * from mes2.atm_audit order by created_at desc limit 1000) a left join auth.users u on u.id=a.actor where mes2.has_permission('atm.log.view')),'[]'::jsonb));
end $$;
create or replace function public.mes2_atm_apply(p_changes jsonb) returns void
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare c jsonb;d jsonb;op text;k text;ident text;needed text;exists_row boolean;email text;
begin
 if not mes2.has_permission('module.atm.access') then raise exception 'Brak dostępu do ATM' using errcode='42501';end if;
 if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes)>5000 then raise exception 'Nieprawidłowa lista zmian';end if;
 perform pg_advisory_xact_lock(73462003);
 select u.email::text into email from auth.users u where u.id=auth.uid();
 for c in select value from jsonb_array_elements(p_changes) loop
  op:=c->>'op';d:=c->'data';k:=c->>'kind';ident:=d->>'id';
  if op='config' then
   if not mes2.has_permission('atm.config.manage') then raise exception 'Brak uprawnienia konfiguracji' using errcode='42501';end if;
   if jsonb_typeof(d) is distinct from 'object' then raise exception 'Nieprawidłowa konfiguracja';end if;
   update mes2.atm_settings set config=d where id=1;
  else
   if k is null or k not in ('entry','co') or op is null or op not in ('insert','update','delete','import') or ident is null or length(ident)>160 then raise exception 'Nieprawidłowa operacja';end if;
   needed:=case when op='import' then 'atm.data.manage' else 'atm.'||case when k='co' then 'changeover' else 'entry' end||'.'||case op when 'insert' then 'add' when 'update' then 'edit' else 'delete' end end;
   if not mes2.has_permission(needed) then raise exception 'Brak uprawnienia %',needed using errcode='42501';end if;
   select exists(select 1 from mes2.atm_records where kind=k and id=ident) into exists_row;
   if op='import' and exists_row then continue;end if;
   if op='insert' and exists_row then raise exception 'Wpis już istnieje';end if;
   if op in ('update','delete') and not exists_row then raise exception 'Wpis nie istnieje';end if;
   if op='delete' then delete from mes2.atm_records where kind=k and id=ident;
   else
    if jsonb_typeof(d) is distinct from 'object' or coalesce(d->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or coalesce((d->>'duration_minutes')::numeric,-1)<0 then raise exception 'Nieprawidłowe dane wpisu';end if;
    perform (d->>'date')::date;
    if op='insert' then d:=jsonb_set(d,'{employee}',to_jsonb(coalesce(email,auth.uid()::text)));end if;
    if op='update' then update mes2.atm_records set data=d,updated_at=now() where kind=k and id=ident;
    else insert into mes2.atm_records(kind,id,actor,data) values(k,ident,auth.uid(),d);end if;
   end if;
  end if;
  insert into mes2.atm_audit(actor,action,info) values(auth.uid(),op||coalesce(' · '||k,''),coalesce(d->>'paper_name',d->>'machine',''));
 end loop;
end $$;
revoke all on function public.mes2_atm_snapshot(),public.mes2_atm_apply(jsonb) from public,anon;
grant execute on function public.mes2_atm_snapshot(),public.mes2_atm_apply(jsonb) to authenticated;
notify pgrst,'reload schema';
commit;

