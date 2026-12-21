-- Wyłącznie emburn-mes2-test.
begin;
do $$ begin if current_setting('app.mes2_isolated_test',true) is distinct from 'yes' then raise exception 'Brak flagi izolacji'; end if; end $$;
create or replace function public.mes2_test_admin_set_member(p_user uuid,p_role text,p_active boolean) returns void language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
declare previous mes2_test.members%rowtype;
begin
 perform pg_advisory_xact_lock(617268420);
 if not mes2_test.has_role(array['admin']) then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_role is null or p_role not in ('operator','owner','admin') or p_active is null then raise exception 'Nieprawidłowa rola';end if;
 select * into previous from mes2_test.members where user_id=p_user for update;
 if not found then raise exception 'Nieznany członek';end if;
 if previous.role='admin' and previous.active and (p_role<>'admin' or not p_active) and (select count(*) from mes2_test.members where role='admin' and active)<=1 then raise exception 'Nie można usunąć ostatniego administratora';end if;
 update mes2_test.members set role=p_role,active=p_active where user_id=p_user;
 insert into mes2_test.access_audit(actor,target,old_role,new_role,old_active,new_active) values(auth.uid(),p_user,previous.role,p_role,previous.active,p_active);
end $$;
commit;
