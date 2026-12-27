-- Cofnięcie Panelu Klienta v1. Zatrzymuje się, jeśli istnieją dane lub pliki.
begin;
do $$ begin
 if current_setting('app.mes2_test_target',true) is distinct from 'tjzbworbytwxmrkbhoee'
 or current_setting('app.mes2_test_approved',true) is distinct from 'yes' then
  raise exception 'Odmowa: wymagany zatwierdzony projekt testowy';
 end if;
 if exists(select 1 from mes2_test.portal_accounts) or exists(select 1 from mes2_test.portal_documents) or exists(select 1 from mes2_test.portal_projects) or exists(select 1 from mes2_test.client_companies) then
  raise exception 'Cofnięcie zatrzymane: portal zawiera konta, firmy, dokumenty lub projekty. Najpierw wykonaj i sprawdź kopię.';
 end if;
 if exists(select 1 from storage.objects where bucket_id='portal-private') then
  raise exception 'Cofnięcie zatrzymane: zasobnik zawiera pliki. Najpierw wykonaj i sprawdź kopię.';
 end if;
 if exists(select 1 from mes2_test.role_permission_audit a join mes2_test.permission_catalog c on c.permission_key=a.permission_key where c.module_key='client-portal') then
  raise exception 'Cofnięcie zatrzymane: uprawnienia portalu mają wpisy w audycie.';
 end if;
end $$;
drop policy if exists portal_private_delete on storage.objects;
drop policy if exists portal_private_update on storage.objects;
drop policy if exists portal_private_insert on storage.objects;
drop policy if exists portal_private_read on storage.objects;
delete from storage.buckets where id='portal-private';
drop function if exists public.mes2_test_client_portal_set_document(uuid,boolean);
drop function if exists public.mes2_test_client_portal_add_document(uuid,text,text,text);
drop function if exists public.mes2_test_client_portal_set_project_status(uuid,text,text);
drop function if exists public.mes2_test_client_portal_submit_project(text,text,text);
drop function if exists public.mes2_test_client_portal_projects();
drop function if exists public.mes2_test_client_portal_documents();
drop function if exists public.mes2_test_client_portal_register_client(uuid,text,text);
drop function if exists public.mes2_test_client_portal_admin_snapshot();
drop function if exists mes2_test.portal_company_for_user();
drop function if exists mes2_test.portal_can_read_object(text);
drop function if exists mes2_test.is_portal_manager();
drop table mes2_test.portal_projects;
drop table mes2_test.portal_documents;
drop table mes2_test.portal_accounts;
drop table mes2_test.client_companies;
delete from mes2_test.role_permissions rp using mes2_test.permission_catalog pc
 where rp.permission_key=pc.permission_key and pc.module_key='client-portal';
delete from mes2_test.permission_catalog where module_key='client-portal';
commit;
