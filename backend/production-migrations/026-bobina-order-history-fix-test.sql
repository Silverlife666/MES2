-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Wyłącznie odizolowany projekt testowy MES2. Historyczne usunięte zlecenia nie blokują nazw.
begin;
create or replace function public.mes2_create_order(
 p_name text,p_target integer,p_paper text,p_capacity numeric,p_roll_length numeric,p_due date
) returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
begin
 if not mes2.has_permission('bobina.order.manage') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_name is null or length(trim(p_name)) not between 1 and 100 or p_target is null or p_target<1 or p_capacity is null or p_capacity<0 or p_roll_length is null or p_roll_length<0 then raise exception 'Sprawdź nazwę, cel i dane bobiny';end if;
 perform pg_advisory_xact_lock(617268421);
 if exists(select 1 from mes2.bobina_orders where deleted_at is null and lower(trim(name))=lower(trim(p_name))) then raise exception 'Zlecenie o tej nazwie już istnieje';end if;
 insert into mes2.bobina_orders(name,target,paper,capacity,roll_length,due,created_by) values(trim(p_name),p_target,coalesce(trim(p_paper),''),p_capacity,p_roll_length,p_due,auth.uid());
end $$;
create or replace function public.mes2_update_order(p_id uuid,p_name text,p_target integer,p_due date,p_closed boolean,p_reason text) returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare previous mes2.bobina_orders%rowtype;
begin
 if not mes2.has_permission('bobina.order.manage') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_id is null or p_name is null or length(trim(p_name)) not between 1 and 100 or p_target is null or p_target<1 or p_closed is null or p_reason is null or length(trim(p_reason)) not between 1 and 500 then raise exception 'Sprawdź nazwę, ilość, status zlecenia i powód zmiany';end if;
 select * into previous from mes2.bobina_orders where id=p_id for update;if not found or previous.deleted_at is not null then raise exception 'Nie znaleziono aktywnego zlecenia';end if;
 perform pg_advisory_xact_lock(617268421);
 if lower(trim(previous.name))<>lower(trim(p_name)) and exists(select 1 from mes2.bobina_orders where id<>p_id and deleted_at is null and lower(trim(name))=lower(trim(p_name))) then raise exception 'Zlecenie o tej nazwie już istnieje';end if;
 if p_closed and not previous.closed and exists(select 1 from (select distinct on(e.bobbin) e.bobbin,e.done from mes2.bobina_entries e where e.order_id=p_id and e.bobbin<>'' order by e.bobbin,e.created_at desc,e.id desc) active_rolls where not active_rolls.done) then raise exception 'Najpierw zakończ otwarte bobiny tego zlecenia';end if;
 update mes2.bobina_orders set name=trim(p_name),target=p_target,due=p_due,closed=p_closed where id=p_id;
 insert into mes2.order_audit(actor,order_id,reason,before_data,after_data) values(auth.uid(),p_id,trim(p_reason),to_jsonb(previous),(select to_jsonb(o) from mes2.bobina_orders o where o.id=p_id));
end $$;

revoke all on function public.mes2_create_order(text,integer,text,numeric,numeric,date),public.mes2_update_order(uuid,text,integer,date,boolean,text) from public,anon;
grant execute on function public.mes2_create_order(text,integer,text,numeric,numeric,date),public.mes2_update_order(uuid,text,integer,date,boolean,text) to authenticated;
notify pgrst,'reload schema';
commit;
