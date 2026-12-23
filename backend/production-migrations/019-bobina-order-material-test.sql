-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Wyłącznie odizolowany projekt testowy MES2.
begin;
create or replace function public.mes2_update_order_material(p_id uuid,p_paper text,p_capacity numeric,p_length numeric,p_closed boolean,p_reason text)
returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare previous mes2.bobina_orders%rowtype;
begin
 if not mes2.has_permission('bobina.order.manage') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_capacity is null or p_length is null or p_capacity<0 or p_length<0 or (p_capacity>0 and p_length>p_capacity) then raise exception 'Sprawdź pojemność i długość';end if;
 select * into previous from mes2.bobina_orders where id=p_id for update;
 if not found or previous.deleted_at is not null then raise exception 'Nie znaleziono aktywnego zlecenia';end if;
 perform public.mes2_update_order(p_id,previous.name,previous.target,previous.due,p_closed,p_reason);
 update mes2.bobina_orders set paper=coalesce(trim(p_paper),''),capacity=p_capacity,roll_length=p_length where id=p_id;
 insert into mes2.order_audit(actor,order_id,reason,before_data,after_data)
 values(auth.uid(),p_id,trim(p_reason),(select to_jsonb(previous)),(select to_jsonb(o) from mes2.bobina_orders o where o.id=p_id));
end $$;
revoke all on function public.mes2_update_order_material(uuid,text,numeric,numeric,boolean,text) from public,anon;
grant execute on function public.mes2_update_order_material(uuid,text,numeric,numeric,boolean,text) to authenticated;
notify pgrst,'reload schema';
commit;
