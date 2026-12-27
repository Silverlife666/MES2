-- Test project only: tjzbworbytwxmrkbhoee / schema mes2_test.
-- Uses a small SECURITY DEFINER predicate so Storage RLS does not need
-- direct SELECT access to portal_accounts.
begin;
do $$ begin
 if current_setting('app.mes2_test_target',true) is distinct from 'tjzbworbytwxmrkbhoee'
 or current_setting('app.mes2_test_approved',true) is distinct from 'yes' then
  raise exception 'Odmowa: wymagany zatwierdzony projekt testowy';
 end if;
end $$;

create or replace function mes2_test.is_active_portal_account() returns boolean
language sql stable security definer set search_path=pg_catalog,mes2_test as $$
 select auth.uid() is not null and exists(
  select 1 from mes2_test.portal_accounts a
  where a.user_id=auth.uid() and a.active
 )
$$;
revoke all on function mes2_test.is_active_portal_account() from public,anon,authenticated;
grant execute on function mes2_test.is_active_portal_account() to authenticated;

drop policy portal_private_insert on storage.objects;
create policy portal_private_insert on storage.objects for insert to authenticated with check(
 bucket_id='portal-private' and (
  (mes2_test.is_portal_manager() and split_part(name,'/',1)='documents')
  or (split_part(name,'/',1)='projects' and split_part(name,'/',2)=auth.uid()::text and mes2_test.is_active_portal_account())
 )
);
commit;
