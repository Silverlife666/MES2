-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Karta pracy: wspólne pozycje i ustawienia w projekcie testowym.
begin;
do $$ begin
 if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe';end if;
end $$;
create table if not exists mes2.card_entries(
 id text primary key,owner_id uuid not null references auth.users(id),data jsonb not null,
 updated_at timestamptz not null default now()
);
create table if not exists mes2.card_settings(id integer primary key check(id=1),config jsonb not null default '{}');
create table if not exists mes2.card_audit(
 id uuid primary key default gen_random_uuid(),actor uuid not null references auth.users(id),
 action text not null,entry jsonb,created_at timestamptz not null default now()
);
alter table mes2.card_entries enable row level security;
alter table mes2.card_settings enable row level security;
alter table mes2.card_audit enable row level security;
revoke all on mes2.card_entries,mes2.card_settings,mes2.card_audit from public,anon,authenticated;
insert into mes2.card_settings(id) values(1) on conflict do nothing;
create or replace function public.mes2_card_snapshot() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
begin
 if not mes2.has_permission('module.karta.access') then raise exception 'Brak dostępu do Karty pracy' using errcode='42501';end if;
 return jsonb_build_object(
 'entries',coalesce((select jsonb_agg(e.data||jsonb_build_object('id',e.id) order by e.updated_at,e.id) from mes2.card_entries e
 where e.owner_id=auth.uid() or mes2.has_permission('karta.entry.edit') or mes2.has_permission('karta.summary.view')),'[]'::jsonb),
 'config',coalesce((select config from mes2.card_settings where id=1),'{}'::jsonb),
 'log',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'ts',extract(epoch from a.created_at)*1000,'user',coalesce(u.email::text,'Konto usunięte'),'action',a.action,'entry',a.entry) order by a.created_at desc) from
 (select * from mes2.card_audit order by created_at desc limit 1500) a left join auth.users u on u.id=a.actor
 where mes2.has_permission('karta.log.view')),'[]'::jsonb));
end $$;
create or replace function public.mes2_card_apply(p_changes jsonb) returns void
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare c jsonb;d jsonb;op text;ident text;old mes2.card_entries%rowtype;email text;
begin
 if not mes2.has_permission('module.karta.access') then raise exception 'Brak dostępu' using errcode='42501';end if;
 if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes)>5000 then raise exception 'Nieprawidłowa lista zmian';end if;
 perform pg_advisory_xact_lock(73462002);
 select u.email::text into email from auth.users u where u.id=auth.uid();
 for c in select value from jsonb_array_elements(p_changes) loop
  op:=c->>'op';d:=c->'data';ident:=d->>'id';
  if op='config' then
   if not mes2.has_permission('karta.config.manage') then raise exception 'Brak uprawnienia konfiguracji' using errcode='42501';end if;
   if jsonb_typeof(d) is distinct from 'object' then raise exception 'Nieprawidłowa konfiguracja';end if;
   update mes2.card_settings set config=d-'permissions' where id=1;
  elsif op in ('insert','update','delete','import') then
   if ident is null or length(ident)>160 then raise exception 'Nieprawidłowy identyfikator';end if;
   select * into old from mes2.card_entries where id=ident;
   if op='import' then
    if not mes2.has_permission('karta.config.manage') then raise exception 'Brak uprawnienia importu' using errcode='42501';end if;
    if found then continue;end if;
   elsif op='insert' then
    if not mes2.has_permission('karta.entry.add') then raise exception 'Brak uprawnienia dodawania' using errcode='42501';end if;
    if found then raise exception 'Pozycja już istnieje';end if;
    d:=jsonb_set(d,'{userName}',to_jsonb(coalesce(email,auth.uid()::text)));
   else
    if not found then raise exception 'Pozycja nie istnieje';end if;
    if not mes2.has_permission('karta.entry.edit') and not (old.owner_id=auth.uid() and mes2.has_permission('karta.entry.add')) then raise exception 'Brak uprawnienia edycji' using errcode='42501';end if;
   end if;
   if op='delete' then delete from mes2.card_entries where id=ident;d:=old.data;
   else
    if jsonb_typeof(d) is distinct from 'object' or coalesce(d->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or coalesce((d->>'minutes')::numeric,-1)<0 or jsonb_typeof(d->'lines') is distinct from 'array' or jsonb_typeof(d->'team') is distinct from 'array' then raise exception 'Nieprawidłowa pozycja';end if;
    perform (d->>'date')::date;
    if op='update' then
     if not mes2.has_permission('karta.entry.edit') then d:=jsonb_set(d,'{userName}',coalesce(old.data->'userName',to_jsonb(coalesce(email,''))));end if;
     update mes2.card_entries set data=d,updated_at=now() where id=ident;
    else insert into mes2.card_entries(id,owner_id,data) values(ident,auth.uid(),d);end if;
   end if;
  else raise exception 'Nieznana operacja';end if;
  insert into mes2.card_audit(actor,action,entry) values(auth.uid(),op,d);
 end loop;
end $$;
revoke all on function public.mes2_card_snapshot(),public.mes2_card_apply(jsonb) from public,anon;
grant execute on function public.mes2_card_snapshot(),public.mes2_card_apply(jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
