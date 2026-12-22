begin;
do $$
declare admin_id uuid; oid uuid; ident uuid:=gen_random_uuid(); snap jsonb; d jsonb; available bigint;
begin
 select user_id into admin_id from mes2_test.members where role='admin' and active limit 1;
 if admin_id is null then raise exception 'Missing test admin';end if;
 perform set_config('request.jwt.claim.sub',admin_id::text,true);
 snap:=public.mes2_test_glue_snapshot();
 if jsonb_typeof(snap->'orders') is distinct from 'array' then raise exception 'Invalid snapshot';end if;
 select (o->>'id')::uuid,(o->>'packed')::bigint-(o->>'glued')::bigint into oid,available
 from jsonb_array_elements(snap->'orders') o
 where (o->>'packed')::bigint>(o->>'glued')::bigint limit 1;
 if oid is not null then
  d:=jsonb_build_object('id',ident,'orderId',oid,'date',current_date::text,'shift','1','people',1,'employees',jsonb_build_array('Test'),'hours',1,'down',0,'produced',1,'wasteWrappers',0,'wasteCartons',0,'wasteFilters',0,'wasteDisplay',0);
  perform public.mes2_test_glue_apply(jsonb_build_array(jsonb_build_object('op','entry.insert','data',d)));
  if not exists(select 1 from jsonb_array_elements(public.mes2_test_glue_snapshot()->'orders') o where (o->>'id')::uuid=oid and (o->>'glued')::bigint=(select coalesce(sum((data->>'produced')::bigint),0) from mes2_test.glue_entries where order_id=oid and coalesce((data->>'wip')::boolean,true))+coalesce((select sum((data->>'delta')::bigint) from mes2_test.glue_corrections where order_id=oid and data->>'field'='produced'),0)) then raise exception 'Balance mismatch';end if;
  begin
   perform public.mes2_test_glue_apply(jsonb_build_array(jsonb_build_object('op','entry.update','data',d||jsonb_build_object('produced',available+1))));
   raise exception 'Overrun accepted';
  exception when others then if sqlerrm='Overrun accepted' then raise;end if;end;
  perform public.mes2_test_glue_apply(jsonb_build_array(jsonb_build_object('op','entry.delete','data',jsonb_build_object('id',ident,'orderId',oid))));
 end if;
 if jsonb_typeof(public.mes2_test_packing_snapshot()->'orders') is distinct from 'array' then raise exception 'Invalid packing snapshot';end if;
 perform set_config('request.jwt.claim.sub','',true);
 begin
  perform public.mes2_test_glue_snapshot();
  raise exception 'Anonymous access accepted';
 exception when insufficient_privilege then null;end;
end $$;
rollback;
