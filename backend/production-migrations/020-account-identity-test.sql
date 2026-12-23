-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;

begin;
-- Qualify auth references when inspecting foreign keys.
set local search_path=pg_catalog,public;
do $$ begin
 if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe'; end if;
end $$;
-- Historical identifiers survive removal of the login account.
create table mes2.account_identities(user_id uuid primary key);
alter table mes2.account_identities enable row level security;
revoke all on mes2.account_identities from public,anon,authenticated;
insert into mes2.account_identities select id from auth.users;
create function mes2.remember_account_identity() returns trigger language plpgsql security definer set search_path=pg_catalog,mes2 as $$
begin insert into mes2.account_identities values(new.id) on conflict do nothing; return new; end $$;
create trigger mes2_remember_identity after insert on auth.users for each row execute function mes2.remember_account_identity();
do $$ declare fk record; definition text; begin
 for fk in select con.oid,con.conname,c.relname,n.nspname from pg_constraint con join pg_class c on c.oid=con.conrelid join pg_namespace n on n.oid=c.relnamespace where con.contype='f' and con.confrelid='auth.users'::regclass and n.nspname='mes2' and c.relname<>'members' loop
  definition:=pg_get_constraintdef(fk.oid);
  definition:=replace(definition,'REFERENCES auth.users(id)','REFERENCES mes2.account_identities(user_id)');
  if definition=pg_get_constraintdef(fk.oid) then raise exception 'Nieznana definicja klucza %',fk.conname; end if;
  execute format('alter table %I.%I drop constraint %I',fk.nspname,fk.relname,fk.conname);
  execute format('alter table %I.%I add constraint %I %s',fk.nspname,fk.relname,fk.conname,definition);
 end loop;
end $$;
create or replace function public.mes2_admin_can_delete_member(p_user uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare m mes2.members%rowtype;
begin
 if not mes2.has_permission('system.permissions.manage') then raise exception 'Brak uprawnień' using errcode='42501'; end if;
 if p_user is null or p_user=auth.uid() then return jsonb_build_object('allowed',false,'reason','Nie można usunąć własnego konta.'); end if;
 select * into m from mes2.members where user_id=p_user;
 if not found then return jsonb_build_object('allowed',false,'reason','Konto nie istnieje.'); end if;
 if m.role='admin' and m.active and (select count(*) from mes2.members where role='admin' and active)<=1 then return jsonb_build_object('allowed',false,'reason','Nie można usunąć ostatniego administratora.'); end if;
 return jsonb_build_object('allowed',true,'reason','');
end $$;
notify pgrst,'reload schema';
commit;
