set app.mes2_isolated_test = 'yes';
begin;
do $$ declare definition text; begin
 if current_setting('app.mes2_isolated_test',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe'; end if;
 select pg_get_functiondef('public.mes2_test_admin_permissions()'::regprocedure) into definition;
 if position('''email'', u.email' in definition)>0 then
  definition:=replace(definition,'''email'', u.email','''email'', u.email, ''email_confirmed'', u.email_confirmed_at is not null');
 elsif position('''email'',u.email' in definition)>0 then
  definition:=replace(definition,'''email'',u.email','''email'',u.email,''email_confirmed'',u.email_confirmed_at is not null');
 else raise exception 'Nie rozpoznano definicji funkcji'; end if;
 execute definition;
end $$;
notify pgrst,'reload schema';
commit;
