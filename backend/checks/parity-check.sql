-- Uruchamiać wyłącznie w projekcie testowym. Wszystkie dane próbne są wycofywane.
begin;
do $$ declare a uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); o uuid; b uuid; r jsonb; p jsonb; n text:='parity-'||gen_random_uuid();begin
 insert into auth.users(id,email) values(a,'audit-admin-'||a||'@example.com'),(u,'audit-user-'||u||'@example.com');
 insert into mes2_test.members(user_id,role,active) values(a,'admin',true),(u,'operator',true);
 insert into mes2_test.bobina_orders(name,target,paper,capacity,roll_length,created_by) values(n,100,'test',600,6,a) returning id into o;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.mes2_test_publish_card(n,jsonb_build_object('items',jsonb_build_array(jsonb_build_object('product_name','Test'))));
 if not exists(select 1 from jsonb_array_elements(public.mes2_test_planned_cards()) x where x->>'number'=n) then raise exception 'Brak planu';end if;
 perform public.mes2_test_order_report(o,current_date,current_date);
 r:=public.mes2_test_backup_action('create',null);b:=(r->>'id')::uuid;
 delete from mes2_test.bobina_orders where id=o;
 r:=public.mes2_test_backup_action('restore_missing',b);
 if not exists(select 1 from mes2_test.bobina_orders where id=o) then raise exception 'Nie przywrócono zlecenia';end if;
 select payload into p from mes2_test.schedule_state where id=1;
 p:=coalesce(p,'{"employees":[],"assignments":[]}'::jsonb);
 p:=jsonb_set(p,'{assignments}',coalesce(p->'assignments','[]')||jsonb_build_array(jsonb_build_object('id',n,'employee','audit-user-'||u||'@example.com','task',n,'date',current_date)));
 insert into mes2_test.schedule_state(id,payload,updated_at,updated_by) values(1,p,now(),a) on conflict(id) do update set payload=excluded.payload,updated_at=excluded.updated_at,updated_by=excluded.updated_by;
 perform set_config('request.jwt.claim.sub',u::text,true);
 if not exists(select 1 from jsonb_array_elements(public.mes2_test_inbox(false)) x where x->>'message' like '%'||n||'%') then raise exception 'Brak powiadomienia';end if;
end $$;
rollback;
