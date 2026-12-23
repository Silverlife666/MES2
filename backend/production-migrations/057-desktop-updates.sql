do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes'
 then raise exception 'Brak wskazania projektu firmowego'; end if;
end $$;
begin;
create function public.mes2_can_read_desktop_release() returns boolean
language sql stable security definer set search_path=pg_catalog,mes2 as $$
 select auth.uid() is not null and exists
 (select 1 from mes2.members where user_id=auth.uid() and active);
$$;
revoke all on function public.mes2_can_read_desktop_release() from public,anon;
grant execute on function public.mes2_can_read_desktop_release() to authenticated;
create policy "mes2 desktop releases read" on storage.objects for select to authenticated
 using (bucket_id='mes2-desktop-releases' and public.mes2_can_read_desktop_release());
notify pgrst,'reload schema';
commit;
