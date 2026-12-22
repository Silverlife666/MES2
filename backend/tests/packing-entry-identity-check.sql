begin;
select set_config('request.jwt.claim.sub',(select user_id::text from mes2_test.members where role='admin' and active limit 1),true);
do $$
declare oid uuid; ident uuid:=gen_random_uuid(); payload jsonb; actual mes2_test.packing_entries%rowtype;
begin
 select id into oid from mes2_test.bobina_orders where deleted_at is null limit 1;
 if oid is null then raise exception 'Brak zlecenia do testu';end if;
 payload:=jsonb_build_object('id',ident,'orderId',oid,'date',current_date,'shift','1','packed',0,'shortage',0,'cartonWaste',0,'hours',8,'down',0,'people',3,'employees',jsonb_build_array('nieprawidlowy'));
 perform public.mes2_test_packing_apply(jsonb_build_array(jsonb_build_object('op','entry.insert','data',payload)));
 select * into actual from mes2_test.packing_entries where id=ident;
 if actual.employee_id<>auth.uid() or (actual.data->>'people')::int<>1 or jsonb_array_length(actual.data->'employees')<>1 or actual.data->'employees'->>0 is distinct from (select email::text from auth.users where id=auth.uid()) then raise exception 'Nieprawidłowe przypisanie';end if;
 perform public.mes2_test_packing_apply(jsonb_build_array(jsonb_build_object('op','entry.update','data',payload)));
 select * into actual from mes2_test.packing_entries where id=ident;
 if (actual.data->>'people')::int<>1 or actual.data->'employees'->>0 is distinct from (select email::text from auth.users where id=auth.uid()) then raise exception 'Nieprawidłowa zmiana pracownika';end if;
end $$;
rollback;
