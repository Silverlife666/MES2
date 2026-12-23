-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Hala: wspólny podgląd etapów i liczenie WIP w projekcie testowym.
begin;
do $$ begin
 if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe';end if;
end $$;
create table if not exists mes2.hall_inventory(
 order_id uuid not null references mes2.bobina_orders(id),
 stage text not null check(stage in ('wip1','wip2')),
 quantity integer not null check(quantity>=0),
 counted_by uuid not null references auth.users(id),
 updated_at timestamptz not null default now(),primary key(order_id,stage)
);
alter table mes2.hall_inventory enable row level security;
revoke all on mes2.hall_inventory from public,anon,authenticated;
create or replace function public.mes2_hall_snapshot() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
begin
 if not mes2.has_permission('module.hala.access') then raise exception 'Brak dostępu do Hali' using errcode='42501';end if;
 return jsonb_build_object(
 'orders',coalesce((select jsonb_agg(jsonb_build_object(
  'id',o.id,'name',o.name,'target',o.target,'closed',o.closed,'paper',o.paper,'capacity',o.capacity,'length',o.roll_length,
  'roll',coalesce((select sum(e.produced) from mes2.bobina_entries e where e.order_id=o.id),0)+coalesce((select sum(c.delta) from mes2.bobina_corrections c where c.order_id=o.id),0),
  'packed',coalesce((select sum((p.data->>'packed')::bigint) from mes2.packing_entries p where p.order_id=o.id),0)+coalesce((select sum((p.data->>'delta')::bigint) from mes2.packing_corrections p where p.order_id=o.id and p.data->>'field'='packed'),0),
  'shortage',coalesce((select sum((p.data->>'shortage')::bigint) from mes2.packing_entries p where p.order_id=o.id),0)+coalesce((select sum((p.data->>'delta')::bigint) from mes2.packing_corrections p where p.order_id=o.id and p.data->>'field'='shortage'),0),
  'glued',coalesce((select sum((g.data->>'produced')::bigint) from mes2.glue_entries g where g.order_id=o.id and coalesce((g.data->>'wip')::boolean,true)),0)+coalesce((select sum((g.data->>'delta')::bigint) from mes2.glue_corrections g where g.order_id=o.id and g.data->>'field'='produced'),0)
 ) order by o.name) from mes2.bobina_orders o where o.deleted_at is null or exists(select 1 from mes2.bobina_entries e where e.order_id=o.id) or exists(select 1 from mes2.packing_entries e where e.order_id=o.id) or exists(select 1 from mes2.glue_entries e where e.order_id=o.id)),'[]'::jsonb),
 'bobina',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'orderId',e.order_id,'date',e.day,'machine',e.machine,'shift',e.shift,'produced',e.produced,'waste',e.waste,'reason',e.waste_reason,'paper',e.paper,'capacity',e.capacity,'length',e.roll_length,'bobbin',e.bobbin,'remaining',e.remaining,'done',case when e.done then 'TAK' else 'NIE' end,'createdAt',e.created_at) order by e.created_at,e.id) from mes2.bobina_entries e),'[]'::jsonb),
 'packing',coalesce((select jsonb_agg(jsonb_build_object('date',p.data->>'date','packed',p.data->'packed','shortage',p.data->'shortage','cartonWaste',p.data->'cartonWaste','reason',p.data->>'reason')) from mes2.packing_entries p),'[]'::jsonb),
 'glue',coalesce((select jsonb_agg(jsonb_build_object('date',g.data->>'date','produced',case when coalesce((g.data->>'wip')::boolean,true) then g.data->'produced' else '0'::jsonb end,'wasteWrappers',g.data->'wasteWrappers','wasteCartons',g.data->'wasteCartons','wasteFilters',g.data->'wasteFilters','wasteDisplay',g.data->'wasteDisplay','reason',g.data->>'reason','componentReason',g.data->>'componentReason')) from mes2.glue_entries g),'[]'::jsonb),
 'stock',coalesce((select jsonb_agg(jsonb_build_object('paper',s.paper,'capacity',s.capacity,'quantity',s.quantity,'created_at',s.created_at,'id',s.id)) from mes2.bobina_stock s),'[]'::jsonb),
 'stockWastePct',coalesce((select config->'stockWastePct' from mes2.bobina_settings where id=1),'1'::jsonb),
 'inventory',coalesce((select jsonb_agg(jsonb_build_object('orderId',i.order_id,'stage',i.stage,'count',i.quantity,'at',i.updated_at)) from mes2.hall_inventory i),'[]'::jsonb)
 );
end $$;
create or replace function public.mes2_hall_count(p_order uuid,p_stage text,p_quantity integer) returns void
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
begin
 if not mes2.has_permission('module.hala.access') then raise exception 'Brak dostępu do Hali' using errcode='42501';end if;
 if p_stage is null or p_stage not in ('wip1','wip2') or (p_quantity is not null and p_quantity<0) or not exists(select 1 from mes2.bobina_orders where id=p_order and not closed and deleted_at is null) then raise exception 'Nieprawidłowa pozycja liczenia';end if;
 if p_quantity is null then delete from mes2.hall_inventory where order_id=p_order and stage=p_stage;
 else insert into mes2.hall_inventory(order_id,stage,quantity,counted_by) values(p_order,p_stage,p_quantity,auth.uid())
 on conflict(order_id,stage) do update set quantity=excluded.quantity,counted_by=excluded.counted_by,updated_at=now();end if;
end $$;
revoke all on function public.mes2_hall_snapshot(),public.mes2_hall_count(uuid,text,integer) from public,anon;
grant execute on function public.mes2_hall_snapshot(),public.mes2_hall_count(uuid,text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
