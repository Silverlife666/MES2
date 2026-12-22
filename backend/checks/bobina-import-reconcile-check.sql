-- Kontrola ponownego importu po usunięciu danych. Wszystko jest wycofywane.
begin;
do $$
declare u uuid:=gen_random_uuid(); old_id uuid:=gen_random_uuid(); a jsonb; m jsonb; r jsonb; n text:='Kontrola-'||gen_random_uuid()::text; suffix text:=gen_random_uuid()::text;
begin
 insert into auth.users(id) values(u);
 insert into mes2_test.members(user_id,role,active) values(u,'admin',true);
 perform set_config('request.jwt.claim.sub',u::text,true);
 insert into mes2_test.bobina_orders(id,name,target,created_by,deleted_at) values(old_id,n,100,u,now());
 insert into mes2_test.bobina_import_sources(source_key,source_kind,imported_by) values('entry:'||suffix,'entry',u),('corr:'||suffix,'correction',u),('shift:'||suffix,'shift',u);
 a:=jsonb_build_object('orders',jsonb_build_array(jsonb_build_object('name',n,'target',100)),
 'entries',jsonb_build_array(
 jsonb_build_object('kind','entry','uid',suffix,'order',n,'employee','Test','date','2026-01-01','machine','Test','shift',1,'produced',10),
 jsonb_build_object('kind','corr','uid',suffix,'corr_field','produced','order',n,'corr_cnt',8,'corr_sys',10,'corr_reason','Test'),
 jsonb_build_object('kind','shift','uid',suffix,'employee','Test','date','2026-01-01','machine','Test','shift',1,'hours',8)));
 m:=jsonb_build_object('Test',u::text);
 r:=public.mes2_test_import_bobina_archive(a,m);
 if (r->>'entries')::int<>1 or (r->>'corrections')::int<>1 or (r->>'shifts')::int<>1 then raise exception 'Pierwszy import: %',r; end if;
 r:=public.mes2_test_import_bobina_archive(a,m);
 if (r->>'entries')::int<>0 or (r->>'corrections')::int<>0 or (r->>'shifts')::int<>0 or (r->>'skipped')::int<>3 then raise exception 'Drugi import: %',r; end if;
end $$;
rollback;