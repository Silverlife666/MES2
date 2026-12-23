-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Identyfikatory do bezpiecznego ponownego importu Pakowania.
begin;
do $$ begin
 if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe';end if;
end $$;
create or replace function public.mes2_packing_snapshot() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
declare result jsonb; can_all boolean;
begin
 if not mes2.has_permission('module.pakowanie.access') then raise exception 'Brak dostępu do Pakowania' using errcode='42501';end if;
 can_all:=mes2.has_permission('pakowanie.entry.read_all');
 select jsonb_build_object(
 'importIds',case when mes2.has_permission('pakowanie.data.import_export') then
  coalesce((select jsonb_agg(id) from (
   select id from mes2.packing_entries union select id from mes2.packing_corrections
  ) ids),'[]'::jsonb) else '[]'::jsonb end,
 'orders',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'name',o.name,'target',o.target,'paper',o.paper,'closed',o.closed,'glued',
 coalesce((select sum((g.data->>'produced')::bigint) from mes2.glue_entries g where g.order_id=o.id and coalesce((g.data->>'wip')::boolean,true)),0)
 +coalesce((select sum((g.data->>'delta')::bigint) from mes2.glue_corrections g where g.order_id=o.id and g.data->>'field'='produced'),0),
 'produced',coalesce((select sum(e.produced) from mes2.bobina_entries e where e.order_id=o.id),0)+coalesce((select sum(c.delta) from mes2.bobina_corrections c where c.order_id=o.id),0))) from mes2.bobina_orders o where o.deleted_at is null or exists(select 1 from mes2.packing_entries p where p.order_id=o.id)),'[]'::jsonb),
 'entries',coalesce((select jsonb_agg(p.data||jsonb_build_object('id',p.id,'orderId',p.order_id,'employeeId',p.employee_id) order by p.created_at,p.id) from mes2.packing_entries p where can_all or (mes2.has_permission('pakowanie.entry.read_own') and p.employee_id=auth.uid())),'[]'::jsonb),
 'balances',coalesce((select jsonb_object_agg(t.order_id,jsonb_build_object('packed',t.packed,'shortage',t.shortage)) from (select order_id,sum(packed) packed,sum(shortage) shortage from (select order_id,(data->>'packed')::bigint packed,(data->>'shortage')::bigint shortage from mes2.packing_entries union all select order_id,case when data->>'field'='packed' then (data->>'delta')::bigint else 0 end,case when data->>'field'='shortage' then (data->>'delta')::bigint else 0 end from mes2.packing_corrections) z group by order_id) t),'{}'::jsonb),
 'corrections',coalesce((select jsonb_agg(c.data||jsonb_build_object('id',c.id,'orderId',c.order_id) order by c.created_at,c.id) from mes2.packing_corrections c where mes2.has_permission('pakowanie.corrections.view')),'[]'::jsonb),
 'config',coalesce((select config from mes2.packing_settings where id=1 and (mes2.has_permission('pakowanie.config.view') or mes2.has_permission('pakowanie.config.manage') or mes2.has_permission('pakowanie.entry.add'))),'{}'::jsonb),
 'log',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'ts',extract(epoch from a.created_at)*1000,'role',a.actor,'action',a.action) order by a.created_at desc) from (select * from mes2.packing_audit order by created_at desc limit 1000) a where mes2.has_permission('pakowanie.log.view')),'[]'::jsonb)
 ) into result;return result;
end $$;


revoke all on function public.mes2_packing_snapshot() from public,anon;
grant execute on function public.mes2_packing_snapshot() to authenticated;
notify pgrst,'reload schema';
commit;
