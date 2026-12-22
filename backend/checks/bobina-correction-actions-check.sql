-- Test transakcyjny. Wszystkie dane testu są wycofywane.
begin;
do $$
declare u uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); e uuid:=gen_random_uuid(); c uuid; n bigint;
begin
 insert into auth.users(id) values(u);
 insert into mes2_test.members(user_id,role,active) values(u,'admin',true);
 perform set_config('request.jwt.claim.sub',u::text,true);
 insert into mes2_test.bobina_orders(id,name,target,created_by) values(a,'Kontrola A',100,u),(b,'Kontrola B',100,u);
 insert into mes2_test.bobina_entries(id,order_id,employee_id,day,machine,shift,produced) values(e,a,u,current_date,'Kontrola',1,10);
 perform public.mes2_test_correction_action('count',a,null,5,'Inwentaryzacja','',null);
 begin
  perform public.mes2_test_delete_entry_balanced(e,'Kontrola',false);
  raise exception 'Oczekiwano blokady';
 exception when others then
  if sqlerrm='Oczekiwano blokady' then raise; end if;
 end;
 perform public.mes2_test_delete_entry_balanced(e,'Kontrola',true);
 select coalesce(sum(delta),0) into n from mes2_test.bobina_corrections where order_id=a;
 if n<>0 then raise exception 'Nieprawidłowy bilans po usunięciu: %',n; end if;
 perform public.mes2_test_correction_action('count',a,null,20,'Inwentaryzacja','',null);
 perform public.mes2_test_correction_action('transfer',a,b,4,'Transfer','',null);
 select id into c from mes2_test.bobina_corrections where order_id=b and transfer_id is not null;
 if c is null then raise exception 'Brak transferu'; end if;
 perform public.mes2_test_correction_action('undo',null,null,null,'Kontrola','',c);
 if exists(select 1 from mes2_test.bobina_corrections where id=c) then raise exception 'Transfer nie został cofnięty'; end if;
end $$;
rollback;