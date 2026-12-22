-- Test przepływu w odizolowanej bazie testowej. Wszystkie zmiany są wycofywane.
begin;
do $$
declare admin_id uuid; oid uuid:=gen_random_uuid(); bid uuid:=gen_random_uuid(); pid uuid:=gen_random_uuid(); gid uuid:=gen_random_uuid();
 p jsonb; g jsonb; snap jsonb; rejected boolean;
begin
 select user_id into admin_id from mes2_test.members where role='admin' and active limit 1;
 if admin_id is null then raise exception 'Missing test administrator';end if;
 perform set_config('request.jwt.claim.sub',admin_id::text,true);
 insert into mes2_test.bobina_orders(id,name,target,created_by) values(oid,'__cross_stage_rollback_test__',100,admin_id);
 insert into mes2_test.bobina_entries(id,order_id,employee_id,day,machine,shift,produced)
 values(bid,oid,admin_id,current_date,'Test',1,100);
 p:=jsonb_build_object('id',pid,'orderId',oid,'date',current_date::text,'shift','1','packed',70,'shortage',5,'cartonWaste',0,'hours',1,'down',0);
 perform public.mes2_test_packing_apply(jsonb_build_array(jsonb_build_object('op','entry.insert','data',p)));
 g:=jsonb_build_object('id',gid,'orderId',oid,'date',current_date::text,'shift','1','people',1,'employees',jsonb_build_array('Test'),'hours',1,'down',0,'produced',40,'wasteWrappers',0,'wasteCartons',0,'wasteFilters',0,'wasteDisplay',0);
 perform public.mes2_test_glue_apply(jsonb_build_array(jsonb_build_object('op','entry.insert','data',g)));
 snap:=public.mes2_test_glue_snapshot();
 if not exists(select 1 from jsonb_array_elements(snap->'orders') o where (o->>'id')::uuid=oid and (o->>'produced')::int=100 and (o->>'packed')::int=70 and (o->>'shortage')::int=5 and (o->>'glued')::int=40) then raise exception 'Cross-stage snapshot mismatch';end if;
 if not exists(select 1 from jsonb_array_elements(public.mes2_test_packing_snapshot()->'orders') o where (o->>'id')::uuid=oid and (o->>'glued')::int=40) then raise exception 'Packing does not see gluing';end if;
 -- Ponowny import historyczny nie dubluje wpisu ani nie zużywa bieżącego WIP.
 g:=g||jsonb_build_object('id',gen_random_uuid(),'wip',false,'produced',900);
 perform public.mes2_test_glue_apply(jsonb_build_array(jsonb_build_object('op','entry.import','data',g)));
 perform public.mes2_test_glue_apply(jsonb_build_array(jsonb_build_object('op','entry.import','data',g)));
 if (select count(*) from mes2_test.glue_entries where id=(g->>'id')::uuid)<>1 then raise exception 'Duplicate import';end if;
 if not exists(select 1 from jsonb_array_elements(public.mes2_test_glue_snapshot()->'orders') o where (o->>'id')::uuid=oid and (o->>'glued')::int=40) then raise exception 'Historical import changed WIP';end if;
 -- Przywróć dane używane w dalszych testach.
 g:=g||jsonb_build_object('id',gid,'wip',true,'produced',40);
 rejected:=false;
 begin
  perform public.mes2_test_packing_apply(jsonb_build_array(jsonb_build_object('op','entry.insert','data',p||jsonb_build_object('id',gen_random_uuid(),'packed',30,'shortage',0))));
 exception when others then if sqlerrm like '%WIP 1%' then rejected:=true;else raise;end if;end;
 if not rejected then raise exception 'WIP 1 overrun accepted';end if;
 rejected:=false;
 begin
  perform public.mes2_test_glue_apply(jsonb_build_array(jsonb_build_object('op','entry.insert','data',g||jsonb_build_object('id',gen_random_uuid(),'produced',31))));
 exception when others then if sqlerrm like '%WIP 2%' then rejected:=true;else raise;end if;end;
 if not rejected then raise exception 'WIP 2 overrun accepted';end if;
 rejected:=false;
 begin
  update mes2_test.bobina_entries set produced=50 where id=bid;
  set constraints all immediate;
 exception when others then if sqlerrm like '%Stan Bobiny%' then rejected:=true;else raise;end if;end;
 if not rejected then raise exception 'Bobina reduction accepted';end if;
 rejected:=false;
 begin
  perform public.mes2_test_packing_apply(jsonb_build_array(jsonb_build_object('op','entry.update','data',p||jsonb_build_object('packed',20))));
  set constraints all immediate;
 exception when others then if sqlerrm like '%Pakowanie nie może%' then rejected:=true;else raise;end if;end;
 if not rejected then raise exception 'Packing reduction accepted';end if;
 rejected:=false;
 begin
  perform public.mes2_test_delete_order(oid,'Test ochrony historii');
 exception when others then if sqlerrm like '%historię Pakowania%' then rejected:=true;else raise;end if;end;
 if not rejected then raise exception 'Downstream order deletion accepted';end if;
end $$;
rollback;
