-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
begin;
do $$ begin if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe';end if;end $$;
create or replace function public.mes2_order_report(p_order uuid,p_from date,p_to date) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
begin
 if auth.uid() is null or not mes2.has_permission('module.klejenie.access')
 or not mes2.has_permission('klejenie.reports.export')
 or not mes2.has_permission('bobina.entry.read_all')
 or not mes2.has_permission('pakowanie.entry.read_all')
 or not mes2.has_permission('klejenie.entry.read_all')
 then raise exception 'Brak prawa do pełnej historii etapów' using errcode='42501';end if;
 if p_order is null or p_from is null or p_to is null or p_from>p_to then raise exception 'Nieprawidłowy zakres';end if;
 return jsonb_build_object(
 'bobina',coalesce((select jsonb_agg(jsonb_build_object('date',e.day,'machine',e.machine,'shift',e.shift,'produced',e.produced,'waste',e.waste,'bobbin',e.bobbin,'employee',coalesce(u.email::text,'')) order by e.day,e.created_at) from mes2.bobina_entries e left join auth.users u on u.id=e.employee_id where e.order_id=p_order and e.day between p_from and p_to),'[]'::jsonb),
 'packing',coalesce((select jsonb_agg(p.data||jsonb_build_object('employee',coalesce(u.email::text,'')) order by p.created_at) from mes2.packing_entries p left join auth.users u on u.id=p.employee_id where p.order_id=p_order and (p.data->>'date')::date between p_from and p_to),'[]'::jsonb),
 'glue',coalesce((select jsonb_agg(g.data order by g.created_at) from mes2.glue_entries g where g.order_id=p_order and (g.data->>'date')::date between p_from and p_to),'[]'::jsonb),
 'corrections',coalesce((select jsonb_agg(x) from (
 select jsonb_build_object('stage','Bobina','date',c.created_at::date,'delta',c.delta,'reason',c.reason) x from mes2.bobina_corrections c where c.order_id=p_order and c.created_at::date between p_from and p_to
 union all select c.data||jsonb_build_object('stage','Pakowanie') from mes2.packing_corrections c where c.order_id=p_order and (c.data->>'date')::date between p_from and p_to
 union all select c.data||jsonb_build_object('stage','Klejenie') from mes2.glue_corrections c where c.order_id=p_order and (c.data->>'date')::date between p_from and p_to
 ) q),'[]'::jsonb));
end $$;
revoke all on function public.mes2_order_report(uuid,date,date) from public,anon;
grant execute on function public.mes2_order_report(uuid,date,date) to authenticated;
notify pgrst,'reload schema';
commit;

