-- Wyłącznie baza testowa; wszystkie zmiany są wycofywane.
begin;
create temporary table action_cases(role_name text,user_id uuid,order_id uuid) on commit drop;
grant select on action_cases to authenticated;
do $$ declare r text; u uuid; o uuid; begin
 foreach r in array array['admin','owner','operator'] loop
  u:=gen_random_uuid();insert into auth.users(id) values(u);
  insert into mes2_test.members(user_id,role,active) values(u,r,true);
  insert into mes2_test.bobina_orders(name,target,paper,capacity,roll_length,created_by) values('check-'||u,100,'test',100,1,u) returning id into o;
  insert into action_cases values(r,u,o);
 end loop;
end $$;
set local role authenticated;
do $$ declare r record; denied boolean; begin
 for r in select * from action_cases loop
  perform set_config('request.jwt.claim.sub',r.user_id::text,true);
  if r.role_name in ('admin','owner') then
   perform public.mes2_test_update_order_material(r.order_id,'Papier testowy',100,2,false,'Kontrola materiału');
  end if;
  denied:=false;
  begin perform public.mes2_test_delete_order(r.order_id,'Kontrola'); exception when insufficient_privilege then denied:=true; end;
  if denied<>(r.role_name='operator') then raise exception 'Nieprawidłowe uprawnienia usuwania';end if;
 end loop;
end $$;
reset role;
do $$ begin
 if exists(select 1 from action_cases c join mes2_test.bobina_orders o on o.id=c.order_id where (o.deleted_at is not null)<>(c.role_name<>'operator')) then raise exception 'Nieprawidłowy stan zleceń';end if;
end $$;
select role_name,'OK' as result from action_cases;
rollback;
