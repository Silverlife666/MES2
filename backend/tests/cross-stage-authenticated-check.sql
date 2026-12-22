-- Integracja przez role authenticated, bez trwałych zapisów.
begin;
create temporary table flow_fixture(role_name text,uid uuid,oid uuid) on commit drop;
grant select on flow_fixture to authenticated;
do $$ declare r text; u uuid; o uuid; begin
 foreach r in array array['admin','owner','operator'] loop
  u:=gen_random_uuid();insert into auth.users(id) values(u);
  insert into mes2_test.members(user_id,role,active) values(u,r,true);
  insert into mes2_test.bobina_orders(name,target,paper,capacity,roll_length,created_by)
   values('__flow_check__',100,'test',600,6,u) returning id into o;
  insert into mes2_test.bobina_entries(order_id,employee_id,day,machine,shift,produced) values(o,u,current_date,'test',1,100);
  insert into flow_fixture values(r,u,o);
 end loop;
end $$;
set local role authenticated;
do $$ declare f record; p jsonb; g jsonb; a jsonb; b jsonb; oid uuid; denied boolean; begin
 for f in select * from flow_fixture loop
  perform set_config('request.jwt.claim.sub',f.uid::text,true);
  oid:=f.oid;
  if mes2_test.has_permission('module.pakowanie.access') then
   p:=public.mes2_test_packing_snapshot();
   if not exists(select 1 from jsonb_array_elements(p->'orders') x where x->>'id'=oid::text and (x->>'produced')::int=100) then raise exception 'Bobina → Pakowanie: %',f.role_name;end if;
   if mes2_test.has_permission('pakowanie.entry.add') then
    a:=jsonb_build_object('id',gen_random_uuid(),'orderId',oid,'date',current_date,'shift','1','packed',70,'shortage',5,'cartonWaste',2,'hours',1,'down',0,'employees',jsonb_build_array('Test'));
    perform public.mes2_test_packing_apply(jsonb_build_array(jsonb_build_object('op','entry.insert','data',a)));
    denied:=false;
    begin
     perform public.mes2_test_packing_apply(jsonb_build_array(jsonb_build_object('op','entry.insert','data',a||jsonb_build_object('id',gen_random_uuid(),'packed',40))));
    exception when others then if sqlerrm like '%WIP 1%' then denied:=true;else raise;end if;end;
    if not denied then raise exception 'WIP 1 exceeded: %',f.role_name;end if;
   end if;
  end if;
  if mes2_test.has_permission('module.klejenie.access') then
   g:=public.mes2_test_glue_snapshot();
   if mes2_test.has_permission('pakowanie.entry.add') and not exists(select 1 from jsonb_array_elements(g->'orders') x where x->>'id'=oid::text and (x->>'packed')::int=70 and (x->>'shortage')::int=5) then raise exception 'Pakowanie → Klejenie: %',f.role_name;end if;
   if mes2_test.has_permission('klejenie.entry.add') and mes2_test.has_permission('pakowanie.entry.add') then
    b:=jsonb_build_object('id',gen_random_uuid(),'orderId',oid,'date',current_date,'shift','1','people',1,'employees',jsonb_build_array('Test'),'hours',1,'down',0,'produced',40,'wasteWrappers',1,'wasteCartons',0,'wasteFilters',0,'wasteDisplay',0);
    perform public.mes2_test_glue_apply(jsonb_build_array(jsonb_build_object('op','entry.insert','data',b)));
    g:=public.mes2_test_glue_snapshot();
    if not exists(select 1 from jsonb_array_elements(g->'orders') x where x->>'id'=oid::text and (x->>'glued')::int=40 and (x->>'wasteWrappers')::int=1) then raise exception 'Klejenie balance: %',f.role_name;end if;
    denied:=false;
    begin
     perform public.mes2_test_glue_apply(jsonb_build_array(jsonb_build_object('op','entry.insert','data',b||jsonb_build_object('id',gen_random_uuid(),'produced',31))));
    exception when others then if sqlerrm like '%WIP 2%' then denied:=true;else raise;end if;end;
    if not denied then raise exception 'WIP 2 exceeded: %',f.role_name;end if;
    if mes2_test.has_permission('pakowanie.corrections.add') and mes2_test.has_permission('klejenie.corrections.add') then
     perform public.mes2_test_packing_apply(jsonb_build_array(jsonb_build_object('op','correction.insert','data',
      jsonb_build_object('id',gen_random_uuid(),'orderId',oid,'field','packed','delta',5,'reason','Test'))));
     perform public.mes2_test_glue_apply(jsonb_build_array(jsonb_build_object('op','correction.insert','data',
      jsonb_build_object('id',gen_random_uuid(),'orderId',oid,'field','produced','delta',5,'reason','Test'))));
     g:=public.mes2_test_glue_snapshot();
     if not exists(select 1 from jsonb_array_elements(g->'orders') x where x->>'id'=oid::text and (x->>'packed')::int=75 and (x->>'glued')::int=45) then raise exception 'Correction balance: %',f.role_name;end if;
    end if;
   end if;
  end if;
 end loop;
end $$;
set constraints all immediate;
rollback;
