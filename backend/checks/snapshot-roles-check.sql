begin;
create temporary table audit_users(uid uuid,role_name text) on commit drop;
create temporary table audit_results(role_name text,module text,result text) on commit drop;
grant select on audit_users to authenticated;
grant select,insert on audit_results to authenticated;
do $$ declare u uuid;r text;begin
 foreach r in array array['admin','owner','operator'] loop
 u:=gen_random_uuid();insert into auth.users(id,email) values(u,'audit-'||u||'@example.com');
 insert into mes2_test.members(user_id,role,active) values(u,r,true);
 insert into audit_users values(u,r);
 end loop;
end $$;
set local role authenticated;
do $$ declare u record;t record;begin
 for u in select * from audit_users loop
 perform set_config('request.jwt.claim.sub',u.uid::text,true);
 for t in select * from (values
 ('Bobina','module.bobina.access','select public.mes2_test_production_revision(''bobina'')'),
 ('Pakowanie','module.pakowanie.access','select public.mes2_test_packing_snapshot()'),
 ('Klejenie','module.klejenie.access','select public.mes2_test_glue_snapshot()'),
 ('Hala','module.hala.access','select public.mes2_test_hall_snapshot()'),
 ('Karta pracy','module.karta.access','select public.mes2_test_card_snapshot()'),
 ('ATM','module.atm.access','select public.mes2_test_atm_snapshot()'),
 ('Plan produkcji','module.harmonogram.access','select public.mes2_test_schedule_snapshot()'),
 ('Harmonogram Biuro','module.dostawy.access','select public.mes2_test_office_snapshot()'),
 ('Packing List','module.packing-list.access','select public.mes2_test_packing_list_snapshot()'),
 ('Zamówienia','module.zamowienia.access','select public.mes2_test_document_snapshot(''zamowienia'')'),
 ('TDS','module.tds.access','select public.mes2_test_document_snapshot(''tds'')'),
 ('PPWR','module.ppwr.access','select public.mes2_test_ppwr_snapshot()')
 ) v(module,permission,query) loop
 begin execute t.query;insert into audit_results values(u.role_name,t.module,'OK');
 exception when insufficient_privilege then insert into audit_results values(u.role_name,t.module,'DENIED');
 when others then insert into audit_results values(u.role_name,t.module,sqlstate||' '||sqlerrm);end;
 end loop;
 end loop;
end $$;
select * from audit_results order by module,role_name;
rollback;
