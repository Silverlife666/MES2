-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Odczyt wspólnych sald dla etapu Klejenia w środowisku testowym.
begin;
do $$ begin
 if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe'; end if;
end $$;
create or replace function public.mes2_glue_upstream() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
begin
 if not mes2.has_permission('module.klejenie.access') then
  raise exception 'Brak dostępu do Klejenia' using errcode='42501';
 end if;
 return jsonb_build_object('plans',case when mes2.has_permission('bobina.plan.view')
  then coalesce((select plan from mes2.bobina_settings where id=1),'{}'::jsonb) else '{}'::jsonb end,
  'orders',coalesce((
  select jsonb_agg(jsonb_build_object(
   'id',o.id,'name',o.name,'target',o.target,'paper',o.paper,'closed',o.closed,
   'produced',coalesce((select sum(e.produced) from mes2.bobina_entries e where e.order_id=o.id),0)
    +coalesce((select sum(c.delta) from mes2.bobina_corrections c where c.order_id=o.id),0),
   'packed',coalesce((select sum((p.data->>'packed')::bigint) from mes2.packing_entries p where p.order_id=o.id),0)
    +coalesce((select sum((c.data->>'delta')::bigint) from mes2.packing_corrections c where c.order_id=o.id and c.data->>'field'='packed'),0),
   'shortage',coalesce((select sum((p.data->>'shortage')::bigint) from mes2.packing_entries p where p.order_id=o.id),0)
    +coalesce((select sum((c.data->>'delta')::bigint) from mes2.packing_corrections c where c.order_id=o.id and c.data->>'field'='shortage'),0),
   'packWaste',coalesce((select sum((p.data->>'cartonWaste')::bigint) from mes2.packing_entries p where p.order_id=o.id),0)
  ) order by o.name)
  from mes2.bobina_orders o where o.deleted_at is null or exists(select 1 from mes2.packing_entries p where p.order_id=o.id)
 ),'[]'::jsonb));
end $$;
revoke all on function public.mes2_glue_upstream() from public,anon;
grant execute on function public.mes2_glue_upstream() to authenticated;
notify pgrst,'reload schema';
commit;
