begin;
select set_config('request.jwt.claim.sub',(select user_id::text from mes2_test.members where role='admin' and active limit 1),true);
do $$
declare oid uuid; p jsonb; a text; b text; c text; d text; resumed text;
begin
 select id into oid from mes2_test.bobina_orders where not closed and deleted_at is null limit 1;
 if oid is null then raise exception 'Brak otwartego zlecenia do testu';end if;
 p:=jsonb_build_object('order_id',oid,'day','2099-12-20','machine','TEST-NUM-A','shift',1,'produced',1,'waste',0,'done',false,'capacity',60,'roll_length',6,'paper','TEST','downtime_minutes',0);
 a:=public.mes2_test_add_bobina_entry(p);
 b:=public.mes2_test_add_bobina_entry(p);
 c:=public.mes2_test_add_bobina_entry(p||'{"machine":"TEST-NUM-B"}'::jsonb);
 d:=public.mes2_test_add_bobina_entry(p||'{"day":"2099-12-21"}'::jsonb);
 resumed:=public.mes2_test_add_bobina_entry(p,a);
 if right(a,2)<>'|1' or right(b,2)<>'|2' or right(c,2)<>'|1' or right(d,2)<>'|1' or resumed<>a then raise exception 'Nieprawidłowa numeracja';end if;
end $$;
rollback;
