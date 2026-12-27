-- Cofnięcie 068 (tylko projekt testowy). Zatrzymuje się, jeśli istnieje historia synchronizacji.
-- Dokumenty i pliki już obecne w portalu pozostają.
begin;
do $$ begin
 if current_setting('app.mes2_test_target',true) is distinct from 'tjzbworbytwxmrkbhoee'
 or current_setting('app.mes2_test_approved',true) is distinct from 'yes' then
  raise exception 'Odmowa: wymagany zatwierdzony projekt testowy';
 end if;
 if exists(select 1 from mes2_test.portal_nas_files) then
  raise exception 'Cofnięcie zatrzymane: istnieje historia synchronizacji. Najpierw wykonaj kopię tabeli portal_nas_files i zdecyduj o jej usunięciu.';
 end if;
end $$;
drop function public.mes2_test_nas_register_document(text,uuid,text,text,bigint,text,text);
drop function public.mes2_test_nas_report(text,uuid,text,text,text,bigint,text,text,timestamptz,uuid);
drop function public.mes2_test_nas_work(text);
drop function public.mes2_test_nas_revoke_token(uuid);
drop function public.mes2_test_nas_create_token(text,text);
drop function public.mes2_test_nas_save_settings(uuid,text,boolean,boolean);
drop function public.mes2_test_nas_admin_snapshot();
drop table mes2_test.portal_nas_files;
drop table mes2_test.portal_nas_tokens;
drop table mes2_test.portal_nas_settings;
commit;
