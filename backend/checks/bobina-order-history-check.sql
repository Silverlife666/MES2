-- Tylko projekt testowy. Wszystkie rekordy kontrolne są wycofywane.
begin;
do $$
declare admin_id uuid; operator_id uuid; active_id uuid; fixture_name text:='order-check-'||gen_random_uuid(); denied boolean:=false;
begin
 select user_id into admin_id from mes2_test.members where role='admin' and active limit 1;
 select user_id into operator_id from mes2_test.members where role='operator' and active limit 1;
 if admin_id is null or operator_id is null then raise exception 'Brak kont testowych';end if;
 perform set_config('request.jwt.claim.sub',admin_id::text,true);
 insert into mes2_test.bobina_orders(name,target,created_by,closed,deleted_at) values(fixture_name,10,admin_id,true,now());
 insert into mes2_test.bobina_orders(name,target,created_by) values(fixture_name,10,admin_id) returning id into active_id;
 perform public.mes2_test_update_order(active_id,fixture_name,20,null,false,'Kontrola edycji');
 if not exists(select 1 from mes2_test.bobina_orders where id=active_id and target=20) then raise exception 'Edycja nie zapisana';end if;
 perform public.mes2_test_update_order(active_id,fixture_name,20,null,true,'Kontrola zamknięcia');
 if not exists(select 1 from mes2_test.bobina_orders where id=active_id and closed) then raise exception 'Zamknięcie nie zapisane';end if;
 perform public.mes2_test_update_order(active_id,fixture_name,20,null,false,'Kontrola otwarcia');
 perform set_config('request.jwt.claim.sub',operator_id::text,true);
 begin
  perform public.mes2_test_update_order(active_id,fixture_name,30,null,false,'Kontrola operatora');
 exception when insufficient_privilege then denied:=true;
 end;
 if not denied then raise exception 'Operator uzyskał niedozwoloną edycję';end if;
end $$;
rollback;