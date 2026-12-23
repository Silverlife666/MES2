-- Podział zleceń Bobiny. Dawne oznaczenia Stock są zachowane.
begin;
do $$ begin if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi' or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Brak zgody migracji';end if;end $$;
alter table mes2.bobina_orders add column kind text not null default 'client' check (kind in ('client','stock'));
update mes2.bobina_orders o set kind='stock'
where exists (
 select 1 from public.bobbin_state s
 cross join lateral jsonb_array_elements(s.doc->'data'->'orders') legacy
 where s.id=1 and lower(trim(coalesce(legacy->>'kind','')))='stock'
 and lower(regexp_replace(trim(legacy->>'name'),'\s+',' ','g'))=lower(regexp_replace(trim(o.name),'\s+',' ','g'))
 ) and o.deleted_at is null;
create or replace view public.mes2_orders with (security_invoker=true) as
 select id,name,target,created_at,created_by,paper,capacity,roll_length,closed,due,deleted_at,kind from mes2.bobina_orders;

create function public.mes2_create_order(p_name text,p_target integer,p_paper text,p_capacity numeric,p_roll_length numeric,p_due date,p_kind text)
returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
begin
 if p_kind is null or p_kind not in ('client','stock') then raise exception 'Wybierz rodzaj zlecenia';end if;
 perform public.mes2_create_order(p_name,p_target,p_paper,p_capacity,p_roll_length,p_due);
 update mes2.bobina_orders set kind=p_kind where lower(trim(name))=lower(trim(p_name)) and deleted_at is null;
end $$;
create function public.mes2_update_order(p_id uuid,p_name text,p_target integer,p_due date,p_closed boolean,p_reason text,p_kind text)
returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare previous mes2.bobina_orders%rowtype;
begin
 if p_kind is null or p_kind not in ('client','stock') then raise exception 'Wybierz rodzaj zlecenia';end if;
 if not mes2.has_permission('bobina.order.manage') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 select * into previous from mes2.bobina_orders where id=p_id for update;
 if not found then raise exception 'Nie znaleziono zlecenia';end if;
 perform public.mes2_update_order(p_id,p_name,p_target,p_due,p_closed,p_reason);
 if previous.kind<>p_kind then
  update mes2.bobina_orders set kind=p_kind where id=p_id;
  insert into mes2.order_audit(actor,order_id,reason,before_data,after_data)
  values(auth.uid(),p_id,trim(p_reason)||' · zmiana rodzaju',to_jsonb(previous),(select to_jsonb(o) from mes2.bobina_orders o where id=p_id));
 end if;
end $$;
revoke all on function public.mes2_create_order(text,integer,text,numeric,numeric,date,text),public.mes2_update_order(uuid,text,integer,date,boolean,text,text) from public,anon;
grant execute on function public.mes2_create_order(text,integer,text,numeric,numeric,date,text),public.mes2_update_order(uuid,text,integer,date,boolean,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
