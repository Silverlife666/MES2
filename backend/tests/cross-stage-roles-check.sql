-- Kontrola odczytu i uprawnień ról. Brak trwałych zapisów.
begin;
do $$
declare m record; s jsonb; p jsonb; e jsonb; o jsonb; role_name text; attempted boolean;
begin
 foreach role_name in array array['admin','owner','operator'] loop
  select user_id,role into m from mes2_test.members where role=role_name and active order by user_id limit 1;
  if not found then raise exception 'Missing active test role %',role_name;end if;
  perform set_config('request.jwt.claim.sub',m.user_id::text,true);
  if mes2_test.has_permission('module.klejenie.access') then
   s:=public.mes2_test_glue_snapshot();
   if not mes2_test.has_permission('klejenie.entry.read_all') then
    for e in select value from jsonb_array_elements(s->'entries') loop
     if (e->>'employeeId')::uuid<>m.user_id or not mes2_test.has_permission('klejenie.entry.read_own') then raise exception 'Unexpected glue entry visibility %',role_name;end if;
    end loop;
   end if;
   if mes2_test.has_permission('module.pakowanie.access') then
    p:=public.mes2_test_packing_snapshot();
    for o in select value from jsonb_array_elements(s->'orders') loop
     if exists(select 1 from jsonb_array_elements(p->'orders') x where x->>'id'=o->>'id' and
      ((x->>'produced')::bigint<>(o->>'produced')::bigint or (x->>'glued')::bigint<>(o->>'glued')::bigint)) then
      raise exception 'Snapshot mismatch %',role_name;
     end if;
    end loop;
    if not mes2_test.has_permission('pakowanie.entry.read_all') then
     for e in select value from jsonb_array_elements(p->'entries') loop
      if (e->>'employeeId')::uuid<>m.user_id or not mes2_test.has_permission('pakowanie.entry.read_own') then raise exception 'Unexpected packing entry visibility %',role_name;end if;
     end loop;
    end if;
   end if;
   if not mes2_test.has_permission('klejenie.entry.add') then
    attempted:=false;
    begin
     perform public.mes2_test_glue_apply(jsonb_build_array(jsonb_build_object('op','entry.insert','data',jsonb_build_object())));
    exception when insufficient_privilege then attempted:=true;end;
    if not attempted then raise exception 'Unauthorized glue insert %',role_name;end if;
   end if;
  else
   attempted:=false;
   begin perform public.mes2_test_glue_snapshot();
   exception when insufficient_privilege then attempted:=true;end;
   if not attempted then raise exception 'Unauthorized glue snapshot %',role_name;end if;
  end if;
 end loop;
end $$;
rollback;
