-- Wyłącznie baza testowa. Wszystkie zmiany na istniejących danych są wycofywane.
begin;
create temporary table history_cases(kind text,id uuid,produced integer,waste integer,done boolean) on commit drop;
create temporary table history_admin(id uuid) on commit drop;
grant select on history_cases,history_admin to authenticated;
insert into history_cases select 'legacy',id,produced,waste,done from mes2_test.bobina_entries where capacity<=0 or roll_length<=0 limit 1;
insert into history_cases select 'older',e.id,e.produced,e.waste,e.done from mes2_test.bobina_entries e
 where coalesce(e.bobbin,'')<>'' and e.capacity>0 and e.roll_length>0
 and exists(select 1 from mes2_test.bobina_entries n where n.order_id=e.order_id and n.bobbin=e.bobbin and (n.created_at,n.id)>(e.created_at,e.id))
 and (select sum(n.produced) from mes2_test.bobina_entries n where n.order_id=e.order_id and n.bobbin=e.bobbin)<=floor(e.capacity/e.roll_length) limit 1;
do $$ declare u uuid:=gen_random_uuid(); begin
 insert into auth.users(id) values(u);
 insert into mes2_test.members(user_id,role,active) values(u,'admin',true);
 insert into history_admin values(u);
end $$;
set local role authenticated;
do $$ declare u uuid; r record; begin
 select id into u from history_admin;perform set_config('request.jwt.claim.sub',u::text,true);
 for r in select * from history_cases loop
  perform public.mes2_test_update_entry(r.id,r.produced,r.waste,r.done,'Kontrola transakcyjna');
  perform public.mes2_test_delete_entry(r.id,'Kontrola transakcyjna');
 end loop;
end $$;
select kind,count(*) from history_cases group by kind;
rollback;
