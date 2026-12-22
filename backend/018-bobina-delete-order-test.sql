-- Wyłącznie odizolowany projekt testowy. Usunięcie zachowuje historię produkcji.
begin;
alter table mes2_test.bobina_orders add column if not exists deleted_at timestamptz;
create or replace view public.mes2_test_orders with (security_invoker=true) as
 select id,name,target,created_at,created_by,paper,capacity,roll_length,closed,due,deleted_at from mes2_test.bobina_orders;
create or replace function public.mes2_test_delete_order(p_id uuid,p_reason text)
returns void language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
declare previous mes2_test.bobina_orders%rowtype;
begin
 if not mes2_test.has_permission('bobina.order.manage') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_reason is null or length(trim(p_reason)) not between 1 and 500 then raise exception 'Podaj powód usunięcia';end if;
 select * into previous from mes2_test.bobina_orders where id=p_id for update;
 if not found or previous.deleted_at is not null then raise exception 'Nie znaleziono aktywnego zlecenia';end if;
 update mes2_test.bobina_orders set deleted_at=now(),closed=true where id=p_id;
 insert into mes2_test.order_audit(actor,order_id,reason,before_data,after_data)
 values(auth.uid(),p_id,trim(p_reason),to_jsonb(previous),(select to_jsonb(o) from mes2_test.bobina_orders o where o.id=p_id));
end $$;
revoke all on function public.mes2_test_delete_order(uuid,text) from public,anon;
grant execute on function public.mes2_test_delete_order(uuid,text) to authenticated;
create or replace function mes2_test.guard_deleted_bobina_order()
returns trigger language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
begin
 if exists(select 1 from mes2_test.bobina_orders where id=new.order_id and deleted_at is not null) then
  raise exception 'Zlecenie zostało usunięte z listy aktywnych';
 end if;
 return new;
end $$;
drop trigger if exists guard_deleted_order on mes2_test.bobina_entries;
create trigger guard_deleted_order before insert on mes2_test.bobina_entries for each row execute function mes2_test.guard_deleted_bobina_order();
revoke all on function mes2_test.guard_deleted_bobina_order() from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
