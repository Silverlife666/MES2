-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Wyłącznie emburn-mes2-test. Nie stosować na produkcji.
begin;
do $$ begin if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Brak flagi izolacji'; end if; end $$;
alter table mes2.bobina_entries
  add column waste_reason text not null default '',
  add column down_reason text not null default '',
  add column notes text not null default '';
create or replace view public.mes2_entries with (security_invoker=true) as
  select id,order_id,employee_id,day,machine,shift,produced,downtime_minutes,created_at,paper,capacity,roll_length,bobbin,remaining,done,waste,waste_reason,down_reason,notes
  from mes2.bobina_entries;
revoke insert on mes2.bobina_entries,public.mes2_entries from authenticated;
grant insert(order_id,day,machine,shift,produced,downtime_minutes,paper,capacity,roll_length,bobbin,remaining,done,waste,waste_reason,down_reason,notes) on mes2.bobina_entries to authenticated;
grant insert(order_id,day,machine,shift,produced,downtime_minutes,paper,capacity,roll_length,bobbin,remaining,done,waste,waste_reason,down_reason,notes) on public.mes2_entries to authenticated;
notify pgrst,'reload schema';
commit;
