begin;
do $$
declare u uuid:=gen_random_uuid(); m text:='Kontrola-'||gen_random_uuid()::text; n integer;
begin
 insert into auth.users(id) values(u);
 insert into mes2_test.members(user_id,role,active) values(u,'admin',true);
 perform set_config('request.jwt.claim.sub',u::text,true);
 perform public.mes2_test_save_shift(current_date,1::smallint,m,4,false);
 perform public.mes2_test_save_shift(current_date,1::smallint,m,6,true);
 select count(*) into n from mes2_test.bobina_shifts where machine=m;
 if n<>1 then raise exception 'Powstał duplikat'; end if;
 if not exists(select 1 from mes2_test.bobina_shifts where machine=m and hours=6 and confirmed) then raise exception 'Nie zapisano czasu';end if;
end $$;
rollback;