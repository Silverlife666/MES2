-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Wyłącznie emburn-mes2-test. Nie stosować w produkcji.
begin;
do $$ begin if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Brak flagi izolacji'; end if; end $$;
alter table mes2.bobina_orders add column paper text not null default '', add column capacity numeric not null default 0 check(capacity>=0), add column roll_length numeric not null default 0 check(roll_length>=0), add column closed boolean not null default false;
alter table mes2.bobina_entries add column paper text not null default '', add column capacity numeric not null default 0 check(capacity>=0), add column roll_length numeric not null default 0 check(roll_length>=0), add column bobbin text not null default '', add column remaining numeric not null default 0 check(remaining>=0), add column done boolean not null default false, add column waste integer not null default 0 check(waste>=0);
create or replace view public.mes2_orders with (security_invoker=true) as select id,name,target,created_at,created_by,paper,capacity,roll_length,closed from mes2.bobina_orders;
create or replace view public.mes2_entries with (security_invoker=true) as select id,order_id,employee_id,day,machine,shift,produced,downtime_minutes,created_at,paper,capacity,roll_length,bobbin,remaining,done,waste from mes2.bobina_entries;
revoke insert on mes2.bobina_orders,mes2.bobina_entries,mes2.bobina_stock,mes2.bobina_corrections,mes2.bobina_shifts from authenticated;
grant insert(name,target,paper,capacity,roll_length,closed) on mes2.bobina_orders to authenticated;
grant insert(order_id,day,machine,shift,produced,downtime_minutes,paper,capacity,roll_length,bobbin,remaining,done,waste) on mes2.bobina_entries to authenticated;
grant insert(paper,capacity,quantity) on mes2.bobina_stock to authenticated;
grant insert(order_id,delta,reason) on mes2.bobina_corrections to authenticated;
grant insert(day,shift,machine,hours) on mes2.bobina_shifts to authenticated;
revoke insert on public.mes2_orders,public.mes2_entries,public.mes2_stock,public.mes2_corrections,public.mes2_shifts from authenticated;
grant insert(name,target,paper,capacity,roll_length,closed) on public.mes2_orders to authenticated;
grant insert(order_id,day,machine,shift,produced,downtime_minutes,paper,capacity,roll_length,bobbin,remaining,done,waste) on public.mes2_entries to authenticated;
grant insert(paper,capacity,quantity) on public.mes2_stock to authenticated;
grant insert(order_id,delta,reason) on public.mes2_corrections to authenticated;
grant insert(day,shift,machine,hours) on public.mes2_shifts to authenticated;
notify pgrst,'reload schema';
commit;
