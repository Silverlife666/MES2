-- Run only against the isolated test project. All fixtures and writes roll back.
begin;
create temporary table bobina_check(role_name text,operation text,result text) on commit drop;
grant insert,select on bobina_check to authenticated;
create temporary table bobina_fixtures(role_name text,user_id uuid) on commit drop;
grant select on bobina_fixtures to authenticated;
create temporary table bobina_order_fixture(id uuid) on commit drop;
grant select on bobina_order_fixture to authenticated;
do $$ declare r text; u uuid; begin
 foreach r in array array['admin','owner','operator'] loop
  u:=gen_random_uuid(); insert into auth.users(id) values(u);
  insert into mes2_test.members(user_id,role,active) values(u,r,true) on conflict(user_id) do update set role=r,active=true;
  insert into bobina_fixtures values(r,u);
 end loop;
 insert into mes2_test.bobina_orders(name,target,paper,capacity,roll_length,created_by) values('check-'||gen_random_uuid(),100,'test',100,1,u) returning id into u;
 insert into bobina_order_fixture values(u);
end $$;
set local role authenticated;
do $$ declare r text; u uuid; o uuid; entry_id uuid; begin
 select id into o from bobina_order_fixture;
 foreach r in array array['admin','owner','operator'] loop
  select user_id into u from bobina_fixtures where role_name=r;
  perform set_config('request.jwt.claim.sub',u::text,true);
  begin perform public.mes2_test_bobina_settings(); insert into bobina_check values(r,'settings','OK'); exception when others then insert into bobina_check values(r,'settings',SQLERRM); end;
  begin perform public.mes2_test_create_order('check-'||u,100,'test',100,1,null); insert into bobina_check values(r,'create order','OK'); exception when others then insert into bobina_check values(r,'create order',SQLERRM); end;
  begin perform public.mes2_test_update_order(o,'check-'||o,101,null,false,'check'); insert into bobina_check values(r,'edit order','OK'); exception when others then insert into bobina_check values(r,'edit order',SQLERRM); end;
  begin insert into public.mes2_test_corrections(order_id,delta,reason) values(o,1,'check'); insert into bobina_check values(r,'correction','OK'); exception when others then insert into bobina_check values(r,'correction',SQLERRM); end;
  begin insert into public.mes2_test_shifts(day,shift,machine,hours) values(current_date,1,'check',8); insert into bobina_check values(r,'add shift','OK'); exception when others then insert into bobina_check values(r,'add shift',SQLERRM); end;
  begin perform public.mes2_test_save_bobina_config('{"machines":[],"shift":"1"}'::jsonb); insert into bobina_check values(r,'save config','OK'); exception when others then insert into bobina_check values(r,'save config',SQLERRM); end;
  begin insert into public.mes2_test_entries(order_id,day,machine,shift,produced,paper,capacity,roll_length,bobbin,remaining,done,waste,downtime_minutes,waste_reason,down_reason,notes) values(o,current_date,'check',1,10,'test',100,1,u::text,90,false,0,0,'','','') returning id into entry_id; insert into bobina_check values(r,'add entry','OK'); exception when others then insert into bobina_check values(r,'add entry',SQLERRM); entry_id:=null; end;
  if entry_id is not null then
   begin perform public.mes2_test_update_entry(entry_id,11,0,false,'check'); insert into bobina_check values(r,'edit entry','OK'); exception when others then insert into bobina_check values(r,'edit entry',SQLERRM); end;
   begin perform public.mes2_test_delete_entry(entry_id,'check'); insert into bobina_check values(r,'delete entry','OK'); exception when others then insert into bobina_check values(r,'delete entry',SQLERRM); end;
  end if;
  begin insert into public.mes2_test_stock(paper,capacity,quantity) values('check',100,1); insert into bobina_check values(r,'stock','OK'); exception when others then insert into bobina_check values(r,'stock',SQLERRM); end;
  begin perform public.mes2_test_save_bobina_plan('{}'::jsonb); insert into bobina_check values(r,'save plan','OK'); exception when others then insert into bobina_check values(r,'save plan',SQLERRM); end;
 end loop;
end $$;
do $$ begin
 if (select count(*) from bobina_check)<>33 then raise exception 'Niepełny zestaw testów Bobiny'; end if;
 if exists(select 1 from bobina_check where (role_name in ('admin','owner') and result<>'OK')
 or (role_name='operator' and operation in ('settings','add shift','add entry') and result<>'OK')
 or (role_name='operator' and operation not in ('settings','add shift','add entry') and result='OK'))
 then raise exception 'Nieoczekiwany wynik uprawnień Bobiny'; end if;
end $$;
select * from bobina_check;
rollback;
