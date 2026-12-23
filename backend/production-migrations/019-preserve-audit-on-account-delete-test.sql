-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;

begin;
do $$ begin
 if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Odmowa: wymagane środowisko testowe'; end if;
end $$;
alter table mes2.permission_audit alter column actor drop not null, alter column target drop not null;
alter table mes2.permission_audit drop constraint permission_audit_actor_fkey, drop constraint permission_audit_target_fkey;
alter table mes2.permission_audit add constraint permission_audit_actor_fkey foreign key(actor) references auth.users(id) on delete set null, add constraint permission_audit_target_fkey foreign key(target) references auth.users(id) on delete set null;
alter table mes2.role_permission_audit alter column actor drop not null;
alter table mes2.role_permission_audit drop constraint role_permission_audit_actor_fkey;
alter table mes2.role_permission_audit add constraint role_permission_audit_actor_fkey foreign key(actor) references auth.users(id) on delete set null;
commit;

