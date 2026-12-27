-- Reinstates the prior policy. That policy contains the portal_accounts
-- subquery that caused the current upload permission error.
begin;
do $$ begin
 if current_setting('app.mes2_test_target',true) is distinct from 'tjzbworbytwxmrkbhoee'
 or current_setting('app.mes2_test_approved',true) is distinct from 'yes' then
  raise exception 'Odmowa: wymagany zatwierdzony projekt testowy';
 end if;
end $$;

drop policy portal_private_insert on storage.objects;
create policy portal_private_insert on storage.objects for insert to authenticated with check(
 bucket_id='portal-private' and (
  (mes2_test.is_portal_manager() and split_part(name,'/',1)='documents')
  or (split_part(name,'/',1)='projects' and split_part(name,'/',2)=auth.uid()::text and exists(
   select 1 from mes2_test.portal_accounts a where a.user_id=auth.uid() and a.active
  ))
 )
);
revoke all on function mes2_test.is_active_portal_account() from public,anon,authenticated;
drop function mes2_test.is_active_portal_account();
commit;
