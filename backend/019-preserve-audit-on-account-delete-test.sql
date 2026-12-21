set app.mes2_isolated_test = 'yes';
begin;
do $$ begin
 if current_setting('app.mes2_isolated_test',true) is distinct from 'yes' then raise exception 'Odmowa: wymagane środowisko testowe'; end if;
end $$;
alter table mes2_test.permission_audit alter column actor drop not null, alter column target drop not null;
alter table mes2_test.permission_audit drop constraint permission_audit_actor_fkey, drop constraint permission_audit_target_fkey;
alter table mes2_test.permission_audit add constraint permission_audit_actor_fkey foreign key(actor) references auth.users(id) on delete set null, add constraint permission_audit_target_fkey foreign key(target) references auth.users(id) on delete set null;
alter table mes2_test.role_permission_audit alter column actor drop not null;
alter table mes2_test.role_permission_audit drop constraint role_permission_audit_actor_fkey;
alter table mes2_test.role_permission_audit add constraint role_permission_audit_actor_fkey foreign key(actor) references auth.users(id) on delete set null;
commit;

