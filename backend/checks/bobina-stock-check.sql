begin;
do $$
declare u uuid:=gen_random_uuid(); p text:='Kontrola-'||gen_random_uuid()::text; q integer;
begin
 insert into auth.users(id) values(u);
 insert into mes2_test.members(user_id,role,active) values(u,'admin',true);
 perform set_config('request.jwt.claim.sub',u::text,true);
 perform public.mes2_test_save_stock(p,1000,3,'count');
 perform public.mes2_test_save_stock(p,1000,2,'delivery');
 select quantity into q from mes2_test.bobina_stock where paper=p order by created_at desc,id desc limit 1;
 -- W transakcji now() ma stałą wartość, więc sprawdzamy zapis wyniku bez sortowania po czasie.
 if not exists(select 1 from mes2_test.bobina_stock where paper=p and quantity=5) then raise exception 'Dostawa nie zwiększyła stanu'; end if;
 begin
  perform public.mes2_test_save_stock(p,1000,0,'delivery');
  raise exception 'Oczekiwano odmowy';
 exception when others then if sqlerrm='Oczekiwano odmowy' then raise; end if;
 end;
end $$;
rollback;