-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;

-- Grupowe zarządzanie kontami tylko w odizolowanym projekcie testowym.
begin;
do $$ begin
  if current_setting('app.mes2_production_approved', true) is distinct from 'yes' then
    raise exception 'Odmowa: wymagane jawne oznaczenie odizolowanego środowiska testowego';
  end if;
end $$;

create or replace function public.mes2_admin_bulk_role(p_users uuid[],p_role text)
returns integer language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare target uuid; previous mes2.members%rowtype; changed integer:=0; active_admins integer;
begin
 if not mes2.has_permission('system.permissions.manage') then raise exception 'Brak uprawnień administratora' using errcode='42501';end if;
 if p_role not in ('operator','owner','admin') or p_users is null or cardinality(p_users)<1 or cardinality(p_users)>200 or (select count(distinct x) from unnest(p_users) x)<>cardinality(p_users) then raise exception 'Wybierz od 1 do 200 różnych kont i poprawną rolę';end if;
 if auth.uid()=any(p_users) then raise exception 'Zmień własną rolę osobno, poza operacją grupową';end if;
 perform pg_advisory_xact_lock(617268420);
 if exists(select 1 from unnest(p_users) x left join mes2.members m on m.user_id=x where m.user_id is null) then raise exception 'Co najmniej jedno zaznaczone konto nie istnieje';end if;
 if p_role<>'admin' then
   select count(*) into active_admins from mes2.members m where m.role='admin' and m.active and not (m.user_id=any(p_users));
   if active_admins=0 and exists(select 1 from mes2.members m where m.user_id=any(p_users) and m.role='admin' and m.active) then raise exception 'Nie można odebrać roli ostatniemu aktywnemu administratorowi';end if;
 end if;
 for target in select distinct x from unnest(p_users) x order by x loop
   select * into previous from mes2.members where user_id=target for update;
   if previous.role<>p_role then
     update mes2.members set role=p_role where user_id=target;
     delete from mes2.member_permissions where user_id=target;
     insert into mes2.permission_audit(actor,target,action,old_allowed,new_allowed) values(auth.uid(),target,'role_reset',true,false);
     insert into mes2.access_audit(actor,target,old_role,new_role,old_active,new_active) values(auth.uid(),target,previous.role,p_role,previous.active,previous.active);
     changed:=changed+1;
   end if;
 end loop;
 return changed;
end $$;

create or replace function public.mes2_admin_can_delete_member(p_user uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare member_row mes2.members%rowtype;
begin
 if not mes2.has_permission('system.permissions.manage') then raise exception 'Brak uprawnień administratora' using errcode='42501';end if;
 if p_user is null then return jsonb_build_object('allowed',false,'reason','Nie wskazano konta.');end if;
 if p_user=auth.uid() then return jsonb_build_object('allowed',false,'reason','Nie można usunąć własnego konta.');end if;
 select * into member_row from mes2.members where user_id=p_user;
 if not found then return jsonb_build_object('allowed',false,'reason','Konto nie istnieje w środowisku testowym.');end if;
 if member_row.role='admin' and member_row.active and (select count(*) from mes2.members where role='admin' and active)<=1 then return jsonb_build_object('allowed',false,'reason','Nie można usunąć ostatniego aktywnego administratora.');end if;
 if exists(select 1 from mes2.bobina_entries where employee_id=p_user)
    or exists(select 1 from mes2.bobina_orders where created_by=p_user)
    or exists(select 1 from mes2.bobina_shifts where employee_id=p_user)
    or exists(select 1 from mes2.bobina_stock where created_by=p_user)
    or exists(select 1 from mes2.bobina_corrections where created_by=p_user)
    or exists(select 1 from mes2.bobina_import_sources where imported_by=p_user)
    or exists(select 1 from mes2.bobina_settings where updated_by=p_user)
    or exists(select 1 from mes2.entry_audit where actor=p_user)
    or exists(select 1 from mes2.order_audit where actor=p_user)
    or exists(select 1 from mes2.schedule_state where updated_by=p_user)
    or exists(select 1 from mes2.member_permissions where updated_by=p_user) then
   return jsonb_build_object('allowed',false,'reason','Konto ma powiązane dane produkcyjne lub historię administracyjną. Zablokuj je, aby zachować historię.');
 end if;
 return jsonb_build_object('allowed',true,'reason','');
end $$;

revoke all on function public.mes2_admin_bulk_role(uuid[],text),public.mes2_admin_can_delete_member(uuid) from public,anon;
grant execute on function public.mes2_admin_bulk_role(uuid[],text),public.mes2_admin_can_delete_member(uuid) to authenticated;
notify pgrst,'reload schema';
commit;

