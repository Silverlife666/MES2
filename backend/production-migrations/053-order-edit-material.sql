-- Zapis zlecenia i materiału w jednej transakcji.
begin;
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Brak zgody migracji';end if;
end $$;
create function public.mes2_update_order(p_id uuid,p_name text,p_target integer,p_due date,p_closed boolean,p_reason text,p_kind text,p_paper text,p_capacity numeric,p_length numeric)
returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare previous mes2.bobina_orders%rowtype;
begin
 if not mes2.has_permission('bobina.order.manage') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_capacity is null or p_length is null or p_capacity<0 or p_length<0 or (p_capacity>0 and p_length>p_capacity) then raise exception 'Sprawdź pojemność i długość';end if;
 select * into previous from mes2.bobina_orders where id=p_id for update;
 if not found or previous.deleted_at is not null then raise exception 'Nie znaleziono aktywnego zlecenia';end if;
 perform public.mes2_update_order(p_id,p_name,p_target,p_due,p_closed,p_reason,p_kind);
 if coalesce(previous.paper,'') is distinct from coalesce(trim(p_paper),'') or coalesce(previous.capacity,0)<>p_capacity or coalesce(previous.roll_length,0)<>p_length then
  perform public.mes2_update_order_material(p_id,p_paper,p_capacity,p_length,p_closed,p_reason);
 end if;
end $$;
revoke all on function public.mes2_update_order(uuid,text,integer,date,boolean,text,text,text,numeric,numeric) from public,anon;
grant execute on function public.mes2_update_order(uuid,text,integer,date,boolean,text,text,text,numeric,numeric) to authenticated;
notify pgrst,'reload schema';
commit;
