begin;
do $$ declare m record; p jsonb; blocked boolean; begin
 for m in select distinct on (role) user_id,role from mes2_test.members where active order by role,user_id loop
  perform set_config('request.jwt.claim.sub',m.user_id::text,true);
  if mes2_test.has_permission('module.pakowanie.access') and mes2_test.has_permission('pakowanie.orders.view') then
   p:=public.mes2_test_packing_plan();
   if jsonb_typeof(p)<>'object' then raise exception 'Invalid plan';end if;
  else
   blocked:=false;
   begin perform public.mes2_test_packing_plan();exception when insufficient_privilege then blocked:=true;end;
   if not blocked then raise exception 'Unexpected access';end if;
  end if;
 end loop;
end $$;
rollback;
