-- Lista adresów aktywnych kont do wyboru na ekranie logowania.
begin;
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Wymagany zatwierdzony projekt firmowy'; end if;
end $$;
create or replace function public.mes2_login_directory() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
begin
 if auth.uid() is null or not exists(select 1 from mes2.members where user_id=auth.uid() and active) then
 raise exception 'Brak dostępu' using errcode='42501'; end if;
 return (select coalesce(jsonb_agg(u.email order by lower(u.email)),'[]'::jsonb)
 from mes2.members m join auth.users u on u.id=m.user_id
 where m.active and u.email is not null);
end $$;
revoke all on function public.mes2_login_directory() from public,anon;
grant execute on function public.mes2_login_directory() to authenticated;
commit;
