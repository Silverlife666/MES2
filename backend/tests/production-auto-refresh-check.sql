begin;
do $$ declare m record; s text; v bigint; n bigint; begin
 foreach s in array array['bobina','pakowanie','klejenie'] loop
  select user_id into m from mes2_test.members where role='admin' and active limit 1;
  perform set_config('request.jwt.claim.sub',m.user_id::text,true);
  v:=public.mes2_test_production_revision(s);
  if v is null then raise exception 'Missing revision %',s;end if;
 end loop;
 begin
  perform public.mes2_test_production_revision('invalid');
  raise exception 'Invalid stage accepted';
 exception when insufficient_privilege then null;
 end;
 select user_id into m from mes2_test.members where role='operator' and active limit 1;
 perform set_config('request.jwt.claim.sub',m.user_id::text,true);
 foreach s in array array['bobina','pakowanie','klejenie'] loop
  if mes2_test.has_permission('module.'||s||'.access') then
   perform public.mes2_test_production_revision(s);
  else
   begin
    perform public.mes2_test_production_revision(s);
    raise exception 'Unauthorized access %',s;
   exception when insufficient_privilege then null;
   end;
  end if;
 end loop;
end $$;
rollback;
