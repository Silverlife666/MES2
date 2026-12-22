-- Wyłącznie izolowany projekt testowy. Dane i konta są wycofywane.
begin;
create temporary table audit_fixture(uid uuid,oid uuid) on commit drop;
grant select on audit_fixture to authenticated;
do $$ declare u uuid:=gen_random_uuid(); o uuid; begin
 insert into auth.users(id,email) values(u,'flow-audit-'||u||'@example.com');
 insert into mes2_test.members(user_id,role,active) values(u,'admin',true);
 insert into mes2_test.bobina_orders(name,target,paper,capacity,roll_length,created_by)
 values('flow-audit-'||u,100,'test',600,6,u) returning id into o;
 insert into mes2_test.bobina_entries(order_id,employee_id,day,machine,shift,produced) values(o,u,current_date,'check',1,100);
 insert into audit_fixture values(u,o);
end $$;
set local role authenticated;
do $$ declare f record; s jsonb; d jsonb; begin
 select * into f from audit_fixture;
 perform set_config('request.jwt.claim.sub',f.uid::text,true);
 d:=jsonb_build_object('id',gen_random_uuid(),'orderId',f.oid,'date',current_date,'shift','1','packed',60,'shortage',5,'cartonWaste',2,'hours',8,'down',0,'employees',jsonb_build_array('check'));
 perform public.mes2_test_packing_apply(jsonb_build_array(jsonb_build_object('op','entry.insert','data',d)));
 s:=public.mes2_test_glue_snapshot();
 if not exists(select 1 from jsonb_array_elements(s->'orders') x where x->>'id'=f.oid::text and (x->>'produced')::int=100 and (x->>'packed')::int=60 and (x->>'shortage')::int=5) then raise exception 'Niezgodność Bobina → Pakowanie → Klejenie';end if;
 d:=jsonb_build_object('id',gen_random_uuid(),'orderId',f.oid,'date',current_date,'shift','1','people',1,'employees',jsonb_build_array('check'),'hours',8,'down',0,'produced',40);
 perform public.mes2_test_glue_apply(jsonb_build_array(jsonb_build_object('op','entry.insert','data',d)));
 s:=public.mes2_test_hall_snapshot();
 if not exists(select 1 from jsonb_array_elements(s->'orders') x where x->>'id'=f.oid::text and (x->>'roll')::int=100 and (x->>'packed')::int=60 and (x->>'shortage')::int=5 and (x->>'glued')::int=40) then raise exception 'Niezgodność Hali';end if;
 begin
  perform public.mes2_test_glue_apply(jsonb_build_array(jsonb_build_object('op','entry.insert','data',d||jsonb_build_object('id',gen_random_uuid(),'produced',21))));
  raise exception 'Przekroczono WIP 2 bez odmowy';
 exception when others then if sqlerrm not like 'Przekroczono dostępne WIP 2%' then raise;end if;end;
end $$;
rollback;
