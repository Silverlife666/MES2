-- Test izolowany. Wszystkie dane testowe są wycofywane.
begin;
create temporary table pack_fixture(role_name text,uid uuid,oid uuid) on commit drop;
grant select on pack_fixture to authenticated;
do $$ declare u uuid;o uuid;r text;begin
 foreach r in array array['admin','owner','operator'] loop
  u:=gen_random_uuid();insert into auth.users(id,email) values(u,'packing-check-'||u||'@example.com');
  insert into mes2_test.members(user_id,role,active) values(u,r,true);
  insert into mes2_test.bobina_orders(name,target,paper,capacity,roll_length,created_by) values('packing-check-'||u,100,'test',600,6,u) returning id into o;
  insert into mes2_test.bobina_entries(order_id,employee_id,day,machine,shift,produced) values(o,u,current_date,'check',1,100);
  insert into pack_fixture values(r,u,o);
 end loop;
end $$;
set local role authenticated;
do $$ declare f record;eid uuid;payload jsonb;s jsonb;begin
 for f in select * from pack_fixture loop
  perform set_config('request.jwt.claim.sub',f.uid::text,true);
  s:=public.mes2_test_packing_snapshot();
  if not exists(select 1 from jsonb_array_elements(s->'orders') x where x->>'id'=f.oid::text and (x->>'produced')::int=100) then raise exception 'Brak salda Bobiny';end if;
  eid:=gen_random_uuid();payload:=jsonb_build_object('id',eid,'orderId',f.oid,'date',current_date,'shift','1','packed',60,'shortage',5,'cartonWaste',2,'hours',8,'down',0,'employees',jsonb_build_array('check'));
  perform public.mes2_test_packing_apply(jsonb_build_array(jsonb_build_object('op','entry.insert','data',payload)));
  s:=public.mes2_test_packing_snapshot();
  if (s->'balances'->f.oid::text->>'packed')::int<>60 then raise exception 'Błędne saldo pakowania';end if;
  begin
   perform public.mes2_test_packing_apply(jsonb_build_array(jsonb_build_object('op','entry.insert','data',payload||jsonb_build_object('id',gen_random_uuid(),'packed',100))));
   raise exception 'Przekroczono WIP bez błędu';
  exception when others then if sqlerrm not like 'Przekroczono dostępny stan WIP 1%' then raise;end if;end;
  if f.role_name='operator' then
   begin
    perform public.mes2_test_packing_apply(jsonb_build_array(jsonb_build_object('op','entry.update','data',payload)));
    raise exception 'Operator zmienił wpis';
   exception when insufficient_privilege then null;end;
  else
   perform public.mes2_test_packing_apply(jsonb_build_array(jsonb_build_object('op','entry.update','data',payload||jsonb_build_object('packed',50))));
  end if;
 end loop;
end $$;
rollback;
